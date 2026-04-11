import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createGeneratedTlsAssets,
  type GeneratedTlsAssets,
} from '../../fixtures/tls-assets.js';
import {
  createAdminApiHarness,
  type AdminApiHarness,
} from './admin-api.helpers.js';

describe('Admin API auth', () => {
  let harness: AdminApiHarness;
  let tlsAssets: GeneratedTlsAssets | null;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
    tlsAssets = null;
  });

  afterEach(async () => {
    await harness.cleanup();
    tlsAssets?.cleanup();
    tlsAssets = null;
  });

  function bearerHeaders(token: string): Record<string, string> {
    return {
      authorization: `Bearer ${token}`,
    };
  }

  async function restartWithApiKey(options?: {
    requireAuthForReads?: boolean;
    key?: string;
    role?: 'admin' | 'viewer';
    rateLimit?: AdminApiHarness['config']['admin']['rateLimit'];
  }): Promise<void> {
    harness.config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          role: options?.role ?? 'admin',
          value: options?.key ?? 'top-secret-admin-key',
        },
      ],
      ...(options?.requireAuthForReads ? { requireAuthForReads: true } : {}),
    };
    if (options?.rateLimit) {
      harness.config.admin.rateLimit = structuredClone(options.rateLimit);
    } else {
      delete harness.config.admin.rateLimit;
    }
    await harness.restartAdmin();
  }

  async function restartWithMtls(options?: {
    requireAuthForReads?: boolean;
  }): Promise<void> {
    tlsAssets = createGeneratedTlsAssets();
    harness.config.admin.auth = {
      ...(options?.requireAuthForReads ? { requireAuthForReads: true } : {}),
      mtls: {
        certFile: tlsAssets.serverCertPath,
        keyFile: tlsAssets.serverKeyPath,
        caFile: tlsAssets.caCertPath,
      },
    };
    delete harness.config.admin.rateLimit;
    await harness.restartAdmin();
  }

  function mockAuthorizedMtlsPeer(subject: { CN: string; OU?: string | string[] }): void {
    harness.admin.fastify.addHook('onRequest', async (request) => {
      Object.defineProperty(request.raw.socket, 'authorized', {
        configurable: true,
        value: true,
      });
      Object.defineProperty(request.raw.socket, 'getPeerCertificate', {
        configurable: true,
        value: () => ({
          subject,
        }),
      });
    });
  }

  it('requires authentication for mutating routes when admin API keys are configured', async () => {
    await restartWithApiKey();
    harness.adminAuditLogger.warn.mockClear();

    const readRes = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });
    expect(readRes.statusCode).toBe(200);

    const unauthenticated = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(unauthenticated.statusCode).toBe(401);
    expect(unauthenticated.json()).toEqual({
      error: 'Admin API authentication required via API key',
    });
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.failure',
        attemptedMethod: 'api-key',
        reason: 'missing-api-key',
      }),
      'Admin authentication failed',
    );

    const authenticated = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(authenticated.statusCode).toBe(200);
    expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
  });

  it('requires authentication for recipe apply when admin API keys are configured', async () => {
    await restartWithApiKey();

    const unauthenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      payload: {
        recipeId: 'local-dev',
      },
    });
    expect(unauthenticated.statusCode).toBe(401);

    const authenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        recipeId: 'local-dev',
        actor: 'operator-ui',
      },
    });

    expect(authenticated.statusCode).toBe(200);
    expect(authenticated.json()).toMatchObject({
      recipe: {
        id: 'local-dev',
        name: 'Local Dev',
      },
      revision: expect.objectContaining({
        actor: 'ops-primary',
      }),
    });
  });

  it('requires authentication for config import when admin API keys are configured', async () => {
    await restartWithApiKey();

    const payload = {
      format: 'otel',
      content: `
exporters:
  otlphttp/main:
    endpoint: https://otel.example.com
service:
  pipelines:
    logs:
      exporters: [otlphttp/main]
`,
    };

    const unauthenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/import',
      payload,
    });
    expect(unauthenticated.statusCode).toBe(401);
    expect(unauthenticated.json()).toEqual({
      error: 'Admin API authentication required via API key',
    });

    const authenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/import',
      headers: bearerHeaders('top-secret-admin-key'),
      payload,
    });

    expect(authenticated.statusCode).toBe(200);
    expect(authenticated.json()).toMatchObject({
      format: 'otel',
      config: {
        outputs: {
          otlp: [
            expect.objectContaining({
              url: 'https://otel.example.com/v1/logs',
            }),
          ],
        },
      },
    });
  });

  it('requires authentication for plugin preflight checks when admin API keys are configured', async () => {
    await restartWithApiKey();

    const unauthenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/preflight',
      payload: {
        includeConnectivity: true,
      },
    });
    expect(unauthenticated.statusCode).toBe(401);

    const authenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/preflight',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        includeConnectivity: true,
      },
    });

    expect(authenticated.statusCode).toBe(200);
    expect(harness.plugin.controlRuntime).toHaveBeenCalledWith('preflight', {
      includeConnectivity: true,
    });
  });

  it('supports X-API-Key authentication and key rotation', async () => {
    await restartWithApiKey({ key: 'initial-admin-key' });

    const initial = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      headers: {
        'x-api-key': 'initial-admin-key',
      },
      payload: {
        plugin: 'logging',
        match: { path: '/auth-initial' },
      },
    });
    expect(initial.statusCode).toBe(201);

    harness.config.admin.auth!.apiKeys = [
      {
        name: 'ops-primary',
        value: 'rotated-admin-key',
      },
    ];

    const stale = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      headers: {
        'x-api-key': 'initial-admin-key',
      },
      payload: {
        plugin: 'logging',
        match: { path: '/auth-stale' },
      },
    });
    expect(stale.statusCode).toBe(401);

    const rotated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      headers: {
        'x-api-key': 'rotated-admin-key',
      },
      payload: {
        plugin: 'logging',
        match: { path: '/auth-rotated' },
      },
    });
    expect(rotated.statusCode).toBe(201);
  });

  it('can require authentication for read routes', async () => {
    await restartWithApiKey({ requireAuthForReads: true });

    const unauthenticated = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });
    expect(unauthenticated.statusCode).toBe(401);

    const authenticated = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging',
      headers: bearerHeaders('top-secret-admin-key'),
    });
    expect(authenticated.statusCode).toBe(200);
  });

  it('allows viewer-scoped keys on reads but rejects mutating routes', async () => {
    await restartWithApiKey({
      requireAuthForReads: true,
      role: 'viewer',
    });
    harness.adminLogger.info.mockClear();
    harness.adminAuditLogger.info.mockClear();

    const readRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging',
      headers: bearerHeaders('top-secret-admin-key'),
    });
    expect(readRes.statusCode).toBe(200);

    const importRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/import',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        format: 'otel',
        content: `
exporters:
  otlphttp/main:
    endpoint: https://otel.example.com
service:
  pipelines:
    logs:
      exporters: [otlphttp/main]
`,
      },
    });
    expect(importRes.statusCode).toBe(200);

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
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
        actor: 'ops-primary',
        authRole: 'viewer',
        operationId: 'updateConfig',
      }),
      'Admin authentication succeeded',
    );
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'ops-primary',
        authRole: 'viewer',
        operationId: 'updateConfig',
        statusCode: 403,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('treats trusted mTLS certificates as viewer-scoped unless OU explicitly requests admin', async () => {
    await restartWithMtls({ requireAuthForReads: true });
    mockAuthorizedMtlsPeer({
      CN: 'viewer-client',
    });
    harness.adminLogger.info.mockClear();
    harness.adminAuditLogger.info.mockClear();

    const readRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging',
    });
    expect(readRes.statusCode).toBe(200);

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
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
        actor: 'viewer-client',
        authMethod: 'mtls',
        authRole: 'viewer',
        certificateCn: 'viewer-client',
      }),
      'Admin authentication succeeded',
    );
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'viewer-client',
        authMethod: 'mtls',
        authRole: 'viewer',
        operationId: 'updateConfig',
        statusCode: 403,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('allows admin mutations for trusted mTLS certificates with admin OU', async () => {
    await restartWithMtls();
    mockAuthorizedMtlsPeer({
      CN: 'admin-client',
      OU: 'admin',
    });
    harness.adminLogger.info.mockClear();
    harness.adminAuditLogger.info.mockClear();

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(mutationRes.statusCode).toBe(200);
    expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'admin-client',
        authMethod: 'mtls',
        authRole: 'admin',
        certificateCn: 'admin-client',
      }),
      'Admin authentication succeeded',
    );
  });

  it('returns 429 after repeated authentication failures from the same IP', async () => {
    await restartWithApiKey({
      rateLimit: {
        global: {
          enabled: false,
        },
        authFailures: {
          maxFailures: 2,
          windowMs: 60000,
        },
      },
    });
    harness.adminAuditLogger.warn.mockClear();

    const requestOptions = {
      method: 'PUT' as const,
      url: '/config',
      remoteAddress: '203.0.113.10',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    };

    const firstFailure = await harness.admin.fastify.inject(requestOptions);
    expect(firstFailure.statusCode).toBe(401);

    const secondFailure = await harness.admin.fastify.inject(requestOptions);
    expect(secondFailure.statusCode).toBe(401);

    const throttled = await harness.admin.fastify.inject(requestOptions);
    expect(throttled.statusCode).toBe(429);
    expect(throttled.json()).toEqual({
      error: 'Too many failed authentication attempts. Try again later.',
    });
    expect(throttled.headers['retry-after']).toBeDefined();
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.failure',
        attemptedMethod: 'api-key',
        reason: 'missing-api-key',
        sourceIp: '203.0.113.10',
      }),
      'Admin authentication failed',
    );
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.rate_limit',
        rateLimit: 'auth-failures',
        attemptedMethod: 'api-key',
        reason: 'missing-api-key',
        sourceIp: '203.0.113.10',
        statusCode: 429,
      }),
      'Admin authentication failure rate limit triggered',
    );

    const authenticated = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      remoteAddress: '203.0.113.20',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(authenticated.statusCode).toBe(200);
  });

  it('returns 429 when the global admin request rate limit is exceeded', async () => {
    await restartWithApiKey({
      rateLimit: {
        global: {
          maxRequests: 2,
          windowMs: 60000,
        },
        authFailures: {
          enabled: false,
        },
      },
    });
    harness.adminAuditLogger.warn.mockClear();

    const first = await harness.admin.fastify.inject({ method: 'GET', url: '/health' });
    expect(first.statusCode).toBe(200);

    const second = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins' });
    expect(second.statusCode).toBe(200);

    const throttled = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/alerts' });
    expect(throttled.statusCode).toBe(429);
    expect(throttled.json()).toEqual({
      error: 'Admin API rate limit exceeded. Try again later.',
    });
    expect(throttled.headers['retry-after']).toBeDefined();
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.rate_limit',
        rateLimit: 'global',
        statusCode: 429,
      }),
      'Admin request rate limit triggered',
    );
  });

  it('redacts admin auth secrets from /config', async () => {
    tlsAssets = createGeneratedTlsAssets();
    harness.config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          value: 'super-secret-admin-key',
        },
      ],
      mtls: {
        certFile: tlsAssets.serverCertPath,
        keyFile: tlsAssets.serverKeyPath,
        caFile: tlsAssets.caCertPath,
      },
    };
    harness.config.admin.oidc = {
      issuerUrl: 'https://idp.example.com',
      clientId: 'operator-ui',
      clientSecret: 'oidc-client-secret',
      redirectUri: 'https://admin.example.com/admin/oidc/callback',
      scopes: ['openid', 'profile', 'email'],
    };
    await harness.restartAdmin();

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/config',
      headers: bearerHeaders('super-secret-admin-key'),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().admin.auth).toEqual({
      apiKeys: [
        {
          name: 'ops-primary',
          role: 'admin',
          value: '[REDACTED]',
        },
      ],
      mtls: {
        certFile: tlsAssets.serverCertPath,
        keyFile: tlsAssets.serverKeyPath,
        caFile: tlsAssets.caCertPath,
      },
    });
    expect(res.json().admin.oidc).toEqual({
      issuerUrl: 'https://idp.example.com',
      clientId: 'operator-ui',
      clientSecret: '[REDACTED]',
      redirectUri: 'https://admin.example.com/admin/oidc/callback',
      scopes: ['openid', 'profile', 'email'],
    });
  });

  it('records the authenticated actor in config history revisions', async () => {
    await restartWithApiKey();

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/apply',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        config: { preset: 'dev', level: 'debug' },
        actor: 'operator-ui',
        changeSummary: 'Promote debug preset',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      revision: expect.objectContaining({
        source: 'operator-ui',
        actor: 'ops-primary',
        changeSummary: 'Promote debug preset',
      }),
    });
  });

  it('emits actor-aware audit logs for mutating operations', async () => {
    await restartWithApiKey();
    harness.adminLogger.info.mockClear();
    harness.adminAuditLogger.info.mockClear();

    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      remoteAddress: '203.0.113.42',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.adminLogger.child).toHaveBeenCalledWith({
      audit: true,
      auditScope: 'admin-auth',
    });
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'ops-primary',
        authMethod: 'api-key',
        authRole: 'admin',
        keyName: 'ops-primary',
        sourceIp: '203.0.113.42',
        operationId: 'updateConfig',
      }),
      'Admin authentication succeeded',
    );
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'ops-primary',
        authMethod: 'api-key',
        authRole: 'admin',
        operationId: 'updateConfig',
        statusCode: 200,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('protects recipe apply as a mutating admin operation', async () => {
    await restartWithApiKey();

    const unauthorized = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      payload: {
        recipeId: 'local-dev',
      },
    });

    expect(unauthorized.statusCode).toBe(401);

    const authorized = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        recipeId: 'local-dev',
        actor: 'operator-ui',
      },
    });

    expect(authorized.statusCode).toBe(200);
    expect(authorized.json()).toMatchObject({
      recipe: {
        id: 'local-dev',
        name: 'Local Dev',
      },
      revision: expect.objectContaining({
        actor: 'ops-primary',
        source: 'operator-ui',
      }),
    });
  });
});
