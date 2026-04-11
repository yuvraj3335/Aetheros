import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('openid-client', () => ({
  discovery: vi.fn(),
  randomPKCECodeVerifier: vi.fn(),
  calculatePKCECodeChallenge: vi.fn(),
  randomState: vi.fn(),
  buildAuthorizationUrl: vi.fn(),
  authorizationCodeGrant: vi.fn(),
}));

import * as oidc from 'openid-client';
import {
  ADMIN_OIDC_LOGIN_COOKIE_NAME,
  ADMIN_OIDC_SESSION_COOKIE_NAME,
} from '../../../src/admin/oidc-auth.js';
import {
  createAdminApiHarness,
  type AdminApiHarness,
} from './admin-api.helpers.js';

function getSetCookieHeaders(headers: Record<string, string | string[] | undefined>): string[] {
  const setCookie = headers['set-cookie'];
  if (!setCookie) {
    return [];
  }

  return Array.isArray(setCookie) ? setCookie : [setCookie];
}

function getCookieHeader(setCookieHeaders: string[], cookieName: string): string {
  const cookie = setCookieHeaders.find((value) => value.startsWith(`${cookieName}=`));
  if (!cookie) {
    throw new Error(`Expected ${cookieName} cookie to be present`);
  }

  return cookie.split(';', 1)[0]!;
}

