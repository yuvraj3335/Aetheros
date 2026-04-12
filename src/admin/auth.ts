import { timingSafeEqual } from 'node:crypto';
import type https from 'node:https';
import tls from 'node:tls';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as oauth from 'oauth4webapi';
import type { Logger } from 'pino';
import type {
  AdminApiKeyConfig,
  AdminAuthConfig,
  AdminAuthFailureRateLimitConfig,
  AdminAuthRole,
  AdminConfig,
  AdminGlobalRateLimitConfig,
  AdminMtlsConfig,
  AdminRateLimitConfig,
} from '../config/schema.js';
import {
  resolveConfiguredSecretMaterial,
  sanitizeTransportTlsConfig,
} from '../plugins/logging/transport-security.js';
import type { AdminKeyStore } from './key-store.js';
import { hashAdminApiKey } from './key-store.js';
import {
  isAdminOidcConfigured,
  isAdminOidcPublicPath,
  readAdminOidcSessionIdentity,
  resolveAdminOidcRole,
  resolveAdminOidcJwtVerificationMetadata,
  sanitizeAdminOidcConfig,
} from './oidc-auth.js';
import { sendApiError } from './api-errors.js';
import { FixedWindowRateLimiter } from './rate-limit.js';

declare module 'fastify' {
  interface FastifyRequest {
    adminAuth: AdminRequestAuthIdentity | null;
  }
}

export interface AdminRequestAuthIdentity {
  actor: string;
  method: 'api-key' | 'mtls' | 'oidc-bearer' | 'oidc-session';
  role: AdminAuthRole;
  scopes?: string[];
  keyId?: string;
  keyName?: string;
  certificateCn?: string;
}

type AdminAuthAttemptMethod =
  | 'api-key'
  | 'mtls'
  | 'oidc-bearer'
  | 'oidc-session'
  | 'api-key-or-oidc'
  | 'api-key-or-mtls'
  | 'api-key-or-mtls-or-oidc';
type AdminAuthFailureReason =
  | 'invalid-api-key'
  | 'expired-api-key'
  | 'invalid-bearer-token'
  | 'missing-api-key'
  | 'missing-oidc-session'
  | 'missing-api-key-or-client-certificate'
  | 'missing-client-certificate'
  | 'missing-client-certificate-cn'
  | 'untrusted-client-certificate';

export interface ResolvedAdminApiKey {
  id?: string;
  name: string;
  role: AdminAuthRole;
  scopes: string[];
  keyHash: string;
  source: string;
  expiresAt?: string;
  revokedAt?: string;
}

interface ResolvedAdminSecurityState {
  enabled: boolean;
  requireAuthForReads: boolean;
  apiKeys: ResolvedAdminApiKey[];
  hasMtls: boolean;
  hasOidc: boolean;
}

interface ResolvedAdminGlobalRateLimit {
  enabled: boolean;
  windowMs: number;
  maxRequests: number;
}

interface ResolvedAdminAuthFailureRateLimit {
  enabled: boolean;
  windowMs: number;
  maxFailures: number;
}

interface ResolvedAdminRateLimitState {
  global: ResolvedAdminGlobalRateLimit;
  authFailures: ResolvedAdminAuthFailureRateLimit;
}

interface AdminAuthenticationAttempt {
  identity: AdminRequestAuthIdentity | null;
  attemptedMethod: AdminAuthAttemptMethod;
  failureReason?: AdminAuthFailureReason;
  certificateCn?: string;
  wwwAuthenticateHeader?: string;
}

interface PeerCertificateSubject {
  CN?: string | string[];
  OU?: string | string[];
}

interface PeerCertificateLike {
  subject?: PeerCertificateSubject;
}

const ADMIN_API_KEY_ENV = 'AETHEROS_ADMIN_API_KEY';
const DEFAULT_ENV_ADMIN_API_KEY_NAME = 'env:AETHEROS_ADMIN_API_KEY';
const ADMIN_KEY_MANAGEMENT_SCOPE = 'manage:keys';
const ADMIN_WRITE_SCOPE = 'write:*';
const DEFAULT_ADMIN_GLOBAL_RATE_LIMIT = {
  enabled: true,
  windowMs: 60_000,
  maxRequests: 600,
} as const;
const DEFAULT_ADMIN_AUTH_FAILURE_RATE_LIMIT = {
  enabled: true,
  windowMs: 300_000,
  maxFailures: 5,
} as const;
const ADMIN_OIDC_CLOCK_TOLERANCE_SECONDS = 30;
const MUTATING_OPERATION_IDS = new Set([
  'createAdminKey',
  'rotateAdminKey',
  'revokeAdminKey',
  'updateConfig',
  'applyRecipe',
  'runPluginRuntimeAction',
  'runPluginPreflight',
  'updatePluginConfig',
  'applyPluginConfigHistory',
  'rollbackPluginConfigHistory',
  'enablePlugin',
  'disablePlugin',
  'createRule',
  'updateRule',
  'deleteRule',
  'clearRecentEvents',
  'muteMetricAlert',
  'updateMetricAlertThreshold',
]);
const AUTHENTICATED_OPERATION_IDS = new Set([
  'getAdminKeys',
  ...MUTATING_OPERATION_IDS,
  'importConfig',
]);
const ADMIN_KEY_MANAGEMENT_OPERATION_IDS = new Set([
  'getAdminKeys',
  'createAdminKey',
  'rotateAdminKey',
  'revokeAdminKey',
]);
const oidcJwksCache = new Map<string, oauth.JWKSCacheInput>();

