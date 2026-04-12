import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Logger } from 'pino';
import * as oidc from 'openid-client';
import type { AdminAuthRole, AdminConfig, AdminOidcConfig } from '../config/schema.js';
import { sendApiError } from './api-errors.js';
import { getAdminRouteSchema } from './openapi.js';

export const ADMIN_OIDC_LOGIN_PATH = '/admin/login';
export const ADMIN_OIDC_CALLBACK_PATH = '/admin/oidc/callback';
export const ADMIN_OIDC_LOGOUT_PATH = '/admin/logout';
export const ADMIN_OIDC_LOGIN_COOKIE_NAME = 'aetheros_admin_oidc_login';
export const ADMIN_OIDC_SESSION_COOKIE_NAME = 'aetheros_admin_session';

const ADMIN_OIDC_DEFAULT_SCOPES = ['openid', 'profile', 'email'] as const;
const ADMIN_OIDC_LOGIN_TTL_SECONDS = 10 * 60;
const ADMIN_OIDC_DEFAULT_SESSION_MAX_AGE_SECONDS = 60 * 60;
const ADMIN_OIDC_SESSION_REFRESH_WINDOW_SECONDS = 60;
const ADMIN_OIDC_LOGIN_ISSUER = 'aetheros-admin-oidc-login';
const ADMIN_OIDC_SESSION_ISSUER = 'aetheros-admin-oidc-session';
const ADMIN_OIDC_SESSION_VERSION = 3;

interface AdminOidcPendingLoginClaims {
  iss: typeof ADMIN_OIDC_LOGIN_ISSUER;
  iat: number;
  exp: number;
  state: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  returnTo: string;
}

interface AdminOidcSessionClaims {
  iss: typeof ADMIN_OIDC_SESSION_ISSUER;
  version: typeof ADMIN_OIDC_SESSION_VERSION;
  iat: number;
  exp: number;
  jti: string;
  serverId: string;
  sub: string;
  role: AdminAuthRole;
  issuerUrl: string;
  clientId: string;
  email?: string;
  name?: string;
}

export interface AdminOidcSessionIdentity {
  actor: string;
  role: AdminAuthRole;
  subject: string;
  sessionId: string;
  email?: string;
  name?: string;
}

export interface AdminOidcJwtVerificationMetadata {
  issuer: string;
  jwksUri: string;
}

interface StoredAdminOidcSession {
  sessionId: string;
  serverId: string;
  subject: string;
  role: AdminAuthRole;
  issuerUrl: string;
  clientId: string;
  accessTokenExpiresAt: number;
  sessionExpiresAt: number;
  refreshToken: string | null;
  email?: string;
  name?: string;
}

interface RegisterAdminOidcRoutesOptions {
  getAdminConfig: () => AdminConfig | undefined;
  logger?: Logger;
  sessionNamespace: string;
}

const oidcDiscoveryCache = new Map<string, Promise<oidc.Configuration>>();
const oidcSessionStore = new Map<string, StoredAdminOidcSession>();
const oidcSessionRefreshes = new Map<string, Promise<StoredAdminOidcSession | null>>();

export function resetAdminOidcStateForTests(): void {
  oidcDiscoveryCache.clear();
  clearAdminOidcSessions();
}

export function clearAdminOidcSessions(options: {
  sessionNamespace?: string;
} = {}): void {
  if (!options.sessionNamespace) {
    oidcSessionStore.clear();
    oidcSessionRefreshes.clear();
    return;
  }

  for (const [sessionId, session] of oidcSessionStore.entries()) {
    if (session.serverId === options.sessionNamespace) {
      oidcSessionStore.delete(sessionId);
      oidcSessionRefreshes.delete(sessionId);
    }
  }
}

