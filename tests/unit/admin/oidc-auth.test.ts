import type { OutgoingHttpHeaders } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('openid-client', () => ({
  discovery: vi.fn(),
  randomPKCECodeVerifier: vi.fn(),
  calculatePKCECodeChallenge: vi.fn(),
  randomState: vi.fn(),
  buildAuthorizationUrl: vi.fn(),
  authorizationCodeGrant: vi.fn(),
  refreshTokenGrant: vi.fn(),
}));

import * as oidc from 'openid-client';
import {
  ADMIN_OIDC_LOGIN_COOKIE_NAME,
  ADMIN_OIDC_SESSION_COOKIE_NAME,
} from '../../../src/admin/oidc-auth.js';
import {
  createAdminApiHarness,
  expectApiErrorResponse,
  type AdminApiHarness,
} from './admin-api.helpers.js';

function getSetCookieHeaders(headers: OutgoingHttpHeaders): string[] {
  const setCookie = headers['set-cookie'];
  if (!setCookie) {
    return [];
  }

  if (typeof setCookie === 'string') {
    return [setCookie];
  }

  return Array.isArray(setCookie)
    ? setCookie.filter((value): value is string => typeof value === 'string')
    : [];
}

function getCookieHeader(setCookieHeaders: string[], cookieName: string): string {
  const cookie = setCookieHeaders.find((value) => value.startsWith(`${cookieName}=`));
  if (!cookie) {
    throw new Error(`Expected ${cookieName} cookie to be present`);
  }

  return cookie.split(';', 1)[0]!;
}