export function registerAdminSecurity(
  app: FastifyInstance,
  options: {
    getAdminConfig: () => AdminConfig | undefined;
    getAdminKeyStore?: () => AdminKeyStore | undefined;
    getAdminOidcSessionNamespace?: () => string;
    logger?: Logger;
  },
): void {
  app.decorateRequest('adminAuth', null);
  const globalRateLimiter = new FixedWindowRateLimiter();
  const authFailureRateLimiter = new FixedWindowRateLimiter();
  const auditLogger = createAdminAuditLogger(options.logger);

  app.addHook('preHandler', async (request, reply) => {
    request.adminAuth = null;

    const adminConfig = options.getAdminConfig();
    const security = resolveAdminSecurityState(adminConfig, options.getAdminKeyStore?.());
    const rateLimit = resolveAdminRateLimitState(adminConfig?.rateLimit);

    if (rateLimit.global.enabled && shouldApplyAdminRateLimit(request)) {
      const decision = globalRateLimiter.consume('global', {
        windowMs: rateLimit.global.windowMs,
        limit: rateLimit.global.maxRequests,
      });
      if (!decision.allowed) {
        const sourceIp = getRequesterIp(request);
        auditLogger?.warn({
          ...buildAdminAuthAuditContext(request, sourceIp),
          auditEvent: 'admin.auth.rate_limit',
          rateLimit: 'global',
          limit: rateLimit.global.maxRequests,
          retryAfterMs: decision.retryAfterMs,
          statusCode: 429,
        }, 'Admin request rate limit triggered');

        sendRateLimitResponse(reply, {
          message: 'Admin API rate limit exceeded',
          retryAfterMs: decision.retryAfterMs,
        });
        return;
      }
    }

    if (!security.enabled || !shouldRequireAuthentication(request, security)) {
      return;
    }

    const requesterIp = getRequesterIp(request);
    const authAttempt = await authenticateAdminRequest(
      request,
      reply,
      security,
      adminConfig,
      options.getAdminOidcSessionNamespace?.(),
      options.logger,
    );
    if (authAttempt.identity) {
      if (rateLimit.authFailures.enabled) {
        authFailureRateLimiter.reset(requesterIp);
      }
      touchAuthenticatedAdminApiKey(authAttempt.identity, options.getAdminKeyStore?.());
      request.adminAuth = authAttempt.identity;
      auditLogger?.info({
        ...buildAdminAuthAuditContext(request, requesterIp),
        auditEvent: 'admin.auth.success',
        actor: authAttempt.identity.actor,
        authMethod: authAttempt.identity.method,
        authRole: authAttempt.identity.role,
        keyName: authAttempt.identity.keyName ?? null,
        certificateCn: authAttempt.identity.certificateCn ?? null,
      }, 'Admin authentication succeeded');

      if (!isAuthorizedForRequest(request, authAttempt.identity)) {
        sendApiError(reply, {
          statusCode: 403,
          message: buildAuthorizationFailureMessage(request),
          requestId: request.id,
        });
        return;
      }

      return;
    }

    auditLogger?.warn({
      ...buildAdminAuthAuditContext(request, requesterIp),
      auditEvent: 'admin.auth.failure',
      reason: authAttempt.failureReason ?? 'missing-api-key',
      attemptedMethod: authAttempt.attemptedMethod,
      certificateCn: authAttempt.certificateCn ?? null,
      statusCode: 401,
    }, 'Admin authentication failed');

    if (rateLimit.authFailures.enabled) {
      const decision = authFailureRateLimiter.consume(requesterIp, {
        windowMs: rateLimit.authFailures.windowMs,
        limit: rateLimit.authFailures.maxFailures,
      });
      if (!decision.allowed) {
        auditLogger?.warn({
          ...buildAdminAuthAuditContext(request, requesterIp),
          auditEvent: 'admin.auth.rate_limit',
          rateLimit: 'auth-failures',
          limit: rateLimit.authFailures.maxFailures,
          retryAfterMs: decision.retryAfterMs,
          attemptedMethod: authAttempt.attemptedMethod,
          reason: authAttempt.failureReason ?? 'missing-api-key',
          certificateCn: authAttempt.certificateCn ?? null,
          statusCode: 429,
        }, 'Admin authentication failure rate limit triggered');

        sendRateLimitResponse(reply, {
          message: 'Too many failed authentication attempts',
          retryAfterMs: decision.retryAfterMs,
        });
        return;
      }
    }

    if (authAttempt.wwwAuthenticateHeader) {
      reply.header('www-authenticate', authAttempt.wwwAuthenticateHeader);
    }

    sendApiError(reply, {
      statusCode: 401,
      message: buildAuthFailureMessage(security),
      requestId: request.id,
    });
  });

  app.addHook('onResponse', async (request, reply) => {
    if (!isMutatingRequest(request)) {
      return;
    }

    options.logger?.info({
      actor: request.adminAuth?.actor ?? null,
      authMethod: request.adminAuth?.method ?? null,
      authRole: request.adminAuth?.role ?? null,
      operationId: getOperationId(request),
      method: request.method,
      route: request.routeOptions.url,
      statusCode: reply.statusCode,
    }, 'Admin API mutating operation completed');
  });
}