export function registerAdminOidcRoutes(
  app: FastifyInstance,
  options: RegisterAdminOidcRoutesOptions,
): void {
  app.get(ADMIN_OIDC_LOGIN_PATH, {
    schema: getAdminRouteSchema('startAdminOidcLogin'),
  }, async (request, reply) => {
    const adminConfig = options.getAdminConfig();
    const oidcConfig = adminConfig?.oidc;
    if (!oidcConfig) {
      sendApiError(reply, {
        statusCode: 404,
        message: 'OIDC login is not configured for this admin server',
        requestId: request.id,
      });
      return;
    }

    try {
      const provider = await getOidcConfiguration(oidcConfig);
      const returnTo = normalizeAdminOidcReturnTo(request.query);
      const codeVerifier = oidc.randomPKCECodeVerifier();
      const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
      const state = oidc.randomState();
      const nonce = oidc.randomState();
      const authorizationUrl = oidc.buildAuthorizationUrl(provider, {
        redirect_uri: oidcConfig.redirectUri,
        scope: resolveAdminOidcScopes(oidcConfig).join(' '),
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        state,
        nonce,
      });
      const issuedAt = getUnixTimestampSeconds();
      const loginClaims: AdminOidcPendingLoginClaims = {
        iss: ADMIN_OIDC_LOGIN_ISSUER,
        iat: issuedAt,
        exp: issuedAt + ADMIN_OIDC_LOGIN_TTL_SECONDS,
        state,
        nonce,
        codeVerifier,
        redirectUri: oidcConfig.redirectUri,
        returnTo,
      };

      reply.header('cache-control', 'no-store');
      appendSetCookieHeader(reply, serializeAdminCookie(
          ADMIN_OIDC_LOGIN_COOKIE_NAME,
          encodeSignedJwt(loginClaims, oidcConfig.clientSecret),
          {
            expiresAtMs: loginClaims.exp * 1000,
            httpOnly: true,
            sameSite: 'Lax',
            secure: shouldUseSecureAdminOidcCookie(oidcConfig),
          },
        ));
      reply.redirect(authorizationUrl.href, 302);
    } catch (error) {
      options.logger?.error({
        err: error,
        route: ADMIN_OIDC_LOGIN_PATH,
      }, 'Failed to start admin OIDC login flow');
      sendApiError(reply, {
        statusCode: 502,
        message: 'Failed to initialize OIDC login',
        requestId: request.id,
      });
    }
  });

  app.get(ADMIN_OIDC_CALLBACK_PATH, {
    schema: getAdminRouteSchema('completeAdminOidcLogin'),
  }, async (request, reply) => {
    const adminConfig = options.getAdminConfig();
    const oidcConfig = adminConfig?.oidc;
    if (!oidcConfig) {
      sendApiError(reply, {
        statusCode: 404,
        message: 'OIDC login is not configured for this admin server',
        requestId: request.id,
      });
      return;
    }

    const loginClaims = readAdminOidcLoginClaims(request, oidcConfig);
    if (!loginClaims) {
      appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, oidcConfig));
      sendApiError(reply, {
        statusCode: 400,
        message: 'OIDC login state is missing or invalid',
        requestId: request.id,
      });
      return;
    }

    const callbackUrl = new URL(request.url, loginClaims.redirectUri);
    const providerError = callbackUrl.searchParams.get('error');
    if (providerError) {
      appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, oidcConfig));
      sendApiError(reply, {
        statusCode: 400,
        message: callbackUrl.searchParams.get('error_description') ?? providerError,
        requestId: request.id,
      });
      return;
    }

    try {
      const provider = await getOidcConfiguration(oidcConfig);
      const tokenResponse = await oidc.authorizationCodeGrant(
        provider,
        callbackUrl,
        {
          pkceCodeVerifier: loginClaims.codeVerifier,
          expectedState: loginClaims.state,
          expectedNonce: loginClaims.nonce,
        },
      );
      const claims = tokenResponse.claims();
      if (!claims?.sub) {
        throw new Error('OIDC provider response did not include an id_token subject');
      }

      const session = createStoredAdminOidcSession(
        tokenResponse,
        claims as Record<string, unknown> & { sub: string },
        oidcConfig,
        options.sessionNamespace,
      );
      storeAdminOidcSession(session);

      reply.header('cache-control', 'no-store');
      appendSetCookieHeader(reply, [
        expireAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, oidcConfig),
        createAdminOidcSessionCookie(session, oidcConfig),
      ]);
      reply.redirect(loginClaims.returnTo, 302);
    } catch (error) {
      options.logger?.error({
        err: error,
        route: ADMIN_OIDC_CALLBACK_PATH,
      }, 'Failed to complete admin OIDC login flow');
      appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, oidcConfig));
      sendApiError(reply, {
        statusCode: 400,
        message: 'OIDC login failed',
        requestId: request.id,
      });
    }
  });

  app.get(ADMIN_OIDC_LOGOUT_PATH, {
    schema: getAdminRouteSchema('logoutAdminOidcSession'),
  }, async (request, reply) => {
    const oidcConfig = options.getAdminConfig()?.oidc;
    if (oidcConfig) {
      pruneExpiredAdminOidcSessions();
      const claims = readAdminOidcSessionClaims(request, oidcConfig);
      if (claims?.jti) {
        revokeAdminOidcSession(claims.jti);
      }

      reply.header('cache-control', 'no-store');
      appendSetCookieHeader(reply, [
        expireAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, oidcConfig),
        expireAdminCookie(ADMIN_OIDC_SESSION_COOKIE_NAME, oidcConfig),
      ]);
    }

    reply.code(204).send();
  });
}