async function completeOidcLogin(harness: AdminApiHarness, returnTo = '/ui/plugins'): Promise<{
  loginRes: Awaited<ReturnType<typeof harness.admin.fastify.inject>>;
  callbackRes: Awaited<ReturnType<typeof harness.admin.fastify.inject>>;
  sessionCookie: string;
}> {
  const loginRes = await harness.admin.fastify.inject({
    method: 'GET',
    url: `/admin/login?returnTo=${encodeURIComponent(returnTo)}`,
  });
  const loginCookie = getCookieHeader(getSetCookieHeaders(loginRes.headers), ADMIN_OIDC_LOGIN_COOKIE_NAME);
  const callbackRes = await harness.admin.fastify.inject({
    method: 'GET',
    url: '/admin/oidc/callback?code=mock-code&state=oidc-state',
    headers: {
      cookie: loginCookie,
    },
  });

  return {
    loginRes,
    callbackRes,
    sessionCookie: getCookieHeader(getSetCookieHeaders(callbackRes.headers), ADMIN_OIDC_SESSION_COOKIE_NAME),
  };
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
    vi.useRealTimers();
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
    const { callbackRes, sessionCookie } = await completeOidcLogin(harness);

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

    const { sessionCookie } = await completeOidcLogin(harness);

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
    expectApiErrorResponse(mutationRes.json(), {
      code: 'forbidden',
      message: 'Admin API requires an admin-scoped credential for this operation',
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

  it('caps the session cookie lifetime to admin.oidc.sessionMaxAgeSec', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-11T00:00:00.000Z'));
    harness.config.admin.oidc = {
      ...harness.config.admin.oidc!,
      sessionMaxAgeSec: 120,
    };
    await harness.restartAdmin();

    const { callbackRes } = await completeOidcLogin(harness);
    const sessionCookie = getSetCookieHeaders(callbackRes.headers)
      .find((value) => value.startsWith(`${ADMIN_OIDC_SESSION_COOKIE_NAME}=`));

    expect(sessionCookie).toContain('Max-Age=120');
  });

  it('refreshes an expiring OIDC session before serving the operator UI shell', async () => {
    vi.mocked(oidc.authorizationCodeGrant).mockResolvedValueOnce({
      claims: () => ({
        sub: 'oidc-user',
        email: 'operator@example.com',
        name: 'OIDC Operator',
        groups: ['aetheros-admins'],
      }),
      expiresIn: () => 30,
      refresh_token: 'refresh-token-1',
    } as never);
    vi.mocked(oidc.refreshTokenGrant).mockResolvedValueOnce({
      claims: () => ({
        sub: 'oidc-user',
        email: 'operator@example.com',
        name: 'OIDC Operator',
        groups: ['aetheros-admins'],
      }),
      expiresIn: () => 900,
      refresh_token: 'refresh-token-2',
    } as never);

    const { sessionCookie } = await completeOidcLogin(harness, '/ui/dashboard');

    const uiRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/ui/dashboard',
      headers: {
        cookie: sessionCookie,
      },
    });

    expect(uiRes.statusCode).toBe(200);
    expect(uiRes.headers['content-type']).toContain('text/html');
    expect(uiRes.body).toContain('id="root"');
    expect(vi.mocked(oidc.refreshTokenGrant)).toHaveBeenCalledTimes(1);
    expect(getSetCookieHeaders(uiRes.headers).some((value) => (
      value.startsWith(`${ADMIN_OIDC_SESSION_COOKIE_NAME}=`) && !value.includes('Max-Age=0')
    ))).toBe(true);
  });

  it('refreshes a recently expired OIDC session while the server-side session is still active', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-11T00:00:00.000Z'));
    vi.mocked(oidc.authorizationCodeGrant).mockResolvedValueOnce({
      claims: () => ({
        sub: 'oidc-user',
        email: 'operator@example.com',
        name: 'OIDC Operator',
        groups: ['aetheros-admins'],
      }),
      expiresIn: () => 30,
      refresh_token: 'refresh-token-1',
    } as never);
    vi.mocked(oidc.refreshTokenGrant).mockResolvedValueOnce({
      claims: () => ({
        sub: 'oidc-user',
        email: 'operator@example.com',
        name: 'OIDC Operator',
        groups: ['aetheros-admins'],
      }),
      expiresIn: () => 900,
      refresh_token: 'refresh-token-2',
    } as never);

    const { sessionCookie } = await completeOidcLogin(harness, '/ui/dashboard');

    vi.setSystemTime(new Date('2026-04-11T00:00:45.000Z'));
    const uiRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/ui/dashboard',
      headers: {
        cookie: sessionCookie,
      },
    });

    expect(uiRes.statusCode).toBe(200);
    expect(uiRes.headers['content-type']).toContain('text/html');
    expect(vi.mocked(oidc.refreshTokenGrant)).toHaveBeenCalledTimes(1);
    expect(getSetCookieHeaders(uiRes.headers).some((value) => (
      value.startsWith(`${ADMIN_OIDC_SESSION_COOKIE_NAME}=`) && !value.includes('Max-Age=0')
    ))).toBe(true);
  });

  it('deduplicates concurrent refresh requests for the same OIDC session', async () => {
    vi.mocked(oidc.authorizationCodeGrant).mockResolvedValueOnce({
      claims: () => ({
        sub: 'oidc-user',
        email: 'operator@example.com',
        name: 'OIDC Operator',
        groups: ['aetheros-admins'],
      }),
      expiresIn: () => 30,
      refresh_token: 'refresh-token-1',
    } as never);

    let markRefreshStarted: (() => void) | null = null;
    const refreshStarted = new Promise<void>((resolve) => {
      markRefreshStarted = resolve;
    });
    let resolveRefresh!: (value: never) => void;
    const refreshPromise = new Promise((resolve) => {
      resolveRefresh = resolve as (value: never) => void;
    });
    vi.mocked(oidc.refreshTokenGrant).mockImplementationOnce(async () => {
      markRefreshStarted?.();
      return refreshPromise as never;
    });

    const { sessionCookie } = await completeOidcLogin(harness);

    const firstRequest = harness.admin.fastify.inject({
      method: 'GET',
      url: '/ui/dashboard',
      headers: {
        cookie: sessionCookie,
      },
    });
    const secondRequest = harness.admin.fastify.inject({
      method: 'GET',
      url: '/ui/dashboard',
      headers: {
        cookie: sessionCookie,
      },
    });

    await refreshStarted;
    expect(vi.mocked(oidc.refreshTokenGrant)).toHaveBeenCalledTimes(1);

    resolveRefresh({
      claims: () => ({
        sub: 'oidc-user',
        email: 'operator@example.com',
        name: 'OIDC Operator',
        groups: ['aetheros-admins'],
      }),
      expiresIn: () => 900,
      refresh_token: 'refresh-token-2',
    } as never);

    const [firstResponse, secondResponse] = await Promise.all([firstRequest, secondRequest]);
    expect(firstResponse.statusCode).toBe(200);
    expect(secondResponse.statusCode).toBe(200);
  });

  it('invalidates OIDC session cookies across in-process admin server restarts', async () => {
    const { sessionCookie } = await completeOidcLogin(harness, '/ui/dashboard');

    await harness.restartAdmin();

    const uiRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/ui/dashboard',
      headers: {
        cookie: sessionCookie,
      },
    });

    expect(uiRes.statusCode).toBe(302);
    expect(uiRes.headers.location).toBe('/admin/login?returnTo=%2Fui%2Fdashboard');
    expect(getSetCookieHeaders(uiRes.headers).some((value) => (
      value.startsWith(`${ADMIN_OIDC_SESSION_COOKIE_NAME}=`) && value.includes('Max-Age=0')
    ))).toBe(true);
  });

  it('invalidates the stored session on logout and clears the session cookie', async () => {
    vi.mocked(oidc.authorizationCodeGrant).mockResolvedValueOnce({
      claims: () => ({
        sub: 'oidc-user',
        email: 'operator@example.com',
        name: 'OIDC Operator',
        groups: ['aetheros-admins'],
      }),
      expiresIn: () => 900,
      refresh_token: 'refresh-token-1',
    } as never);

    const { sessionCookie } = await completeOidcLogin(harness);

    const logoutRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/logout',
      headers: {
        cookie: sessionCookie,
      },
    });

    expect(logoutRes.statusCode).toBe(204);
    expect(getSetCookieHeaders(logoutRes.headers).some((value) => (
      value.startsWith(`${ADMIN_OIDC_SESSION_COOKIE_NAME}=`) && value.includes('Max-Age=0')
    ))).toBe(true);

    const afterLogoutRes = await harness.admin.fastify.inject({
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

    expect(afterLogoutRes.statusCode).toBe(401);
  });

  it('rejects the callback when the signed login cookie is missing', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/oidc/callback?code=mock-code&state=oidc-state',
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: 'OIDC login state is missing or invalid',
    });
  });
});