export function createAdminHttpsOptions(adminConfig: AdminConfig | undefined): https.ServerOptions | undefined {
  return resolveAdminMtlsServerOptions(adminConfig?.auth?.mtls);
}

export function isAdminTlsEnabled(adminConfig: AdminConfig | undefined): boolean {
  return !!adminConfig?.auth?.mtls;
}

export function sanitizeAdminConfigView(adminConfig: AdminConfig): AdminConfig {
  return {
    ...adminConfig,
    ...(typeof adminConfig.auditHmacSecret === 'string' && adminConfig.auditHmacSecret.length > 0
      ? { auditHmacSecret: '[REDACTED]' }
      : {}),
    ...(adminConfig.audit ? { audit: sanitizeAdminAuditConfig(adminConfig.audit) } : {}),
    ...(adminConfig.auth ? { auth: sanitizeAdminAuthConfig(adminConfig.auth) } : {}),
    ...(adminConfig.oidc ? { oidc: sanitizeAdminOidcConfig(adminConfig.oidc) } : {}),
  };
}

function sanitizeAdminAuditConfig(auditConfig: NonNullable<AdminConfig['audit']>): NonNullable<AdminConfig['audit']> {
  return {
    ...auditConfig,
    ...(auditConfig.siem
      ? {
        siem: {
          ...auditConfig.siem,
          authHeader: typeof auditConfig.siem.authHeader === 'string' && auditConfig.siem.authHeader.length > 0
            ? '[REDACTED]'
            : undefined,
        },
      }
      : {}),
  };
}

export function sanitizeAdminAuthConfig(authConfig: AdminAuthConfig): AdminAuthConfig {
  return {
    ...(Array.isArray(authConfig.apiKeys)
      ? {
        apiKeys: authConfig.apiKeys.map((apiKey) => ({
          ...apiKey,
          role: typeof apiKey.role === 'string' && apiKey.role.trim().length > 0 ? apiKey.role : 'admin',
          value: typeof apiKey.value === 'string' && apiKey.value.length > 0 ? '[REDACTED]' : undefined,
        })),
      }
      : {}),
    ...(authConfig.requireAuthForReads ? { requireAuthForReads: true } : {}),
    ...(authConfig.mtls ? { mtls: sanitizeTransportTlsConfig(authConfig.mtls) as AdminMtlsConfig } : {}),
  };
}

function resolveAdminSecurityState(
  adminConfig: AdminConfig | undefined,
  keyStore: AdminKeyStore | undefined,
): ResolvedAdminSecurityState {
  const authConfig = adminConfig?.auth;
  const configuredApiKeys = getConfiguredAdminApiKeys(authConfig);
  const resolvedApiKeys = resolveAvailableAdminApiKeys(authConfig, keyStore);

  return {
    enabled: configuredApiKeys.length > 0 || resolvedApiKeys.length > 0 || !!authConfig?.mtls || isAdminOidcConfigured(adminConfig),
    requireAuthForReads: authConfig?.requireAuthForReads === true,
    apiKeys: resolvedApiKeys,
    hasMtls: !!authConfig?.mtls,
    hasOidc: isAdminOidcConfigured(adminConfig),
  };
}

export function resolveConfiguredAdminApiKeyRegistrations(
  authConfig: AdminAuthConfig | undefined,
): Array<{
  name: string;
  role: AdminAuthRole;
  secret: string;
}> {
  return getConfiguredAdminApiKeys(authConfig)
    .map((apiKey, index) => resolveConfiguredAdminApiKeyRegistration(apiKey, index))
    .filter((apiKey): apiKey is { name: string; role: AdminAuthRole; secret: string } => apiKey !== null);
}