export function isAdminOidcConfigured(adminConfig: AdminConfig | undefined): boolean {
  return !!adminConfig?.oidc;
}

export function isAdminOidcPublicPath(pathname: string): boolean {
  return pathname === ADMIN_OIDC_LOGIN_PATH
    || pathname === ADMIN_OIDC_CALLBACK_PATH
    || pathname === ADMIN_OIDC_LOGOUT_PATH;
}

export function buildAdminOidcLoginHref(returnTo: string): string {
  const searchParams = new URLSearchParams({
    returnTo: normalizeAdminOidcReturnTo(returnTo),
  });
  return `${ADMIN_OIDC_LOGIN_PATH}?${searchParams.toString()}`;
}

export function sanitizeAdminOidcConfig(oidcConfig: AdminOidcConfig): AdminOidcConfig {
  return {
    ...oidcConfig,
    clientSecret: oidcConfig.clientSecret.length > 0 ? '[REDACTED]' : '',
  };
}

export function resolveAdminOidcRole(
  claims: Record<string, unknown>,
  oidcConfig: AdminOidcConfig,
): AdminAuthRole {
  const roleClaimPath = normalizeAdminOidcRoleClaimPath(oidcConfig.roleClaimPath);
  if (roleClaimPath.length === 0) {
    return 'viewer';
  }

  const claimValues = readAdminOidcClaimValues(claims, roleClaimPath);
  const adminGroup = normalizeAdminOidcComparableValue(oidcConfig.adminGroup);
  if (adminGroup && claimValues.includes(adminGroup)) {
    return 'admin';
  }

  const viewerGroup = normalizeAdminOidcComparableValue(oidcConfig.viewerGroup);
  if (viewerGroup && claimValues.includes(viewerGroup)) {
    return 'viewer';
  }

  return 'viewer';
}

export async function resolveAdminOidcJwtVerificationMetadata(
  oidcConfig: AdminOidcConfig,
): Promise<AdminOidcJwtVerificationMetadata> {
  const provider = await getOidcConfiguration(oidcConfig);
  const serverMetadata = provider.serverMetadata();
  const issuer = typeof serverMetadata.issuer === 'string' && serverMetadata.issuer.length > 0
    ? serverMetadata.issuer
    : oidcConfig.issuerUrl;
  const jwksUri = oidcConfig.jwksUri
    ?? (typeof serverMetadata.jwks_uri === 'string' ? serverMetadata.jwks_uri : '');

  if (!jwksUri) {
    throw new Error('OIDC provider metadata did not include jwks_uri and admin.oidc.jwksUri is not configured');
  }

  return {
    issuer,
    jwksUri,
  };
}

