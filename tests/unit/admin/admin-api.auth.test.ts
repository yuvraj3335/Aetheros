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

  async function restartWithApiKey(options?: { requireAuthForReads?: boolean; key?: string }): Promise<void> {
    harness.config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          value: options?.key ?? 'top-secret-admin-key',
        },
      ],
      ...(options?.requireAuthForReads ? { requireAuthForReads: true } : {}),
    };
    await harness.restartAdmin();
  }

  it('requires authentication for mutating routes when admin API keys are configured', async () => {
    await restartWithApiKey();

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
    await harness.restartAdmin();

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/config' });

    expect(res.statusCode).toBe(200);
    expect(res.json().admin.auth).toEqual({
      apiKeys: [
        {
          name: 'ops-primary',
          value: '[REDACTED]',
        },
      ],
      mtls: {
        certFile: tlsAssets.serverCertPath,
        keyFile: tlsAssets.serverKeyPath,
        caFile: tlsAssets.caCertPath,
      },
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

    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'ops-primary',
        authMethod: 'api-key',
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