export function resolveConfiguredAdminApiKeys(authConfig: AdminAuthConfig | undefined): ResolvedAdminApiKey[] {
  return resolveConfiguredAdminApiKeyRegistrations(authConfig)
    .map((apiKey) => ({
      name: apiKey.name,
      role: apiKey.role,
      scopes: ['*'],
      keyHash: hashAdminApiKey(apiKey.secret),
      source: 'config',
    }))
    .filter((apiKey): apiKey is ResolvedAdminApiKey => apiKey !== null);
}

function getConfiguredAdminApiKeys(authConfig: AdminAuthConfig | undefined): AdminApiKeyConfig[] {
  const configured = Array.isArray(authConfig?.apiKeys)
    ? authConfig.apiKeys.map((apiKey) => ({ ...apiKey }))
    : [];

  const envApiKey = process.env[ADMIN_API_KEY_ENV];
  if (typeof envApiKey === 'string' && envApiKey.trim().length > 0) {
    const hasEnvEntry = configured.some((apiKey) => (
      apiKey.name === DEFAULT_ENV_ADMIN_API_KEY_NAME
      || apiKey.valueEnv === ADMIN_API_KEY_ENV
    ));

    if (!hasEnvEntry) {
      configured.push({
        name: DEFAULT_ENV_ADMIN_API_KEY_NAME,
        role: 'admin',
        valueEnv: ADMIN_API_KEY_ENV,
      });
    }
  }

  return configured;
}

function resolveConfiguredAdminApiKeyRegistration(
  apiKey: AdminApiKeyConfig,
  index: number,
): {
  name: string;
  role: AdminAuthRole;
  secret: string;
} | null {
  try {
    const resolved = resolveConfiguredSecretMaterial(
      {
        inline: apiKey.value,
        env: apiKey.valueEnv,
        file: apiKey.valueFile,
      },
      `admin.auth.apiKeys[${index}].value`,
      'value',
      false,
    );

    if (!resolved.configured || !resolved.ready || typeof resolved.value !== 'string' || resolved.value.length === 0) {
      return null;
    }

    const role = resolveAdminAuthRole(apiKey.role);
    if (!role) {
      return null;
    }

    return {
      name: apiKey.name,
      role,
      secret: resolved.value,
    };
  } catch {
    return null;
  }
}

function shouldRequireAuthentication(
  request: FastifyRequest,
  security: ResolvedAdminSecurityState,
): boolean {
  if (request.method === 'OPTIONS') {
    return false;
  }

  if (isAdminOidcPublicPath(getRequestPath(request))) {
    return false;
  }

  if (security.hasOidc && isOperatorUiRequest(request)) {
    return false;
  }

  if (isAuthenticatedOperation(request)) {
    return true;
  }

  return security.requireAuthForReads;
}

function shouldApplyAdminRateLimit(request: FastifyRequest): boolean {
  return request.method !== 'OPTIONS';
}

function isMutatingRequest(request: FastifyRequest): boolean {
  const operationId = getOperationId(request);
  return typeof operationId === 'string' && MUTATING_OPERATION_IDS.has(operationId);
}

function isAuthorizedForRequest(
  request: FastifyRequest,
  identity: AdminRequestAuthIdentity,
): boolean {
  const requiredApiKeyScopes = resolveRequiredAdminApiKeyScopes(request);

  if (identity.method === 'api-key') {
    if (requiredApiKeyScopes.length === 0) {
      return true;
    }

    if (isUnrestrictedAdminApiKey(identity)) {
      return true;
    }

    return requiredApiKeyScopes.some((scope) => hasAdminScope(identity, scope));
  }

  if (isAdminKeyManagementOperation(request)) {
    return identity.role === 'admin';
  }

  if (!isMutatingRequest(request)) {
    return true;
  }

  return identity.role === 'admin';
}

function isAuthenticatedOperation(request: FastifyRequest): boolean {
  const operationId = getOperationId(request);
  return typeof operationId === 'string' && AUTHENTICATED_OPERATION_IDS.has(operationId);
}

function getOperationId(request: FastifyRequest): string | undefined {
  const schema = request.routeOptions.schema as Record<string, unknown> | undefined;
  return typeof schema?.operationId === 'string' ? schema.operationId : undefined;
}