export async function readAdminOidcSessionIdentity(
  request: FastifyRequest,
  reply: FastifyReply,
  adminConfig: AdminConfig | undefined,
  options: {
    allowRefresh?: boolean;
    logger?: Pick<Logger, 'warn'>;
    sessionNamespace?: string;
  } = {},
): Promise<AdminOidcSessionIdentity | null> {
  const oidcConfig = adminConfig?.oidc;
  if (!oidcConfig) {
    return null;
  }

  pruneExpiredAdminOidcSessions();
  const claims = readAdminOidcSessionClaims(request, oidcConfig);
  if (!claims) {
    return null;
  }

  if (typeof options.sessionNamespace === 'string' && claims.serverId !== options.sessionNamespace) {
    appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_SESSION_COOKIE_NAME, oidcConfig));
    return null;
  }

  let session = oidcSessionStore.get(claims.jti);
  if (!session) {
    appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_SESSION_COOKIE_NAME, oidcConfig));
    return null;
  }

  if (
    session.serverId !== claims.serverId
    || session.issuerUrl !== oidcConfig.issuerUrl
    || session.clientId !== oidcConfig.clientId
    || session.subject !== claims.sub
  ) {
    revokeAdminOidcSession(session.sessionId);
    appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_SESSION_COOKIE_NAME, oidcConfig));
    return null;
  }

  const now = getUnixTimestampSeconds();
  if (session.sessionExpiresAt <= now) {
    revokeAdminOidcSession(session.sessionId);
    appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_SESSION_COOKIE_NAME, oidcConfig));
    return null;
  }

  const shouldRefresh = (
    options.allowRefresh !== false
    && session.refreshToken
    && session.accessTokenExpiresAt - now <= ADMIN_OIDC_SESSION_REFRESH_WINDOW_SECONDS
    && session.sessionExpiresAt > now
  );
  if (shouldRefresh) {
    const refreshedSession = await refreshAdminOidcSession(session, oidcConfig, options.logger);
    if (!refreshedSession) {
      appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_SESSION_COOKIE_NAME, oidcConfig));
      return null;
    }

    session = refreshedSession;
    appendSetCookieHeader(reply, createAdminOidcSessionCookie(session, oidcConfig));
  }

  if (session.accessTokenExpiresAt <= getUnixTimestampSeconds()) {
    revokeAdminOidcSession(session.sessionId);
    appendSetCookieHeader(reply, expireAdminCookie(ADMIN_OIDC_SESSION_COOKIE_NAME, oidcConfig));
    return null;
  }

  return {
    actor: session.subject,
    role: session.role,
    subject: session.subject,
    sessionId: session.sessionId,
    ...(typeof session.email === 'string' ? { email: session.email } : {}),
    ...(typeof session.name === 'string' ? { name: session.name } : {}),
  };
}

function readAdminOidcSessionClaims(
  request: FastifyRequest,
  oidcConfig: AdminOidcConfig,
): AdminOidcSessionClaims | null {
  const rawCookie = getAdminCookieValue(request.headers.cookie, ADMIN_OIDC_SESSION_COOKIE_NAME);
  if (!rawCookie) {
    return null;
  }

  const claims = decodeSignedJwt<AdminOidcSessionClaims>(rawCookie, oidcConfig.clientSecret);
  if (!claims || claims.iss !== ADMIN_OIDC_SESSION_ISSUER) {
    return null;
  }

  if (claims.version !== ADMIN_OIDC_SESSION_VERSION) {
    return null;
  }

  if (claims.issuerUrl !== oidcConfig.issuerUrl || claims.clientId !== oidcConfig.clientId) {
    return null;
  }

  if (typeof claims.sub !== 'string' || claims.sub.length === 0) {
    return null;
  }

  if (typeof claims.jti !== 'string' || claims.jti.length === 0) {
    return null;
  }

  if (typeof claims.serverId !== 'string' || claims.serverId.length === 0) {
    return null;
  }

  if (claims.role !== 'admin' && claims.role !== 'viewer') {
    return null;
  }

  return claims;
}