describe('admin OIDC login flow', () => {
  let harness: AdminApiHarness;
  let oidcSequence = 0;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
    oidcSequence += 1;
    harness.config.admin.oidc = {
      issuerUrl: 'https://idp.example.com',
      clientId: `operator-ui-${oidcSequence}`,
      clientSecret: 'oidc-client-secret',
      redirectUri: 'https://admin.example.com/admin/oidc/callback',
      roleClaimPath: 'groups',
      adminGroup: 'aetheros-admins',
      viewerGroup: 'aetheros-viewers',
      scopes: ['openid', 'profile', 'email'],
    };
    await harness.restartAdmin();

    vi.mocked(oidc.discovery).mockResolvedValue({
      serverMetadata: () => ({
        issuer: 'https://idp.example.com',
      }),
    } as never);
    vi.mocked(oidc.randomPKCECodeVerifier).mockReturnValue('pkce-verifier');
    vi.mocked(oidc.calculatePKCECodeChallenge).mockResolvedValue('pkce-challenge');
    vi.mocked(oidc.randomState)
      .mockReturnValueOnce('oidc-state')
      .mockReturnValueOnce('oidc-nonce');
    vi.mocked(oidc.buildAuthorizationUrl).mockImplementation((_config, parameters) => {
      const searchParams = new URLSearchParams(parameters as Record<string, string>);
      return new URL(`https://idp.example.com/authorize?${searchParams.toString()}`);
    });
    vi.mocked(oidc.authorizationCodeGrant).mockResolvedValue({
      claims: () => ({
        sub: 'oidc-user',
        email: 'operator@example.com',
        name: 'OIDC Operator',
        groups: ['aetheros-admins'],
      }),
      expiresIn: () => 900,
    } as never);
  });

  afterEach(async () => {
    await harness.cleanup();
    vi.clearAllMocks();
  });

  it('starts the OIDC authorization-code flow with PKCE and a signed login cookie', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/login?returnTo=/ui/delivery',
    });

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(
      'https://idp.example.com/authorize?redirect_uri=https%3A%2F%2Fadmin.example.com%2Fadmin%2Foidc%2Fcallback&scope=openid+profile+email&code_challenge=pkce-challenge&code_challenge_method=S256&state=oidc-state&nonce=oidc-nonce',
    );
    expect(vi.mocked(oidc.discovery)).toHaveBeenCalledWith(
      new URL('https://idp.example.com'),
      `operator-ui-${oidcSequence}`,
      expect.objectContaining({
        client_secret: 'oidc-client-secret',
        redirect_uris: ['https://admin.example.com/admin/oidc/callback'],
        response_types: ['code'],
      }),
      undefined,
      {},
    );
    expect(vi.mocked(oidc.calculatePKCECodeChallenge)).toHaveBeenCalledWith('pkce-verifier');

    const setCookieHeaders = getSetCookieHeaders(res.headers);
    const loginCookie = setCookieHeaders.find((value) => value.startsWith(`${ADMIN_OIDC_LOGIN_COOKIE_NAME}=`));
    expect(loginCookie).toBeDefined();
    expect(loginCookie).toContain('HttpOnly');
    expect(loginCookie).toContain('SameSite=Lax');
    expect(loginCookie).toContain('Secure');
  });

  it('completes the callback, issues a session cookie, and authenticates mutating admin routes', async () => {
    const loginRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/login?returnTo=/ui/plugins',
    });
    const loginCookie = getCookieHeader(getSetCookieHeaders(loginRes.headers), ADMIN_OIDC_LOGIN_COOKIE_NAME);

    const callbackRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/oidc/callback?code=mock-code&state=oidc-state',
      headers: {
        cookie: loginCookie,
      },
    });

    expect(callbackRes.statusCode).toBe(302);
    expect(callbackRes.headers.location).toBe('/ui/plugins');
    expect(vi.mocked(oidc.authorizationCodeGrant)).toHaveBeenCalledWith(
      expect.anything(),
      new URL('https://admin.example.com/admin/oidc/callback?code=mock-code&state=oidc-state'),
      expect.objectContaining({
        pkceCodeVerifier: 'pkce-verifier',
        expectedState: 'oidc-state',
        expectedNonce: 'oidc-nonce',
      }),
    );

    const callbackSetCookies = getSetCookieHeaders(callbackRes.headers);
    const sessionCookie = getCookieHeader(callbackSetCookies, ADMIN_OIDC_SESSION_COOKIE_NAME);
    expect(sessionCookie).toContain(`${ADMIN_OIDC_SESSION_COOKIE_NAME}=`);
    expect(callbackSetCookies.find((value) => value.startsWith(`${ADMIN_OIDC_LOGIN_COOKIE_NAME}=`))).toContain('Max-Age=0');

    harness.adminAuditLogger.info.mockClear();

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        proxy: {
          timeout: 5_000,
        },
      },
    });

    expect(mutationRes.statusCode).toBe(200);
    expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5_000 });
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'oidc-user',
        authMethod: 'oidc-session',
        authRole: 'admin',
      }),
      'Admin authentication succeeded',
    );
  });

  it('falls back to viewer when the configured role claim does not match an admin group', async () => {
    vi.mocked(oidc.authorizationCodeGrant).mockResolvedValueOnce({
      claims: () => ({
        sub: 'oidc-viewer-subject',
        email: 'viewer@example.com',
        name: 'OIDC Viewer',
        groups: ['other-group'],
      }),
      expiresIn: () => 900,
    } as never);

    const loginRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/login?returnTo=/ui/plugins',
    });
    const loginCookie = getCookieHeader(getSetCookieHeaders(loginRes.headers), ADMIN_OIDC_LOGIN_COOKIE_NAME);

    const callbackRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/oidc/callback?code=mock-code&state=oidc-state',
      headers: {
        cookie: loginCookie,
      },
    });
    const sessionCookie = getCookieHeader(getSetCookieHeaders(callbackRes.headers), ADMIN_OIDC_SESSION_COOKIE_NAME);

    harness.adminAuditLogger.info.mockClear();
    harness.adminLogger.info.mockClear();

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: {
        cookie: sessionCookie,
      },
      payload: {
        proxy: {
          timeout: 5_000,
        },
      },
    });

    expect(mutationRes.statusCode).toBe(403);
    expect(mutationRes.json()).toEqual({
      error: 'Admin API requires an admin-scoped credential for this operation',
    });
    expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'oidc-viewer-subject',
        authMethod: 'oidc-session',
        authRole: 'viewer',
      }),
      'Admin authentication succeeded',
    );
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'oidc-viewer-subject',
        authMethod: 'oidc-session',
        authRole: 'viewer',
        operationId: 'updateConfig',
        statusCode: 403,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('rejects the callback when the signed login cookie is missing', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/oidc/callback?code=mock-code&state=oidc-state',
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      error: 'OIDC login state is missing or invalid',
    });
  });
});
