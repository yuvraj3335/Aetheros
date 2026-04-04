import { timingSafeEqual } from 'node:crypto';
import type https from 'node:https';
import tls from 'node:tls';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Logger } from 'pino';
import type {
  AdminApiKeyConfig,
  AdminAuthConfig,
  AdminAuthFailureRateLimitConfig,
  AdminConfig,
  AdminGlobalRateLimitConfig,
  AdminMtlsConfig,
  AdminRateLimitConfig,
} from '../config/schema.js';
import {
  resolveConfiguredSecretMaterial,
  sanitizeTransportTlsConfig,
} from '../plugins/logging/transport-security.js';
import { FixedWindowRateLimiter } from './rate-limit.js';

declare module 'fastify' {
  interface FastifyRequest {
    adminAuth: AdminRequestAuthIdentity | null;
  }
}

export interface AdminRequestAuthIdentity {
  actor: string;
  method: 'api-key' | 'mtls';
  keyName?: string;
  certificateCn?: string;
}

interface ResolvedAdminApiKey {
  name: string;
  secret: string;
  source: string;
}

interface ResolvedAdminSecurityState {
  enabled: boolean;
  requireAuthForReads: boolean;
  apiKeys: ResolvedAdminApiKey[];
  hasMtls: boolean;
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

const ADMIN_API_KEY_ENV = 'PLUGCORE_ADMIN_API_KEY';
const DEFAULT_ENV_ADMIN_API_KEY_NAME = 'env:PLUGCORE_ADMIN_API_KEY';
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
const MUTATING_OPERATION_IDS = new Set([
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
]);
const AUTHENTICATED_OPERATION_IDS = new Set([
  ...MUTATING_OPERATION_IDS,
  'importConfig',
]);

export function registerAdminSecurity(
  app: FastifyInstance,
  options: {
    getAdminConfig: () => AdminConfig | undefined;
    logger?: Logger;
  },
): void {
  app.decorateRequest('adminAuth', null);
  const globalRateLimiter = new FixedWindowRateLimiter();
  const authFailureRateLimiter = new FixedWindowRateLimiter();

  app.addHook('preHandler', async (request, reply) => {
    request.adminAuth = null;

    const adminConfig = options.getAdminConfig();
    const security = resolveAdminSecurityState(adminConfig?.auth);
    const rateLimit = resolveAdminRateLimitState(adminConfig?.rateLimit);

    if (rateLimit.global.enabled && shouldApplyAdminRateLimit(request)) {
      const decision = globalRateLimiter.consume('global', {
        windowMs: rateLimit.global.windowMs,
        limit: rateLimit.global.maxRequests,
      });
      if (!decision.allowed) {
        options.logger?.warn({
          sourceIp: getRequesterIp(request),
          rateLimit: 'global',
          limit: rateLimit.global.maxRequests,
          retryAfterMs: decision.retryAfterMs,
          method: request.method,
          route: request.routeOptions.url,
          operationId: getOperationId(request),
          statusCode: 429,
        }, 'Rejected admin API request due to global rate limit');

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
    const identity = authenticateAdminRequest(request, security);
    if (identity) {
      if (rateLimit.authFailures.enabled) {
        authFailureRateLimiter.reset(requesterIp);
      }
      request.adminAuth = identity;
      return;
    }

    if (rateLimit.authFailures.enabled) {
      const decision = authFailureRateLimiter.consume(requesterIp, {
        windowMs: rateLimit.authFailures.windowMs,
        limit: rateLimit.authFailures.maxFailures,
      });
      if (!decision.allowed) {
        options.logger?.warn({
          sourceIp: requesterIp,
          rateLimit: 'auth-failures',
          limit: rateLimit.authFailures.maxFailures,
          retryAfterMs: decision.retryAfterMs,
          method: request.method,
          route: request.routeOptions.url,
          operationId: getOperationId(request),
          statusCode: 429,
        }, 'Rejected admin API request due to repeated authentication failures');

        sendRateLimitResponse(reply, {
          message: 'Too many failed authentication attempts',
          retryAfterMs: decision.retryAfterMs,
        });
        return;
      }
    }

    options.logger?.warn({
      sourceIp: requesterIp,
      method: request.method,
      route: request.routeOptions.url,
      operationId: getOperationId(request),
      statusCode: 401,
    }, 'Rejected unauthenticated admin API request');

    reply.status(401).send({
      error: buildAuthFailureMessage(security),
    });
  });

  app.addHook('onResponse', async (request, reply) => {
    if (!isMutatingRequest(request)) {
      return;
    }

    options.logger?.info({
      actor: request.adminAuth?.actor ?? null,
      authMethod: request.adminAuth?.method ?? null,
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
    ...(adminConfig.auth ? { auth: sanitizeAdminAuthConfig(adminConfig.auth) } : {}),
  };
}

export function sanitizeAdminAuthConfig(authConfig: AdminAuthConfig): AdminAuthConfig {
  return {
    ...(Array.isArray(authConfig.apiKeys)
      ? {
        apiKeys: authConfig.apiKeys.map((apiKey) => ({
          ...apiKey,
          value: typeof apiKey.value === 'string' && apiKey.value.length > 0 ? '[REDACTED]' : undefined,
        })),
      }
      : {}),
    ...(authConfig.requireAuthForReads ? { requireAuthForReads: true } : {}),
    ...(authConfig.mtls ? { mtls: sanitizeTransportTlsConfig(authConfig.mtls) as AdminMtlsConfig } : {}),
  };
}

function resolveAdminSecurityState(authConfig: AdminAuthConfig | undefined): ResolvedAdminSecurityState {
  const configuredKeys = getConfiguredAdminApiKeys(authConfig);

  return {
    enabled: configuredKeys.length > 0 || !!authConfig?.mtls,
    requireAuthForReads: authConfig?.requireAuthForReads === true,
    apiKeys: configuredKeys
      .map((apiKey, index) => resolveAdminApiKey(apiKey, index))
      .filter((apiKey): apiKey is ResolvedAdminApiKey => apiKey !== null),
    hasMtls: !!authConfig?.mtls,
  };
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
        valueEnv: ADMIN_API_KEY_ENV,
      });
    }
  }

  return configured;
}

function resolveAdminApiKey(apiKey: AdminApiKeyConfig, index: number): ResolvedAdminApiKey | null {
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

    return {
      name: apiKey.name,
      secret: resolved.value,
      source: resolved.source ?? 'inline',
    };
  } catch {
    return null;
  }
}

function shouldRequireAuthentication(
  request: FastifyRequest,
  security: ResolvedAdminSecurityState,
): boolean {
  if (isAuthenticatedOperation(request)) {
    return true;
  }

  return security.requireAuthForReads && request.method !== 'OPTIONS';
}

function shouldApplyAdminRateLimit(request: FastifyRequest): boolean {
  return request.method !== 'OPTIONS';
}

function isMutatingRequest(request: FastifyRequest): boolean {
  const operationId = getOperationId(request);
  return typeof operationId === 'string' && MUTATING_OPERATION_IDS.has(operationId);
}

function isAuthenticatedOperation(request: FastifyRequest): boolean {
  const operationId = getOperationId(request);
  return typeof operationId === 'string' && AUTHENTICATED_OPERATION_IDS.has(operationId);
}

function getOperationId(request: FastifyRequest): string | undefined {
  const schema = request.routeOptions.schema as Record<string, unknown> | undefined;
  return typeof schema?.operationId === 'string' ? schema.operationId : undefined;
}

function authenticateAdminRequest(
  request: FastifyRequest,
  security: ResolvedAdminSecurityState,
): AdminRequestAuthIdentity | null {
  const providedApiKey = extractProvidedApiKey(request);
  if (providedApiKey) {
    const matchedApiKey = security.apiKeys.find((apiKey) => secureEquals(apiKey.secret, providedApiKey));
    if (matchedApiKey) {
      return {
        actor: matchedApiKey.name,
        method: 'api-key',
        keyName: matchedApiKey.name,
      };
    }
  }

  if (security.hasMtls) {
    return extractMtlsIdentity(request);
  }

  return null;
}

function extractProvidedApiKey(request: FastifyRequest): string | null {
  const authorization = getSingleHeaderValue(request.headers.authorization);
  if (authorization) {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim().length > 0) {
      return match[1].trim();
    }
  }