function readAdminOidcLoginClaims(
  request: FastifyRequest,
  oidcConfig: AdminOidcConfig,
): AdminOidcPendingLoginClaims | null {
  const rawCookie = getAdminCookieValue(request.headers.cookie, ADMIN_OIDC_LOGIN_COOKIE_NAME);
  if (!rawCookie) {
    return null;
  }

  const claims = decodeSignedJwt<AdminOidcPendingLoginClaims>(rawCookie, oidcConfig.clientSecret);
  if (!claims || claims.iss !== ADMIN_OIDC_LOGIN_ISSUER) {
    return null;
  }

  if (claims.redirectUri !== oidcConfig.redirectUri) {
    return null;
  }

  return claims;
}

function createStoredAdminOidcSession(
  tokenResponse: Awaited<ReturnType<typeof oidc.authorizationCodeGrant>>,
  claims: Record<string, unknown> & { sub: string },
  oidcConfig: AdminOidcConfig,
  sessionNamespace: string,
): StoredAdminOidcSession {
  const issuedAt = getUnixTimestampSeconds();
  const sessionExpiresAt = issuedAt + resolveAdminOidcSessionMaxAgeSeconds(oidcConfig);
  const accessTokenExpiresAt = Math.min(
    sessionExpiresAt,
    issuedAt + normalizeAccessTokenLifetimeSeconds(tokenResponse.expiresIn()),
  );

  return {
    sessionId: randomUUID(),
    serverId: sessionNamespace,
    subject: claims.sub,
    role: resolveAdminOidcRole(claims, oidcConfig),
    issuerUrl: oidcConfig.issuerUrl,
    clientId: oidcConfig.clientId,
    accessTokenExpiresAt,
    sessionExpiresAt,
    refreshToken: typeof tokenResponse.refresh_token === 'string' && tokenResponse.refresh_token.length > 0
      ? tokenResponse.refresh_token
      : null,
    ...(typeof claims.email === 'string' ? { email: claims.email } : {}),
    ...(typeof claims.name === 'string' ? { name: claims.name } : {}),
  };
}

function storeAdminOidcSession(session: StoredAdminOidcSession): void {
  pruneExpiredAdminOidcSessions();
  oidcSessionStore.set(session.sessionId, session);
}

function revokeAdminOidcSession(sessionId: string): void {
  oidcSessionStore.delete(sessionId);
  oidcSessionRefreshes.delete(sessionId);
}

function pruneExpiredAdminOidcSessions(now = getUnixTimestampSeconds()): void {
  for (const [sessionId, session] of oidcSessionStore.entries()) {
    if (
      session.sessionExpiresAt <= now
      || (session.accessTokenExpiresAt <= now && !session.refreshToken)
    ) {
      oidcSessionStore.delete(sessionId);
      oidcSessionRefreshes.delete(sessionId);
    }
  }
}

function createAdminOidcSessionCookie(
  session: StoredAdminOidcSession,
  oidcConfig: AdminOidcConfig,
): string {
  const sessionClaims = buildAdminOidcSessionClaims(session);
  return serializeAdminCookie(
    ADMIN_OIDC_SESSION_COOKIE_NAME,
    encodeSignedJwt(sessionClaims, oidcConfig.clientSecret),
    {
      expiresAtMs: sessionClaims.exp * 1000,
      httpOnly: true,
      sameSite: 'Lax',
      secure: shouldUseSecureAdminOidcCookie(oidcConfig),
    },
  );
}