async function authenticateAdminRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  security: ResolvedAdminSecurityState,
  adminConfig: AdminConfig | undefined,
  oidcSessionNamespace: string | undefined,
  logger?: Logger,
): Promise<AdminAuthenticationAttempt> {
  const authorizationBearer = extractAuthorizationBearerToken(request);
  const headerApiKey = extractHeaderApiKey(request);

  const authorizationApiKeyAttempt = resolveApiKeyIdentity(authorizationBearer, security.apiKeys);
  if (authorizationApiKeyAttempt.identity) {
    return {
      identity: authorizationApiKeyAttempt.identity,
      attemptedMethod: 'api-key',
    };
  }

  const headerApiKeyAttempt = resolveApiKeyIdentity(headerApiKey, security.apiKeys);
  if (headerApiKeyAttempt.identity) {
    return {
      identity: headerApiKeyAttempt.identity,
      attemptedMethod: 'api-key',
    };
  }

  const jwtBearerCandidate = (
    authorizationBearer && security.hasOidc && looksLikeJwtBearer(authorizationBearer)
      ? authorizationBearer
      : null
  );
  if (jwtBearerCandidate) {
    const oidcBearerIdentity = await authenticateOidcBearerToken(jwtBearerCandidate, adminConfig);
    if (oidcBearerIdentity) {
      return {
        identity: oidcBearerIdentity,
        attemptedMethod: 'oidc-bearer',
      };
    }
  }

  if (security.hasOidc) {
    const oidcIdentity = await readAdminOidcSessionIdentity(request, reply, adminConfig, {
      logger,
      sessionNamespace: oidcSessionNamespace,
    });
    if (oidcIdentity) {
      return {
        identity: {
          actor: oidcIdentity.actor,
          method: 'oidc-session',
          role: oidcIdentity.role,
        },
        attemptedMethod: 'oidc-session',
      };
    }
  }

  if (security.hasMtls) {
    const mtlsIdentity = extractMtlsIdentity(request);
    if (mtlsIdentity) {
      return {
        identity: mtlsIdentity,
        attemptedMethod: 'mtls',
      };
    }

    if (!authorizationBearer && !headerApiKey) {
      const mtlsFailure = resolveMtlsFailure(request, {
        apiKeyFallbackAvailable: security.apiKeys.length > 0,
        oidcFallbackAvailable: security.hasOidc,
      });
      return {
        identity: null,
        attemptedMethod: mtlsFailure.attemptedMethod,
        failureReason: mtlsFailure.reason,
        certificateCn: mtlsFailure.certificateCn,
      };
    }
  }

  return {
    identity: null,
    attemptedMethod: security.hasOidc
      ? (security.hasMtls ? 'api-key-or-mtls-or-oidc' : 'api-key-or-oidc')
      : 'api-key',
    failureReason: jwtBearerCandidate
      ? 'invalid-bearer-token'
      : authorizationApiKeyAttempt.failureReason === 'expired-api-key'
        ? authorizationApiKeyAttempt.failureReason
      : headerApiKeyAttempt.failureReason === 'expired-api-key'
        ? headerApiKeyAttempt.failureReason
      : authorizationBearer || headerApiKey
      ? 'invalid-api-key'
      : security.hasOidc
        ? 'missing-oidc-session'
        : 'missing-api-key',
    ...(authorizationApiKeyAttempt.failureReason === 'expired-api-key'
      ? { wwwAuthenticateHeader: authorizationApiKeyAttempt.wwwAuthenticateHeader }
      : headerApiKeyAttempt.failureReason === 'expired-api-key'
        ? { wwwAuthenticateHeader: headerApiKeyAttempt.wwwAuthenticateHeader }
        : {}),
  };
}

function extractAuthorizationBearerToken(request: FastifyRequest): string | null {
  const authorization = getSingleHeaderValue(request.headers.authorization);
  if (authorization) {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim().length > 0) {
      return match[1].trim();
    }
  }

  return null;
}

function extractHeaderApiKey(request: FastifyRequest): string | null {
  const headerApiKey = getSingleHeaderValue(request.headers['x-api-key']);
  return headerApiKey?.trim().length ? headerApiKey.trim() : null;
}

function resolveApiKeyIdentity(
  candidate: string | null,
  apiKeys: ResolvedAdminApiKey[],
): AdminAuthenticationAttempt {
  if (!candidate) {
    return {
      identity: null,
      attemptedMethod: 'api-key',
    };
  }

  const candidateHash = hashAdminApiKey(candidate);
  const matchedApiKey = apiKeys.find((apiKey) => secureEquals(apiKey.keyHash, candidateHash));
  if (!matchedApiKey) {
    return {
      identity: null,
      attemptedMethod: 'api-key',
      failureReason: 'invalid-api-key',
    };
  }

  if (matchedApiKey.revokedAt) {
    return {
      identity: null,
      attemptedMethod: 'api-key',
      failureReason: 'invalid-api-key',
    };
  }

  if (isAdminApiKeyExpired(matchedApiKey.expiresAt)) {
    return {
      identity: null,
      attemptedMethod: 'api-key',
      failureReason: 'expired-api-key',
      wwwAuthenticateHeader: 'API-Key error="expired"',
    };
  }

  return {
    identity: {
      actor: matchedApiKey.name,
      method: 'api-key',
      role: matchedApiKey.role,
      scopes: [...matchedApiKey.scopes],
      keyId: matchedApiKey.id,
      keyName: matchedApiKey.name,
    },
    attemptedMethod: 'api-key',
  };
}

function looksLikeJwtBearer(candidate: string): boolean {
  return candidate.split('.').length === 3;
}