  const headerApiKey = getSingleHeaderValue(request.headers['x-api-key']);
  return headerApiKey?.trim().length ? headerApiKey.trim() : null;
}

function extractMtlsIdentity(request: FastifyRequest): AdminRequestAuthIdentity | null {
  const socket = request.raw.socket as tls.TLSSocket;
  if (typeof socket.getPeerCertificate !== 'function' || socket.authorized !== true) {
    return null;
  }

  const peerCertificate = socket.getPeerCertificate();
  const commonName = typeof peerCertificate?.subject?.CN === 'string'
    ? peerCertificate.subject.CN.trim()
    : '';
  if (!commonName) {
    return null;
  }

  return {
    actor: commonName,
    method: 'mtls',
    certificateCn: commonName,
  };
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
  reply.status(429).send({
    error: `${options.message}. Try again later.`,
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

function getSingleHeaderValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function buildAuthFailureMessage(security: ResolvedAdminSecurityState): string {
  if (security.apiKeys.length > 0 && security.hasMtls) {
    return 'Admin API authentication required via API key or trusted client certificate';
  }

  if (security.hasMtls) {
    return 'Admin API requires a trusted client certificate';
  }

  return 'Admin API authentication required via API key';
}

function resolveAdminRateLimitState(rateLimitConfig: AdminRateLimitConfig | undefined): ResolvedAdminRateLimitState {
  return {
    global: resolveAdminGlobalRateLimit(rateLimitConfig?.global),
    authFailures: resolveAdminAuthFailureRateLimit(rateLimitConfig?.authFailures),
  };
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