function buildAdminOidcSessionClaims(
  session: StoredAdminOidcSession,
  issuedAt = getUnixTimestampSeconds(),
): AdminOidcSessionClaims {
  return {
    iss: ADMIN_OIDC_SESSION_ISSUER,
    version: ADMIN_OIDC_SESSION_VERSION,
    iat: issuedAt,
    exp: session.sessionExpiresAt,
    jti: session.sessionId,
    serverId: session.serverId,
    sub: session.subject,
    role: session.role,
    issuerUrl: session.issuerUrl,
    clientId: session.clientId,
    ...(typeof session.email === 'string' ? { email: session.email } : {}),
    ...(typeof session.name === 'string' ? { name: session.name } : {}),
  };
}

function resolveAdminOidcSessionMaxAgeSeconds(oidcConfig: AdminOidcConfig): number {
  return Number.isInteger(oidcConfig.sessionMaxAgeSec) && (oidcConfig.sessionMaxAgeSec as number) >= 60
    ? oidcConfig.sessionMaxAgeSec as number
    : ADMIN_OIDC_DEFAULT_SESSION_MAX_AGE_SECONDS;
}

function normalizeAccessTokenLifetimeSeconds(expiresIn: number | undefined): number {
  if (typeof expiresIn !== 'number' || !Number.isFinite(expiresIn)) {
    return ADMIN_OIDC_DEFAULT_SESSION_MAX_AGE_SECONDS;
  }

  return Math.max(1, Math.floor(expiresIn));
}

async function refreshAdminOidcSession(
  session: StoredAdminOidcSession,
  oidcConfig: AdminOidcConfig,
  logger?: Pick<Logger, 'warn'>,
): Promise<StoredAdminOidcSession | null> {
  const inflightRefresh = oidcSessionRefreshes.get(session.sessionId);
  if (inflightRefresh) {
    return inflightRefresh;
  }

  const refreshPromise = (async () => {
    const currentSession = oidcSessionStore.get(session.sessionId);
    if (currentSession !== session) {
      return currentSession ?? null;
    }

    if (!session.refreshToken) {
      return session;
    }

    try {
      const provider = await getOidcConfiguration(oidcConfig);
      const tokenResponse = await oidc.refreshTokenGrant(provider, session.refreshToken);
      const refreshedSession = buildRefreshedAdminOidcSession(session, tokenResponse, oidcConfig);
      if (oidcSessionStore.get(session.sessionId) !== session) {
        return oidcSessionStore.get(session.sessionId) ?? null;
      }

      storeAdminOidcSession(refreshedSession);
      return refreshedSession;
    } catch (error) {
      if (oidcSessionStore.get(session.sessionId) === session) {
        revokeAdminOidcSession(session.sessionId);
      }

      logger?.warn({
        err: error,
        sessionId: session.sessionId,
        subject: session.subject,
      }, 'Failed to refresh admin OIDC session');
      return null;
    } finally {
      oidcSessionRefreshes.delete(session.sessionId);
    }
  })();

  oidcSessionRefreshes.set(session.sessionId, refreshPromise);
  return refreshPromise;
}

