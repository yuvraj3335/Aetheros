import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Logger } from 'pino';
import * as oidc from 'openid-client';
import type { AdminAuthRole, AdminConfig, AdminOidcConfig } from '../config/schema.js';
import { getAdminRouteSchema } from './openapi.js';

export const ADMIN_OIDC_LOGIN_PATH = '/admin/login';
export const ADMIN_OIDC_CALLBACK_PATH = '/admin/oidc/callback';
export const ADMIN_OIDC_LOGIN_COOKIE_NAME = 'aetheros_admin_oidc_login';
export const ADMIN_OIDC_SESSION_COOKIE_NAME = 'aetheros_admin_session';

const ADMIN_OIDC_DEFAULT_SCOPES = ['openid', 'profile', 'email'] as const;
const ADMIN_OIDC_LOGIN_TTL_SECONDS = 10 * 60;
const ADMIN_OIDC_SESSION_MAX_AGE_SECONDS = 60 * 60;
const ADMIN_OIDC_LOGIN_ISSUER = 'aetheros-admin-oidc-login';
const ADMIN_OIDC_SESSION_ISSUER = 'aetheros-admin-oidc-session';
const ADMIN_OIDC_SESSION_VERSION = 2;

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

interface RegisterAdminOidcRoutesOptions {
  getAdminConfig: () => AdminConfig | undefined;
  logger?: Logger;
}

const oidcDiscoveryCache = new Map<string, Promise<oidc.Configuration>>();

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
      reply.status(404).send({
        error: 'OIDC login is not configured for this admin server',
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
      reply.header(
        'set-cookie',
        serializeAdminCookie(
          ADMIN_OIDC_LOGIN_COOKIE_NAME,
          encodeSignedJwt(loginClaims, oidcConfig.clientSecret),
          {
            expiresAtMs: loginClaims.exp * 1000,
            httpOnly: true,
            sameSite: 'Lax',
            secure: shouldUseSecureAdminOidcCookie(oidcConfig),
          },
        ),
      );
      reply.redirect(authorizationUrl.href, 302);
    } catch (error) {
      options.logger?.error({
        err: error,
        route: ADMIN_OIDC_LOGIN_PATH,
      }, 'Failed to start admin OIDC login flow');
      reply.status(502).send({
        error: 'Failed to initialize OIDC login',
      });
    }
  });

  app.get(ADMIN_OIDC_CALLBACK_PATH, {
    schema: getAdminRouteSchema('completeAdminOidcLogin'),
  }, async (request, reply) => {
    const adminConfig = options.getAdminConfig();
    const oidcConfig = adminConfig?.oidc;
    if (!oidcConfig) {
      reply.status(404).send({
        error: 'OIDC login is not configured for this admin server',
      });
      return;
    }

    const loginClaims = readAdminOidcLoginClaims(request, oidcConfig);
    if (!loginClaims) {
      reply.header(
        'set-cookie',
        serializeAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, '', {
          expiresAtMs: 0,
          httpOnly: true,
          sameSite: 'Lax',
          secure: shouldUseSecureAdminOidcCookie(oidcConfig),
        }),
      );
      reply.status(400).send({
        error: 'OIDC login state is missing or invalid',
      });
      return;
    }

    const callbackUrl = new URL(request.url, loginClaims.redirectUri);
    const providerError = callbackUrl.searchParams.get('error');
    if (providerError) {
      reply.header(
        'set-cookie',
        serializeAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, '', {
          expiresAtMs: 0,
          httpOnly: true,
          sameSite: 'Lax',
          secure: shouldUseSecureAdminOidcCookie(oidcConfig),
        }),
      );
      reply.status(400).send({
        error: callbackUrl.searchParams.get('error_description') ?? providerError,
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

      const issuedAt = getUnixTimestampSeconds();
      const expiresIn = tokenResponse.expiresIn();
      const sessionClaims: AdminOidcSessionClaims = {
        iss: ADMIN_OIDC_SESSION_ISSUER,
        version: ADMIN_OIDC_SESSION_VERSION,
        iat: issuedAt,
        exp: issuedAt + normalizeSessionLifetimeSeconds(expiresIn),
        jti: randomUUID(),
        sub: claims.sub,
        role: resolveAdminOidcRole(claims as Record<string, unknown>, oidcConfig),
        issuerUrl: oidcConfig.issuerUrl,
        clientId: oidcConfig.clientId,
        ...(typeof claims.email === 'string' ? { email: claims.email } : {}),
        ...(typeof claims.name === 'string' ? { name: claims.name } : {}),
      };

      reply.header('cache-control', 'no-store');
      reply.header('set-cookie', [
        serializeAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, '', {
          expiresAtMs: 0,
          httpOnly: true,
          sameSite: 'Lax',
          secure: shouldUseSecureAdminOidcCookie(oidcConfig),
        }),
        serializeAdminCookie(
          ADMIN_OIDC_SESSION_COOKIE_NAME,
          encodeSignedJwt(sessionClaims, oidcConfig.clientSecret),
          {
            expiresAtMs: sessionClaims.exp * 1000,
            httpOnly: true,
            sameSite: 'Lax',
            secure: shouldUseSecureAdminOidcCookie(oidcConfig),
          },
        ),
      ]);
      reply.redirect(loginClaims.returnTo, 302);
    } catch (error) {
      options.logger?.error({
        err: error,
        route: ADMIN_OIDC_CALLBACK_PATH,
      }, 'Failed to complete admin OIDC login flow');
      reply.header(
        'set-cookie',
        serializeAdminCookie(ADMIN_OIDC_LOGIN_COOKIE_NAME, '', {
          expiresAtMs: 0,
          httpOnly: true,
          sameSite: 'Lax',
          secure: shouldUseSecureAdminOidcCookie(oidcConfig),
        }),
      );
      reply.status(400).send({
        error: 'OIDC login failed',
      });
    }
  });
}

export function isAdminOidcConfigured(adminConfig: AdminConfig | undefined): boolean {
  return !!adminConfig?.oidc;
}

export function isAdminOidcPublicPath(pathname: string): boolean {
  return pathname === ADMIN_OIDC_LOGIN_PATH || pathname === ADMIN_OIDC_CALLBACK_PATH;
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

export function readAdminOidcSessionIdentity(
  request: FastifyRequest,
  adminConfig: AdminConfig | undefined,
): AdminOidcSessionIdentity | null {
  const oidcConfig = adminConfig?.oidc;
  if (!oidcConfig) {
    return null;
  }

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

  if (claims.role !== 'admin' && claims.role !== 'viewer') {
    return null;
  }

  return {
    actor: claims.sub,
    role: claims.role,
    subject: claims.sub,
    sessionId: claims.jti,
    ...(typeof claims.email === 'string' ? { email: claims.email } : {}),
    ...(typeof claims.name === 'string' ? { name: claims.name } : {}),
  };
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

  if (candidate.startsWith(ADMIN_OIDC_LOGIN_PATH) || candidate.startsWith(ADMIN_OIDC_CALLBACK_PATH)) {
    return '/ui';
  }

  return candidate.startsWith('/ui') || candidate.startsWith('/ui-legacy') ? candidate : '/ui';
}

function normalizeSessionLifetimeSeconds(expiresIn: number | undefined): number {
  if (typeof expiresIn !== 'number' || !Number.isFinite(expiresIn)) {
    return ADMIN_OIDC_SESSION_MAX_AGE_SECONDS;
  }

  return Math.max(60, Math.min(Math.floor(expiresIn), ADMIN_OIDC_SESSION_MAX_AGE_SECONDS));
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