async function authenticateOidcBearerToken(
  token: string,
  adminConfig: AdminConfig | undefined,
): Promise<AdminRequestAuthIdentity | null> {
  const oidcConfig = adminConfig?.oidc;
  if (!oidcConfig) {
    return null;
  }

  try {
    const verificationMetadata = await resolveAdminOidcJwtVerificationMetadata(oidcConfig);
    const cacheKey = JSON.stringify([verificationMetadata.issuer, verificationMetadata.jwksUri]);
    const jwksCache = oidcJwksCache.get(cacheKey) ?? {};

    if (!oidcJwksCache.has(cacheKey)) {
      oidcJwksCache.set(cacheKey, jwksCache);
    }

    const validationRequest = new Request('https://aetheros.invalid/admin', {
      headers: {
        authorization: `Bearer ${token}`,
      },
    });
    const claims = await oauth.validateJwtAccessToken(
      {
        issuer: verificationMetadata.issuer,
        jwks_uri: verificationMetadata.jwksUri,
      },
      validationRequest,
      // The configured OIDC client remains the stable audience identifier for
      // admin access tokens even though role mapping now comes from claim-path
      // resolution handled separately in resolveAdminOidcRole.
      oidcConfig.clientId,
      {
        [oauth.allowInsecureRequests]: (
          verificationMetadata.issuer.startsWith('http://')
          || verificationMetadata.jwksUri.startsWith('http://')
        ),
        [oauth.clockTolerance]: ADMIN_OIDC_CLOCK_TOLERANCE_SECONDS,
        [oauth.jwksCache]: jwksCache,
      },
    );

    if (typeof claims.sub !== 'string' || claims.sub.length === 0) {
      return null;
    }

    return {
      // Preserve the audit actor as the IdP subject even when role mapping is
      // derived from a separate groups/roles claim.
      actor: claims.sub,
      method: 'oidc-bearer',
      role: resolveAdminOidcRole(claims as Record<string, unknown>, oidcConfig),
    };
  } catch {
    return null;
  }
}

function extractMtlsIdentity(request: FastifyRequest): AdminRequestAuthIdentity | null {
  const socket = request.raw.socket as tls.TLSSocket;
  if (typeof socket.getPeerCertificate !== 'function' || socket.authorized !== true) {
    return null;
  }

  const peerCertificate = socket.getPeerCertificate();
  const commonName = getCertificateCommonName(peerCertificate);
  if (!commonName) {
    return null;
  }

  return {
    actor: commonName,
    method: 'mtls',
    role: resolveMtlsAuthRole(peerCertificate),
    certificateCn: commonName,
  };
}

function resolveAdminAuthRole(role: string | undefined): AdminAuthRole | null {
  if (role === undefined || role.trim().length === 0) {
    return 'admin';
  }

  if (role === 'admin' || role === 'viewer') {
    return role;
  }

  return null;
}

function resolveMtlsFailure(
  request: FastifyRequest,
  options: {
    apiKeyFallbackAvailable: boolean;
    oidcFallbackAvailable: boolean;
  },
): {
  attemptedMethod: AdminAuthAttemptMethod;
  reason: AdminAuthFailureReason;
  certificateCn?: string;
} {
  const socket = request.raw.socket as tls.TLSSocket;
  if (typeof socket.getPeerCertificate !== 'function') {
    return options.apiKeyFallbackAvailable || options.oidcFallbackAvailable
      ? {
        attemptedMethod: options.oidcFallbackAvailable ? 'api-key-or-mtls-or-oidc' : 'api-key-or-mtls',
        reason: 'missing-api-key-or-client-certificate',
      }
      : {
        attemptedMethod: 'mtls',
        reason: 'missing-client-certificate',
      };
  }

  const peerCertificate = socket.getPeerCertificate();
  const commonName = getCertificateCommonName(peerCertificate);
  const hasPresentedCertificate = Object.keys(peerCertificate ?? {}).length > 0;

  if (!hasPresentedCertificate) {
    return options.apiKeyFallbackAvailable || options.oidcFallbackAvailable
      ? {
        attemptedMethod: options.oidcFallbackAvailable ? 'api-key-or-mtls-or-oidc' : 'api-key-or-mtls',
        reason: 'missing-api-key-or-client-certificate',
      }
      : {
        attemptedMethod: 'mtls',
        reason: 'missing-client-certificate',
      };
  }

  if (socket.authorized !== true) {
    return {
      attemptedMethod: 'mtls',
      reason: 'untrusted-client-certificate',
      ...(commonName ? { certificateCn: commonName } : {}),
    };
  }

  return {
    attemptedMethod: 'mtls',
    reason: 'missing-client-certificate-cn',
  };
}