function buildRefreshedAdminOidcSession(
  session: StoredAdminOidcSession,
  tokenResponse: Awaited<ReturnType<typeof oidc.refreshTokenGrant>>,
  oidcConfig: AdminOidcConfig,
): StoredAdminOidcSession {
  const claims = tokenResponse.claims() as Record<string, unknown> | undefined;
  if (claims && typeof claims.sub === 'string' && claims.sub !== session.subject) {
    throw new Error('OIDC session refresh returned a different subject');
  }

  if (claims && 'sub' in claims && typeof claims.sub !== 'string') {
    throw new Error('OIDC session refresh returned an invalid id_token subject');
  }

  const issuedAt = getUnixTimestampSeconds();
  const accessTokenExpiresAt = Math.min(
    session.sessionExpiresAt,
    issuedAt + normalizeAccessTokenLifetimeSeconds(tokenResponse.expiresIn()),
  );
  if (accessTokenExpiresAt <= issuedAt) {
    throw new Error('OIDC session exceeded the configured maximum age');
  }

  return {
    ...session,
    accessTokenExpiresAt,
    role: claims ? resolveAdminOidcRole(claims, oidcConfig) : session.role,
    refreshToken: typeof tokenResponse.refresh_token === 'string' && tokenResponse.refresh_token.length > 0
      ? tokenResponse.refresh_token
      : session.refreshToken,
    ...(claims && typeof claims.email === 'string' ? { email: claims.email } : {}),
    ...(claims && typeof claims.name === 'string' ? { name: claims.name } : {}),
  };
}

async function getOidcConfiguration(oidcConfig: AdminOidcConfig): Promise<oidc.Configuration> {
  const cacheKey = createHash('sha256')
    .update(JSON.stringify([
      oidcConfig.issuerUrl,
      oidcConfig.clientId,
      oidcConfig.redirectUri,
      oidcConfig.clientSecret,
      resolveAdminOidcScopes(oidcConfig),
    ]))
    .digest('base64url');
  const cached = oidcDiscoveryCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const discoveryPromise = oidc.discovery(
    new URL(oidcConfig.issuerUrl),
    oidcConfig.clientId,
    {
      client_secret: oidcConfig.clientSecret,
      redirect_uris: [oidcConfig.redirectUri],
      response_types: ['code'],
    },
    undefined,
    {
      ...(shouldAllowInsecureAdminOidcRequests(oidcConfig)
        ? {
          execute: [oidc.allowInsecureRequests],
        }
        : {}),
    },
  ).catch((error) => {
    oidcDiscoveryCache.delete(cacheKey);
    throw error;
  });

  oidcDiscoveryCache.set(cacheKey, discoveryPromise);
  return discoveryPromise;
}

function resolveAdminOidcScopes(oidcConfig: AdminOidcConfig): string[] {
  return Array.isArray(oidcConfig.scopes) && oidcConfig.scopes.length > 0
    ? [...oidcConfig.scopes]
    : [...ADMIN_OIDC_DEFAULT_SCOPES];
}

function normalizeAdminOidcRoleClaimPath(path: string | undefined): string[] {
  if (typeof path !== 'string') {
    return [];
  }

  return path
    .split('.')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

function readAdminOidcClaimValues(claims: Record<string, unknown>, path: string[]): string[] {
  let current: unknown = claims;

  for (const segment of path) {
    if (!isPlainObject(current)) {
      return [];
    }

    current = current[segment];
  }

  return normalizeAdminOidcClaimValues(current);
}

function normalizeAdminOidcClaimValues(value: unknown): string[] {
  if (typeof value === 'string') {
    const normalized = normalizeAdminOidcComparableValue(value);
    return normalized ? [normalized] : [];
  }

  if (!Array.isArray(value)) {
    return [];
  }

  const normalizedValues = value
    .map((entry) => normalizeAdminOidcComparableValue(entry))
    .filter((entry): entry is string => entry.length > 0);

  return Array.from(new Set(normalizedValues));
}

function normalizeAdminOidcComparableValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizeAdminOidcReturnTo(rawValue: unknown): string {
  const candidate = typeof rawValue === 'string'
    ? rawValue.trim()
    : rawValue && typeof rawValue === 'object' && 'returnTo' in rawValue
      ? normalizeAdminOidcReturnTo((rawValue as { returnTo?: unknown }).returnTo)
      : '';
  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) {
    return '/ui';
  }

  if (
    candidate.startsWith(ADMIN_OIDC_LOGIN_PATH)
    || candidate.startsWith(ADMIN_OIDC_CALLBACK_PATH)
    || candidate.startsWith(ADMIN_OIDC_LOGOUT_PATH)
  ) {
    return '/ui';
  }

  return candidate.startsWith('/ui') || candidate.startsWith('/ui-legacy') ? candidate : '/ui';
}

function shouldUseSecureAdminOidcCookie(oidcConfig: AdminOidcConfig): boolean {
  try {
    return new URL(oidcConfig.redirectUri).protocol === 'https:';
  } catch {
    return false;
  }
}

function shouldAllowInsecureAdminOidcRequests(oidcConfig: AdminOidcConfig): boolean {
  return isHttpUrl(oidcConfig.issuerUrl) || isHttpUrl(oidcConfig.jwksUri);
}

function isHttpUrl(value: string | undefined): boolean {
  if (typeof value !== 'string' || value.length === 0) {
    return false;
  }

  try {
    return new URL(value).protocol === 'http:';
  } catch {
    return false;
  }
}

function getUnixTimestampSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function encodeSignedJwt(payload: object, secret: string): string {
  const header = {
    alg: 'HS256',
    typ: 'JWT',
  };
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url');

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function decodeSignedJwt<TPayload extends { exp?: number }>(value: string, secret: string): TPayload | null {
  const segments = value.split('.');
  if (segments.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, providedSignature] = segments;
  const expectedSignature = createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url');
  if (!secureEquals(expectedSignature, providedSignature)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as TPayload;
    const expiresAt = typeof payload.exp === 'number' ? payload.exp : null;
    if (expiresAt !== null && expiresAt < getUnixTimestampSeconds()) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

function secureEquals(expected: string, actual: string): boolean {
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
}

function getAdminCookieValue(headerValue: string | string[] | undefined, cookieName: string): string | null {
  const cookieHeader = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (!cookieHeader) {
    return null;
  }

  const cookies = cookieHeader.split(';');
  for (const cookieEntry of cookies) {
    const separatorIndex = cookieEntry.indexOf('=');
    if (separatorIndex < 0) {
      continue;
    }

    const name = cookieEntry.slice(0, separatorIndex).trim();
    if (name !== cookieName) {
      continue;
    }

    return decodeURIComponent(cookieEntry.slice(separatorIndex + 1).trim());
  }

  return null;
}

function serializeAdminCookie(
  name: string,
  value: string,
  options: {
    expiresAtMs: number;
    httpOnly: boolean;
    sameSite: 'Lax' | 'Strict' | 'None';
    secure: boolean;
  },
): string {
  const segments = [`${name}=${encodeURIComponent(value)}`, 'Path=/'];
  if (options.httpOnly) {
    segments.push('HttpOnly');
  }

  segments.push(`SameSite=${options.sameSite}`);
  if (options.secure) {
    segments.push('Secure');
  }

  if (options.expiresAtMs <= 0) {
    segments.push('Max-Age=0');
    segments.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  } else {
    const maxAge = Math.max(0, Math.floor((options.expiresAtMs - Date.now()) / 1000));
    segments.push(`Max-Age=${maxAge}`);
    segments.push(`Expires=${new Date(options.expiresAtMs).toUTCString()}`);
  }

  return segments.join('; ');
}

function expireAdminCookie(name: string, oidcConfig: AdminOidcConfig): string {
  return serializeAdminCookie(name, '', {
    expiresAtMs: 0,
    httpOnly: true,
    sameSite: 'Lax',
    secure: shouldUseSecureAdminOidcCookie(oidcConfig),
  });
}

function appendSetCookieHeader(reply: FastifyReply, cookies: string | string[]): void {
  const nextCookies = Array.isArray(cookies) ? cookies : [cookies];
  const existingHeader = reply.getHeader('set-cookie');
  const existingCookies = Array.isArray(existingHeader)
    ? existingHeader.filter((value): value is string => typeof value === 'string')
    : typeof existingHeader === 'string'
      ? [existingHeader]
      : [];

  reply.header('set-cookie', [...existingCookies, ...nextCookies]);
}