function resolveMtlsAuthRole(peerCertificate: PeerCertificateLike | undefined): AdminAuthRole {
  return getCertificateSubjectValues(peerCertificate?.subject?.OU)
    .some((organizationalUnit) => organizationalUnit.toLowerCase() === 'admin')
    ? 'admin'
    : 'viewer';
}

function getCertificateCommonName(peerCertificate: PeerCertificateLike | undefined): string {
  return getCertificateSubjectValues(peerCertificate?.subject?.CN)[0] ?? '';
}

function getCertificateSubjectValues(value: string | string[] | undefined): string[] {
  if (typeof value === 'string') {
    const normalized = value.trim();
    return normalized.length > 0 ? [normalized] : [];
  }

  if (Array.isArray(value)) {
    return value
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
  }

  return [];
}

function getRequesterIp(request: FastifyRequest): string {
  const fastifyIp = typeof request.ip === 'string' ? request.ip.trim() : '';
  if (fastifyIp) {
    return fastifyIp;
  }

  const socketIp = typeof request.raw.socket.remoteAddress === 'string'
    ? request.raw.socket.remoteAddress.trim()
    : '';
  return socketIp || 'unknown';
}

function sendRateLimitResponse(
  reply: FastifyReply,
  options: {
    message: string;
    retryAfterMs: number;
  },
): void {
  reply.header('retry-after', Math.max(1, Math.ceil(options.retryAfterMs / 1000)).toString());
  sendApiError(reply, {
    statusCode: 429,
    message: `${options.message}. Try again later.`,
  });
}

function secureEquals(expected: string, actual: string): boolean {
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
}

function resolveAvailableAdminApiKeys(
  authConfig: AdminAuthConfig | undefined,
  keyStore: AdminKeyStore | undefined,
): ResolvedAdminApiKey[] {
  if (keyStore) {
    keyStore.syncBootstrapKeys(resolveConfiguredAdminApiKeyRegistrations(authConfig));
  }

  const storedKeys = keyStore?.listKeys() ?? [];
  if (storedKeys.length > 0) {
    return storedKeys.map((record) => ({
      id: record.id,
      name: record.name,
      role: record.role,
      scopes: [...record.scopes],
      keyHash: record.keyHash,
      source: 'store',
      ...(record.expiresAt ? { expiresAt: record.expiresAt } : {}),
      ...(record.revokedAt ? { revokedAt: record.revokedAt } : {}),
    }));
  }

  return resolveConfiguredAdminApiKeys(authConfig);
}

function touchAuthenticatedAdminApiKey(
  identity: AdminRequestAuthIdentity,
  keyStore: AdminKeyStore | undefined,
): void {
  if (identity.method !== 'api-key' || !identity.keyId || !keyStore) {
    return;
  }

  keyStore.markKeyUsed(identity.keyId);
}

function getSingleHeaderValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function isAdminApiKeyExpired(expiresAt: string | undefined): boolean {
  if (!expiresAt) {
    return false;
  }

  const expiresAtMs = Date.parse(expiresAt);
  return !Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now();
}

function buildAuthFailureMessage(security: ResolvedAdminSecurityState): string {
  if (security.hasOidc && security.apiKeys.length === 0 && !security.hasMtls) {
    return 'Admin API authentication required via Bearer token or OIDC session';
  }

  if (security.hasOidc && security.apiKeys.length > 0 && security.hasMtls) {
    return 'Admin API authentication required via API key, Bearer token, OIDC session, or trusted client certificate';
  }

  if (security.hasOidc && security.hasMtls) {
    return 'Admin API authentication required via Bearer token, OIDC session, or trusted client certificate';
  }

  if (security.hasOidc && security.apiKeys.length > 0) {
    return 'Admin API authentication required via API key, Bearer token, or OIDC session';
  }

  if (security.apiKeys.length > 0 && security.hasMtls) {
    return 'Admin API authentication required via API key or trusted client certificate';
  }

  if (security.hasMtls) {
    return 'Admin API requires a trusted client certificate';
  }

  return 'Admin API authentication required via API key';
}

function buildAuthorizationFailureMessage(request: FastifyRequest): string {
  if (isAdminKeyManagementOperation(request)) {
    return 'Admin API requires a manage:keys-scoped or admin credential for this operation';
  }

  return 'Admin API requires an admin-scoped credential for this operation';
}

function resolveAdminRateLimitState(rateLimitConfig: AdminRateLimitConfig | undefined): ResolvedAdminRateLimitState {
  return {
    global: resolveAdminGlobalRateLimit(rateLimitConfig?.global),
    authFailures: resolveAdminAuthFailureRateLimit(rateLimitConfig?.authFailures),
  };
}

function createAdminAuditLogger(logger: Logger | undefined): Pick<Logger, 'info' | 'warn'> | undefined {
  if (!logger) {
    return undefined;
  }

  return typeof logger.child === 'function'
    ? logger.child({ audit: true, auditScope: 'admin-auth' })
    : logger;
}

function buildAdminAuthAuditContext(
  request: FastifyRequest,
  sourceIp: string,
): {
  requestId: string;
  sourceIp: string;
  method: string;
  route: string | undefined;
  operationId: string | undefined;
} {
  return {
    requestId: request.id,
    sourceIp,
    method: request.method,
    route: request.routeOptions.url,
    operationId: getOperationId(request),
  };
}

function getRequestPath(request: FastifyRequest): string {
  const pathOnly = request.url.split('?')[0];
  return pathOnly && pathOnly.length > 0 ? pathOnly : '/';
}

function isAdminKeyManagementOperation(request: FastifyRequest): boolean {
  const operationId = getOperationId(request);
  return typeof operationId === 'string' && ADMIN_KEY_MANAGEMENT_OPERATION_IDS.has(operationId);
}

function resolveRequiredAdminApiKeyScopes(request: FastifyRequest): string[] {
  if (isAdminKeyManagementOperation(request)) {
    return [ADMIN_KEY_MANAGEMENT_SCOPE];
  }

  const operationId = getOperationId(request);
  if (typeof operationId !== 'string' || !isMutatingRequest(request)) {
    return [];
  }

  return [ADMIN_WRITE_SCOPE, operationId];
}

function isUnrestrictedAdminApiKey(identity: AdminRequestAuthIdentity): boolean {
  return identity.method === 'api-key'
    && identity.role === 'admin'
    && (
      (identity.scopes?.length ?? 0) === 0
      || ((identity.scopes?.length ?? 0) === 1 && identity.scopes?.[0] === '*')
    );
}

function hasAdminScope(identity: AdminRequestAuthIdentity, scope: string): boolean {
  return identity.scopes?.includes(scope) === true;
}

function isOperatorUiRequest(request: FastifyRequest): boolean {
  const path = getRequestPath(request);
  return path === '/ui'
    || path === '/ui-legacy'
    || path.startsWith('/ui/')
    || path.startsWith('/ui-legacy/');
}

function resolveAdminGlobalRateLimit(
  config: AdminGlobalRateLimitConfig | undefined,
): ResolvedAdminGlobalRateLimit {
  return {
    enabled: config?.enabled ?? DEFAULT_ADMIN_GLOBAL_RATE_LIMIT.enabled,
    windowMs: config?.windowMs ?? DEFAULT_ADMIN_GLOBAL_RATE_LIMIT.windowMs,
    maxRequests: config?.maxRequests ?? DEFAULT_ADMIN_GLOBAL_RATE_LIMIT.maxRequests,
  };
}

function resolveAdminAuthFailureRateLimit(
  config: AdminAuthFailureRateLimitConfig | undefined,
): ResolvedAdminAuthFailureRateLimit {
  return {
    enabled: config?.enabled ?? DEFAULT_ADMIN_AUTH_FAILURE_RATE_LIMIT.enabled,
    windowMs: config?.windowMs ?? DEFAULT_ADMIN_AUTH_FAILURE_RATE_LIMIT.windowMs,
    maxFailures: config?.maxFailures ?? DEFAULT_ADMIN_AUTH_FAILURE_RATE_LIMIT.maxFailures,
  };
}

function resolveAdminMtlsServerOptions(mtlsConfig: AdminMtlsConfig | undefined): https.ServerOptions | undefined {
  if (!mtlsConfig) {
    return undefined;
  }

  const cert = resolveConfiguredSecretMaterial(
    {
      inline: mtlsConfig.cert,
      env: mtlsConfig.certEnv,
      file: mtlsConfig.certFile,
    },
    'admin.auth.mtls.cert',
    'cert',
    true,
  );
  const key = resolveConfiguredSecretMaterial(
    {
      inline: mtlsConfig.key,
      env: mtlsConfig.keyEnv,
      file: mtlsConfig.keyFile,
    },
    'admin.auth.mtls.key',
    'key',
    true,
  );
  const ca = resolveConfiguredSecretMaterial(
    {
      inline: mtlsConfig.ca,
      env: mtlsConfig.caEnv,
      file: mtlsConfig.caFile,
    },
    'admin.auth.mtls.ca',
    'ca',
    true,
  );
  const passphrase = resolveConfiguredSecretMaterial(
    {
      inline: mtlsConfig.passphrase,
      env: mtlsConfig.passphraseEnv,
      file: mtlsConfig.passphraseFile,
    },
    'admin.auth.mtls.passphrase',
    'passphrase',
    true,
  );

  if (!cert.configured || !key.configured || !ca.configured || !cert.value || !key.value || !ca.value) {
    throw new Error('admin.auth.mtls requires cert, key, and ca material');
  }

  return {
    cert: cert.value,
    key: key.value,
    ca: ca.value,
    ...(passphrase.value ? { passphrase: passphrase.value } : {}),
    requestCert: true,
    rejectUnauthorized: false,
  };
}
