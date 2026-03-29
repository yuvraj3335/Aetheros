import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminServer } from '../../../src/admin/server.js';
import type { PlugCoreConfig } from '../../../src/config/schema.js';
import type { CapturedEvent } from '../../../src/plugins/logging/event-inspector.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';
import {
  createGeneratedTlsAssets,
  type GeneratedTlsAssets,
} from '../../fixtures/tls-assets.js';

function createMockPlugin(name: string, priority = 90): Plugin {
  return {
    metadata: {
      name,
      version: '1.0.0',
      description: `${name} plugin`,
      priority,
    },
    onInit: vi.fn().mockResolvedValue(undefined),
    onDestroy: vi.fn().mockResolvedValue(undefined),
    getRuntimeState: vi.fn(() => ({ mode: 'ok' })),
    controlRuntime: vi.fn(async (action, payload) => ({ ok: true, action, payload })),
  };
}

function createBaseConfig(): PlugCoreConfig {
  return {
    server: { port: 3000, host: '0.0.0.0', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [],
  };
}

function createCapturedEvent(
  overrides: Partial<CapturedEvent> & Pick<CapturedEvent, 'eventType' | 'method' | 'path'>,
): CapturedEvent {
  return {
    seq: overrides.seq ?? 1,
    capturedAt: overrides.capturedAt ?? '2026-03-29T00:00:00.000Z',
    channel: overrides.channel ?? 'http',
    eventType: overrides.eventType,
    level: overrides.level ?? 'info',
    method: overrides.method,
    path: overrides.path,
    statusCode: overrides.statusCode,
    durationMs: overrides.durationMs,
    event: overrides.event ?? {
      'http.response.status_code': overrides.statusCode ?? 200,
    },
  };
}

describe('Admin API', () => {
  let registry: PluginRegistry;
  let plugin: Plugin;
  let admin: AdminServer;
  let config: PlugCoreConfig;
  let updatedRules: Array<PlugCoreConfig['rules'][number]>;
  let proxyUpdateSpy: ReturnType<typeof vi.fn<(proxyConfig: Partial<PlugCoreConfig['proxy']>) => void>>;
  let adminLogger: {
    info: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
  };
  let tlsAssets: GeneratedTlsAssets | null;

  beforeEach(async () => {
    registry = new PluginRegistry();
    plugin = createMockPlugin('logging');
    registry.register(plugin);
    await registry.updateConfig('logging', { preset: 'service' });

    config = createBaseConfig();
    updatedRules = [];
    proxyUpdateSpy = vi.fn<(proxyConfig: Partial<PlugCoreConfig['proxy']>) => void>();
    adminLogger = {
      info: vi.fn(),
      warn: vi.fn(),
    };
    tlsAssets = null;

    admin = createAdminServer();
  });

  afterEach(async () => {
    await admin.stop().catch(() => undefined);
    tlsAssets?.cleanup();
    tlsAssets = null;
  });

  function createAdminServer(): AdminServer {
    return new AdminServer({
      registry,
      config,
      logger: adminLogger as never,
      ruleEngineUpdater: (rules) => {
        updatedRules = [...rules];
      },
      rulesGetter: () => updatedRules,
      proxyConfigUpdater: proxyUpdateSpy,
    });
  }

  it('returns health status', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'ok',
      plugins: 1,
    });
  });

  it('lists plugins', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/plugins' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      expect.objectContaining({
        name: 'logging',
        enabled: true,
      }),
    ]);
  });

  it('returns plugin details and runtime state', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      name: 'logging',
      config: { preset: 'service' },
      runtime: { mode: 'ok' },
    });
  });

  it('uses public plugin config views when a plugin exposes them', async () => {
    plugin.getPublicConfig = vi.fn(() => ({
      token: '[REDACTED]',
    }));

    const pluginRes = await admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });
    expect(pluginRes.statusCode).toBe(200);
    expect(pluginRes.json().config).toEqual({
      token: '[REDACTED]',
    });

    const configRes = await admin.fastify.inject({ method: 'GET', url: '/config' });
    expect(configRes.statusCode).toBe(200);
    expect(configRes.json().plugins.logging.config).toEqual({
      token: '[REDACTED]',
    });
  });

  it('executes runtime actions for the logging plugin', async () => {
    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/runtime/actions/pause',
      payload: { channel: 'default', transport: 'http', destinationId: 'dest-1' },
    });

    expect(res.statusCode).toBe(200);
    expect(plugin.controlRuntime).toHaveBeenCalledWith('pause', {
      channel: 'default',
      transport: 'http',
      destinationId: 'dest-1',
    });
  });

  it('runs preflight checks for the logging plugin', async () => {
    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/preflight',
      payload: {
        config: { preset: 'service' },
        includeConnectivity: true,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(plugin.controlRuntime).toHaveBeenCalledWith('preflight', {
      config: { preset: 'service' },
      includeConnectivity: true,
    });
  });

  it('updates plugin config', async () => {
    const res = await admin.fastify.inject({
      method: 'PUT',
      url: '/plugins/logging/config',
      payload: { preset: 'dev' },
    });

    expect(res.statusCode).toBe(200);
    expect(registry.getConfig('logging')).toEqual({ preset: 'dev' });
    expect(config.plugins.logging?.config).toEqual({ preset: 'dev' });
  });

  it('lists redacted config revision history and diff details', async () => {
    plugin.getPublicConfig = vi.fn((cfg) => ({
      preset: cfg.preset,
      level: cfg.level,
      authValue: cfg.outputs?.http?.[0]?.auth?.value ? '[REDACTED]' : undefined,
    }));

    await registry.updateConfig('logging', {
      preset: 'service',
      level: 'debug',
      outputs: {
        http: [
          {
            id: 'primary-http',
            url: 'https://logs.example.com/intake',
            auth: {
              type: 'header',
              header: 'x-api-key',
              value: 'secret-token',
            },
          },
        ],
      },
    }, {
      source: 'operator-ui',
      actor: 'operator-ui',
      changeSummary: 'Enable debug logging',
    });

    const historyRes = await admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history',
    });
    expect(historyRes.statusCode).toBe(200);
    const historyBody = historyRes.json();
    expect(historyBody.totalRevisions).toBe(2);
    expect(historyBody.currentRevisionId).toBe('logging-cfg-2');
    expect(historyBody.revisions[0]).toMatchObject({
      id: 'logging-cfg-2',
      source: 'operator-ui',
      actor: 'operator-ui',
      changeSummary: 'Enable debug logging',
      isCurrent: true,
    });

    const revisionRes = await admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history/logging-cfg-2',
    });
    expect(revisionRes.statusCode).toBe(200);
    expect(revisionRes.json().revision.config).toEqual({
      preset: 'service',
      level: 'debug',
      authValue: '[REDACTED]',
    });

    const diffRes = await admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history/diff?from=logging-cfg-1&to=logging-cfg-2',
    });
    expect(diffRes.statusCode).toBe(200);
    const diffBody = diffRes.json();
    expect(diffBody.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'level', kind: 'added', after: 'debug' }),
      expect.objectContaining({ path: 'authValue', kind: 'added', after: '[REDACTED]' }),
    ]));
    expect(JSON.stringify(diffBody)).not.toContain('secret-token');
  });

  it('applies and rolls back config revisions through history endpoints', async () => {
    const applyRes = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/apply',
      payload: {
        config: { preset: 'dev', level: 'debug' },
        actor: 'operator-ui',
        changeSummary: 'Promote debug preset',
      },
    });

    expect(applyRes.statusCode).toBe(200);
    expect(applyRes.json()).toMatchObject({
      ok: true,
      revision: expect.objectContaining({
        id: 'logging-cfg-2',
        source: 'operator-ui',
        actor: 'operator-ui',
        changeSummary: 'Promote debug preset',
      }),
      configHistory: expect.objectContaining({
        currentRevisionId: 'logging-cfg-2',
        totalRevisions: 2,
      }),
    });
    expect(registry.getConfig('logging')).toEqual({ preset: 'dev', level: 'debug' });
    expect(config.plugins.logging?.config).toEqual({ preset: 'dev', level: 'debug' });

    const rollbackRes = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/logging-cfg-1/rollback',
      payload: {
        actor: 'operator-ui',
        changeSummary: 'Restore service preset',
      },
    });

    expect(rollbackRes.statusCode).toBe(200);
    expect(rollbackRes.json()).toMatchObject({
      ok: true,
      rolledBackToRevisionId: 'logging-cfg-1',
      revision: expect.objectContaining({
        id: 'logging-cfg-3',
        source: 'rollback',
        actor: 'operator-ui',
        rollbackTargetId: 'logging-cfg-1',
        changeSummary: 'Restore service preset',
      }),
      configHistory: expect.objectContaining({
        currentRevisionId: 'logging-cfg-3',
        totalRevisions: 3,
      }),
    });
    expect(registry.getConfig('logging')).toEqual({ preset: 'service' });
    expect(config.plugins.logging?.config).toEqual({ preset: 'service' });
  });

  it('enables and disables plugins', async () => {
    let res = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/disable',
    });

    expect(res.statusCode).toBe(200);
    expect(registry.isEnabled('logging')).toBe(false);

    res = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/enable',
    });

    expect(res.statusCode).toBe(200);
    expect(registry.isEnabled('logging')).toBe(true);
  });

  it('returns merged config without legacy store fields', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/config' });
    const legacyField = ['red', 'is'].join('');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      server: config.server,
      proxy: config.proxy,
      admin: config.admin,
      plugins: {
        logging: {
          enabled: true,
          priority: 90,
          config: { preset: 'service' },
        },
      },
      rules: [],
    });
    expect((res.json() as Record<string, unknown>)[legacyField]).toBeUndefined();
  });

  it('updates proxy timeout through /config', async () => {
    const res = await admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
    expect(config.proxy.timeout).toBe(5000);
  });

  it('requires authentication for mutating routes when admin API keys are configured', async () => {
    await admin.stop().catch(() => undefined);
    config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          value: 'top-secret-admin-key',
        },
      ],
    };
    admin = createAdminServer();

    const readRes = await admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });
    expect(readRes.statusCode).toBe(200);

    const unauthenticated = await admin.fastify.inject({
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

    const authenticated = await admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: {
        authorization: 'Bearer top-secret-admin-key',
      },
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(authenticated.statusCode).toBe(200);
    expect(proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
  });

  it('supports X-API-Key authentication and key rotation', async () => {
    await admin.stop().catch(() => undefined);
    config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          value: 'initial-admin-key',
        },
      ],
    };
    admin = createAdminServer();

    const initial = await admin.fastify.inject({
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

    config.admin.auth.apiKeys = [
      {
        name: 'ops-primary',
        value: 'rotated-admin-key',
      },
    ];

    const stale = await admin.fastify.inject({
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

    const rotated = await admin.fastify.inject({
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
    await admin.stop().catch(() => undefined);
    config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          value: 'top-secret-admin-key',
        },
      ],
      requireAuthForReads: true,
    };
    admin = createAdminServer();

    const unauthenticated = await admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });
    expect(unauthenticated.statusCode).toBe(401);

    const authenticated = await admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging',
      headers: {
        authorization: 'Bearer top-secret-admin-key',
      },
    });
    expect(authenticated.statusCode).toBe(200);
  });

  it('redacts admin auth secrets from /config', async () => {
    await admin.stop().catch(() => undefined);
    tlsAssets = createGeneratedTlsAssets();
    config.admin.auth = {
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
    admin = createAdminServer();

    const res = await admin.fastify.inject({ method: 'GET', url: '/config' });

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
    await admin.stop().catch(() => undefined);
    config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          value: 'top-secret-admin-key',
        },
      ],
    };
    admin = createAdminServer();

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/apply',
      headers: {
        authorization: 'Bearer top-secret-admin-key',
      },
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
    await admin.stop().catch(() => undefined);
    config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          value: 'top-secret-admin-key',
        },
      ],
    };
    admin = createAdminServer();
    adminLogger.info.mockClear();

    const res = await admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: {
        authorization: 'Bearer top-secret-admin-key',
      },
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'ops-primary',
        authMethod: 'api-key',
        operationId: 'updateConfig',
        statusCode: 200,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('creates, updates, and deletes logging rules', async () => {
    let res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path: '/health' },
        config: { capture: { response: { enabled: false } } },
      },
    });

    expect(res.statusCode).toBe(201);
    const created = res.json();
    expect(updatedRules).toHaveLength(1);

    res = await admin.fastify.inject({
      method: 'PUT',
      url: `/rules/${created.id}`,
      payload: {
        match: { path: '/orders' },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(updatedRules[0].match.path).toBe('/orders');

    res = await admin.fastify.inject({
      method: 'DELETE',
      url: `/rules/${created.id}`,
    });

    expect(res.statusCode).toBe(200);
    expect(updatedRules).toEqual([]);
  });

  it('validates logging rules against config-backed logging defaults when the plugin is not registered', async () => {
    const emptyRegistry = new PluginRegistry();
    let nextRules: Array<PlugCoreConfig['rules'][number]> = [];
    const adminWithoutPlugin = new AdminServer({
      registry: emptyRegistry,
      config: {
        ...createBaseConfig(),
        plugins: {
          logging: {
            enabled: true,
            priority: 90,
            config: {
              templates: {
                enrichmentProfiles: {
                  shared: {
                    staticFields: {
                      'deployment.tier': 'service',
                    },
                  },
                },
              },
            },
          },
        },
      },
      ruleEngineUpdater: (rules) => {
        nextRules = [...rules];
      },
      rulesGetter: () => nextRules,
    });

    const res = await adminWithoutPlugin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path: '/health' },
        config: {
          enrichment: {
            profiles: ['shared'],
          },
        },
      },
    });

    expect(res.statusCode).toBe(201);
    expect(nextRules).toHaveLength(1);

    await adminWithoutPlugin.stop();
  });

  it('rejects rules for removed plugins', async () => {
    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'removed-plugin',
        match: { path: '/api' },
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('"logging"');
  });

  it('rejects proxy config updates when no runtime updater is configured', async () => {
    await admin.stop().catch(() => undefined);
    admin = new AdminServer({
      registry,
      config,
    });

    const res = await admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(res.statusCode).toBe(501);
    expect(res.json().error).toContain('not enabled');
  });

  it('rejects rule mutations when no runtime updater is configured', async () => {
    await admin.stop().catch(() => undefined);
    admin = new AdminServer({
      registry,
      config,
    });

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path: '/health' },
      },
    });

    expect(res.statusCode).toBe(501);
    expect(res.json().error).toContain('not enabled');
  });

  it('serves the React operator UI shell as HTML at /ui', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<!doctype html>');
    expect(res.body).toContain('id="root"');
    expect(res.body).toContain('PlugCore Operator UI');
    expect(res.body).toContain('/ui/assets/');
  });

  it('serves the legacy operator UI as HTML at /ui-legacy', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<!DOCTYPE html>');
    expect(res.body).toContain('PlugCore');
    expect(res.body).toContain('id="sidebar"');
    expect(res.body).toContain('id="content"');
    expect(res.body).toContain('Capabilities');
    expect(res.body).toContain('Dashboard');
  });

  it('serves built Vite asset files for the React operator UI', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui' });
    const assetPath = res.body.match(/"(\/ui\/assets\/[^"]+\.js)"/)?.[1];

    expect(assetPath).toBeTruthy();

    const assetRes = await admin.fastify.inject({ method: 'GET', url: assetPath! });

    expect(assetRes.statusCode).toBe(200);
    expect(assetRes.headers['content-type']).toMatch(/javascript|ecmascript/);
    expect(assetRes.body.length).toBeGreaterThan(0);
  });

  it('falls back to index.html for React operator UI client routes', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui/dashboard' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('id="root"');
    expect(res.body).toContain('PlugCore Operator UI');
  });

  it('returns a structured capability catalog at /capabilities', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const catalog = res.json();

    expect(catalog.product).toMatchObject({
      name: 'PlugCore',
      tagline: expect.any(String),
      description: expect.any(String),
    });

    expect(catalog.categories).toBeInstanceOf(Array);
    expect(catalog.categories.length).toBeGreaterThanOrEqual(8);

    const categoryIds = catalog.categories.map((c: { id: string }) => c.id);
    expect(categoryIds).toContain('logging');
    expect(categoryIds).toContain('remote-delivery');
    expect(categoryIds).toContain('partners');
    expect(categoryIds).toContain('routing');
    expect(categoryIds).toContain('security');
    expect(categoryIds).toContain('enrichment');
    expect(categoryIds).toContain('durability');

    for (const category of catalog.categories) {
      expect(category.name).toBeTruthy();
      expect(category.description).toBeTruthy();
      expect(category.capabilities).toBeInstanceOf(Array);
      expect(category.capabilities.length).toBeGreaterThan(0);
      for (const cap of category.capabilities) {
        expect(cap.id).toBeTruthy();
        expect(cap.name).toBeTruthy();
        expect(cap.summary).toBeTruthy();
        expect(cap.details).toBeInstanceOf(Array);
      }
    }
  });

  it('returns 304 for /capabilities when the ETag matches', async () => {
    const first = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(first.statusCode).toBe(200);
    expect(first.headers.etag).toBeTruthy();

    const second = await admin.fastify.inject({
      method: 'GET',
      url: '/capabilities',
      headers: {
        'if-none-match': String(first.headers.etag),
      },
    });

    expect(second.statusCode).toBe(304);
    expect(second.body).toBe('');
    expect(second.headers.etag).toBe(first.headers.etag);
  });

  it('includes partner profiles in capability catalog', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });
    const catalog = res.json();
    const partners = catalog.categories.find((c: { id: string }) => c.id === 'partners');

    expect(partners).toBeDefined();
    const partnerIds = partners.capabilities.map((c: { id: string }) => c.id);
    expect(partnerIds).toContain('datadog');
    expect(partnerIds).toContain('splunk-hec');
    expect(partnerIds).toContain('elastic');
    expect(partnerIds).toContain('loki');
    const datadog = partners.capabilities.find((c: { id: string }) => c.id === 'datadog');
    expect(datadog.details).toContain('Guided Setup and Outputs onboarding path');
  });

  it('includes runtime controls in capability catalog', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });
    const catalog = res.json();
    const durability = catalog.categories.find((c: { id: string }) => c.id === 'durability');

    expect(durability).toBeDefined();
    const runtimeControls = durability.capabilities.find((c: { id: string }) => c.id === 'runtime-controls');
    expect(runtimeControls).toBeDefined();
    expect(runtimeControls.details).toEqual(
      expect.arrayContaining([
        expect.stringContaining('pause'),
        expect.stringContaining('resume'),
        expect.stringContaining('flush'),
        expect.stringContaining('replay'),
        expect.stringContaining('purge'),
        expect.stringContaining('test'),
      ]),
    );

    const spilloverOps = durability.capabilities.find((c: { id: string }) => c.id === 'spillover-ops-center');
    expect(spilloverOps).toBeDefined();
    expect(spilloverOps.details).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Oldest/newest spill age'),
        expect.stringContaining('guarded purge'),
      ]),
    );
  });

  it('UI includes the setup wizard page', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('setup');
    expect(res.body).toContain('Setup');
    expect(res.body).toContain('wz-steps');
    expect(res.body).toContain('Setup Wizard');
  });

  it('UI includes configuration form elements', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('btn-edit-cfg');
    expect(res.body).toContain('btn-add-rule');
    expect(res.body).toContain('btn-add-dest');
    expect(res.body).toContain('formActive');
  });

  it('UI includes YAML export functionality', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('toYaml');
    expect(res.body).toContain('Download YAML');
    expect(res.body).toContain('text/yaml');
    expect(res.body).toContain('plugcore-config.yaml');
  });

  it('UI includes form validation helpers', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('vRequired');
    expect(res.body).toContain('vUrl');
    expect(res.body).toContain('has-error');
    expect(res.body).toContain('ferr');
  });

  it('UI includes secret-safe input guidance', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('secret-hint');
    expect(res.body).toContain('environment variable');
    expect(res.body).toContain('tokenEnv');
    expect(res.body).toContain('passwordEnv');
  });

  it('UI includes preview/apply workflow', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('showPreviewPanel');
    expect(res.body).toContain('preview-panel');
    expect(res.body).toContain('preview-tabs');
    expect(res.body).toContain('Validate & Apply');
  });

  it('UI includes config history workflow and audited apply controls', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Config History');
    expect(res.body).toContain('renderConfigHistoryDiffPanel');
    expect(res.body).toContain('cfg-history-diff');
    expect(res.body).toContain('cfg-history-view');
    expect(res.body).toContain('cfg-history-rollback');
    expect(res.body).toContain('cfg-preview-summary');
    expect(res.body).toContain('cfg-change-summary');
    expect(res.body).toContain('wz-change-summary');
    expect(res.body).toContain('/plugins/logging/config/history/apply');
    expect(res.body).toContain('/plugins/logging/config/history/');
  });

  it('returns 304 for config history when the revision ETag matches and refreshes after changes', async () => {
    const first = await admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history',
    });

    expect(first.statusCode).toBe(200);
    expect(first.headers.etag).toBeTruthy();

    const cached = await admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history',
      headers: {
        'if-none-match': String(first.headers.etag),
      },
    });

    expect(cached.statusCode).toBe(304);
    expect(cached.body).toBe('');
    expect(cached.headers.etag).toBe(first.headers.etag);

    const update = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/apply',
      payload: {
        config: { preset: 'dev', level: 'debug' },
        actor: 'operator-ui',
        changeSummary: 'Enable debug preset',
      },
    });

    expect(update.statusCode).toBe(200);

    const refreshed = await admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history',
      headers: {
        'if-none-match': String(first.headers.etag),
      },
    });

    expect(refreshed.statusCode).toBe(200);
    expect(refreshed.headers.etag).toBeTruthy();
    expect(refreshed.headers.etag).not.toBe(first.headers.etag);
    expect(refreshed.json().currentRevisionId).toBe('logging-cfg-2');
  });

  it('UI includes delivery preflight workflow across live, edit, preview, and wizard flows', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Delivery Readiness');
    expect(res.body).toContain('Live Config Preflight');
    expect(res.body).toContain('cfg-preflight');
    expect(res.body).toContain('btn-preview-preflight');
    expect(res.body).toContain('wz-preflight');
    expect(res.body).toContain('/plugins/logging/preflight');
    expect(res.body).toContain('renderPreflightSection');
  });

  it('UI includes the spillover operations workflow and guarded purge handling', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('spillover');
    expect(res.body).toContain('Spillover Ops');
    expect(res.body).toContain('Spillover Ops Center');
    expect(res.body).toContain('Open Spillover Ops');
    expect(res.body).toContain('confirmPurge');
    expect(res.body).toContain('Purge disk spillover');
  });

  it('UI wizard includes all configuration steps', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Basics');
    expect(res.body).toContain('Local Outputs');
    expect(res.body).toContain('Remote Destination');
    expect(res.body).toContain('Delivery');
    expect(res.body).toContain('Privacy');
    expect(res.body).toContain('Audit');
    expect(res.body).toContain('Review');
  });

  it('UI includes partner onboarding controls and corrected guided-config builders', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('wz-dest-type');
    expect(res.body).toContain("renderDestinationWorkflowChooser('wz'");
    expect(res.body).toContain('data-workflow-pick');
    expect(res.body).toContain('No Remote Destination');
    expect(res.body).toContain('Datadog');
    expect(res.body).toContain('Splunk HEC');
    expect(res.body).toContain('Elastic');
    expect(res.body).toContain('Grafana Loki');
    expect(res.body).toContain('OTLP Collector');
    expect(res.body).toContain('Buffered HTTP Sink');
    expect(res.body).toContain('wz-http-template');
    expect(res.body).toContain('wz-otlp-template');
    expect(res.body).toContain('wz-delivery-template');
    expect(res.body).toContain('wz-otlp-url');
    expect(res.body).toContain('wz-otlp-resource-attrs');
    expect(res.body).toContain("renderHttpPartnerOnboardingFields('wz')");
    expect(res.body).toContain('datadog-source');
    expect(res.body).toContain('splunk-sourcetype');
    expect(res.body).toContain('elastic-ds-dataset');
    expect(res.body).toContain('loki-label-fields');
    expect(res.body).toContain('wz-auth-header');
    expect(res.body).toContain('wz-auth-username-env');
    expect(res.body).toContain('ad-type');
    expect(res.body).toContain("renderDestinationWorkflowChooser('ad'");
    expect(res.body).toContain('ad-http-template');
    expect(res.body).toContain('ad-otlp-template');
    expect(res.body).toContain('ad-sink-template');
    expect(res.body).toContain('ad-otlp-url');
    expect(res.body).toContain('ad-sink-url');
    expect(res.body).toContain('ad-otlp-resource-attrs');
    expect(res.body).toContain('ad-sink-type');
    expect(res.body).toContain("renderHttpPartnerOnboardingFields('ad')");
    expect(res.body).toContain('ad-auth-header');
    expect(res.body).toContain('ad-auth-password-env');
    expect(res.body).toContain('cfg.redaction.masking');
    expect(res.body).toContain('captureWizardInputs');
  });

  it('UI includes reusable config management controls', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Reusable Config');
    expect(res.body).toContain('pgReuse');
    expect(res.body).toContain('reuse-open');
    expect(res.body).toContain('remote-http');
    expect(res.body).toContain('remote-sink');
    expect(res.body).toContain('delivery-template');
    expect(res.body).toContain('ru-preview');
    expect(res.body).toContain('ru-vendor-json');
    expect(res.body).toContain('ru-sink-type');
    expect(res.body).toContain('ru-tls-enabled');
    expect(res.body).toContain('Reusable Credential Posture');
    expect(res.body).toContain('secretPostureBody');
    expect(res.body).toContain('reusableSecretPosture');
  });

  it('UI includes destination credential posture helpers', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Credential Posture');
    expect(res.body).toContain('secretPostureCell');
    expect(res.body).toContain('collectDestinationSecretEntries');
    expect(res.body).toContain('secretReferenceHealth');
  });

  it('capabilities catalog describes OTLP workflows accurately', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    const remoteDelivery = body.categories.find((category: { id: string }) => category.id === 'remote-delivery');
    expect(remoteDelivery).toBeDefined();
    const otlpCapability = remoteDelivery.capabilities.find((capability: { id: string }) => capability.id === 'otlp-destinations');
    const sinkCapability = remoteDelivery.capabilities.find((capability: { id: string }) => capability.id === 'buffered-sinks');
    expect(otlpCapability).toBeDefined();
    expect(sinkCapability).toBeDefined();
    expect(otlpCapability.summary).toContain('OTLP/HTTP JSON');
    expect(otlpCapability.details).toContain('Guided setup, partner onboarding, and Outputs-page workflows in the operator UI');
    expect(otlpCapability.details).not.toContain('OTLP/HTTP JSON and Protobuf support');
    expect(sinkCapability.details).toContain('Guided buffered-http onboarding plus Outputs-page and Reusable Config workflows for sink templates and defaults');
  });

  it('capabilities catalog describes reusable config workflows accurately', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    const operations = body.categories.find((category: { id: string }) => category.id === 'operations');
    expect(operations).toBeDefined();
    const templatesCapability = operations.capabilities.find((capability: { id: string }) => capability.id === 'templates-defaults');
    expect(templatesCapability).toBeDefined();
    expect(templatesCapability.details).toContain('Shared remote defaults for HTTP, OTLP, and sink types');
    expect(templatesCapability.details).toContain('Guided Reusable Config page plus template-aware Setup and Outputs workflows for HTTP, OTLP, and sinks');
  });

  it('capabilities catalog includes config change control', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    const operations = body.categories.find((category: { id: string }) => category.id === 'operations');
    expect(operations).toBeDefined();
    const historyCapability = operations.capabilities.find((capability: { id: string }) => capability.id === 'config-history');
    expect(historyCapability).toBeDefined();
    expect(historyCapability.summary).toContain('Revisioned logging-config history');
    expect(historyCapability.details).toContain('Preview rollback against the current config before reapplying an older revision');
    expect(historyCapability.details).toContain('Configuration page shows revision history, human-readable diffs, rollback actions, and audit-friendly summaries');
  });

  it('capabilities catalog includes delivery preflight checks', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    const operations = body.categories.find((category: { id: string }) => category.id === 'operations');
    expect(operations).toBeDefined();
    const preflightCapability = operations.capabilities.find((capability: { id: string }) => capability.id === 'delivery-preflight');
    expect(preflightCapability).toBeDefined();
    expect(preflightCapability.summary).toContain('readiness checks before apply');
    expect(preflightCapability.details).toEqual(expect.arrayContaining([
      expect.stringContaining('spillover path writeability'),
      expect.stringContaining('setup wizard review step'),
    ]));
  });

  it('capabilities catalog includes secret reference health workflows', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    const operations = body.categories.find((category: { id: string }) => category.id === 'operations');
    expect(operations).toBeDefined();
    const secretCapability = operations.capabilities.find((capability: { id: string }) => capability.id === 'secret-reference-health');
    expect(secretCapability).toBeDefined();
    expect(secretCapability.summary).toContain('credential posture');
    expect(secretCapability.details).toEqual(expect.arrayContaining([
      expect.stringContaining('missing or empty environment-variable references'),
      expect.stringContaining('Outputs and Reusable Config pages show operator-facing warnings'),
    ]));
  });

  it('UI includes processing page with enrichment profile CRUD controls', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Enrichment Profiles');
    expect(res.body).toContain('Processor Templates');
    expect(res.body).toContain('ep-open');
    expect(res.body).toContain('ep-delete');
    expect(res.body).toContain('pt-open');
    expect(res.body).toContain('pt-delete');
    expect(res.body).toContain('Create Enrichment Profile');
    expect(res.body).toContain('Create Processor Template');
    expect(res.body).toContain('showEpForm');
    expect(res.body).toContain('showPtForm');
  });

  it('UI includes quick-add processor form with type-specific fields', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Quick-Add Processor');
    expect(res.body).toContain('renderQuickAddProc');
    expect(res.body).toContain('buildQuickAddEntry');
    expect(res.body).toContain('syncProcFormFields');
    expect(res.body).toContain('parseMappingLines');
    expect(res.body).toContain('header-enricher');
    expect(res.body).toContain('query-enricher');
    expect(res.body).toContain('request-enricher');
    expect(res.body).toContain('state-enricher');
    expect(res.body).toContain('field-map');
    expect(res.body).toContain('datadog-log-correlation');
  });

  it('UI includes enrichment profile form with assignment controls', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('renderEpForm');
    expect(res.body).toContain('renderPtForm');
    expect(res.body).toContain('ep-assign-default');
    expect(res.body).toContain('ep-assign-audit');
    expect(res.body).toContain('ep-preview');
    expect(res.body).toContain('ep-cancel');
    expect(res.body).toContain('pt-preview');
    expect(res.body).toContain('pt-cancel');
    expect(res.body).toContain('procProfileUsage');
    expect(res.body).toContain('procTemplateUsage');
  });

  it('UI includes privacy profile management and preview workflows', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Redaction Profiles');
    expect(res.body).toContain('Masking Profiles');
    expect(res.body).toContain('Create Redaction Profile');
    expect(res.body).toContain('Create Masking Profile');
    expect(res.body).toContain('showRpForm');
    expect(res.body).toContain('showMpForm');
    expect(res.body).toContain('renderRpForm');
    expect(res.body).toContain('renderMpForm');
    expect(res.body).toContain('Privacy Preview');
    expect(res.body).toContain('privacy-preview-run');
    expect(res.body).toContain('/events/privacy-preview');
    expect(res.body).toContain('privacyWorkingCfg');
  });

  it('capabilities catalog describes processing workflows accurately', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    const enrichment = body.categories.find((category: { id: string }) => category.id === 'enrichment');
    expect(enrichment).toBeDefined();
    const profilesCap = enrichment.capabilities.find((cap: { id: string }) => cap.id === 'enrichment-profiles');
    expect(profilesCap).toBeDefined();
    expect(profilesCap.details).toContain('Guided create, edit, and delete from the Processing page');
    expect(profilesCap.details).toContain('Channel assignment controls for default and audit policies');
    const templatesCap = enrichment.capabilities.find((cap: { id: string }) => cap.id === 'processor-templates');
    expect(templatesCap).toBeDefined();
    expect(templatesCap.details).toContain('Quick-add processors with type-specific forms for built-in types');
    expect(templatesCap.details).toContain('JSON fallback for advanced or custom processor configuration');
    const builtInCap = enrichment.capabilities.find((cap: { id: string }) => cap.id === 'built-in-processors');
    expect(builtInCap).toBeDefined();
    expect(builtInCap.details).toContain('Quick-add forms on the Processing page for each built-in type');
  });

  it('capabilities catalog includes privacy preview capability', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    const security = body.categories.find((category: { id: string }) => category.id === 'security');
    expect(security).toBeDefined();
    const privacyPreviewCap = security.capabilities.find((cap: { id: string }) => cap.id === 'privacy-preview');
    expect(privacyPreviewCap).toBeDefined();
    expect(privacyPreviewCap.summary).toContain('before/after privacy previews');
    expect(privacyPreviewCap.details).toContain('Never returns original sensitive values in admin/UI preview responses');
  });

  it('accepts valid logging config update at PUT /plugins/logging/config', async () => {
    const res = await admin.fastify.inject({
      method: 'PUT',
      url: '/plugins/logging/config',
      payload: { preset: 'dev', level: 'debug' },
    });

    expect(res.statusCode).toBe(200);
    expect(plugin.onDestroy).toHaveBeenCalled();
    expect(plugin.onInit).toHaveBeenLastCalledWith(
      expect.objectContaining({ preset: 'dev', level: 'debug' }),
    );
  });

  it('rejects invalid logging config update with validation error', async () => {
    vi.mocked(plugin.onInit!).mockRejectedValueOnce(new Error('invalid config'));
    const res = await admin.fastify.inject({
      method: 'PUT',
      url: '/plugins/logging/config',
      payload: { preset: 'nonexistent' },
    });

    expect(res.statusCode).toBe(400);
  });

  /* ── Metrics endpoints ── */

  it('returns Prometheus text format at GET /metrics', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/metrics' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
  });

  it('returns structured JSON metrics at GET /metrics/json', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/metrics/json' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('timestamp');
    expect(body).toHaveProperty('uptime');
    expect(body).toHaveProperty('metrics');
    expect(body).toHaveProperty('recentTransitions');
    expect(Array.isArray(body.metrics)).toBe(true);
  });

  it('returns health transitions at GET /metrics/transitions', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/metrics/transitions' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('transitions');
    expect(Array.isArray(body.transitions)).toBe(true);
  });

  it('scopes metrics transition tracking per admin instance', async () => {
    function createDeliveryHealth(health: 'healthy' | 'degraded') {
      return {
        overallHealth: health,
        pressure: 'nominal',
        channels: {
          default: {
            enabled: true,
            totalDestinations: 1,
            activeDestinations: 1,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: health === 'degraded' ? 1 : 0,
            saturatedDestinations: 0,
            totalQueueSize: 0,
            totalQueuedBytes: 0,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 0,
            sentEvents: 0,
            droppedEvents: 0,
            filteredEvents: 0,
            maxQueueUtilizationPct: 0,
            transports: {
              http: {
                configured: true,
                destinations: [
                  {
                    id: 'primary-http',
                    health,
                    pressure: 'nominal',
                    acceptedEvents: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                    queueSize: 0,
                    queuedBytes: 0,
                    queueUtilizationPct: 0,
                    consecutiveFailures: 0,
                    spilloverEnabled: false,
                    spooledItems: 0,
                    spooledBytes: 0,
                    spilloverUtilizationPct: 0,
                  },
                ],
              },
              otlp: { configured: false, destinations: [] },
              sinks: { configured: false, destinations: [] },
            },
          },
          audit: {
            enabled: false,
            totalDestinations: 0,
            activeDestinations: 0,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: 0,
            saturatedDestinations: 0,
            totalQueueSize: 0,
            totalQueuedBytes: 0,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 0,
            sentEvents: 0,
            droppedEvents: 0,
            filteredEvents: 0,
            maxQueueUtilizationPct: 0,
            transports: {
              http: { configured: false, destinations: [] },
              otlp: { configured: false, destinations: [] },
              sinks: { configured: false, destinations: [] },
            },
          },
        },
      };
    }

    const runtimeStates = [
      { deliveryHealth: createDeliveryHealth('healthy') },
      { deliveryHealth: createDeliveryHealth('degraded') },
    ];
    vi.mocked(plugin.getRuntimeState!).mockImplementation(() => (
      runtimeStates.shift() ?? { deliveryHealth: createDeliveryHealth('degraded') }
    ));

    await admin.fastify.inject({ method: 'GET', url: '/metrics/json' });
    await admin.fastify.inject({ method: 'GET', url: '/metrics/json' });

    const firstTransitions = await admin.fastify.inject({ method: 'GET', url: '/metrics/transitions' });
    expect(firstTransitions.statusCode).toBe(200);
    expect(firstTransitions.json().transitions).toHaveLength(1);

    const secondRegistry = new PluginRegistry();
    const secondPlugin = createMockPlugin('logging');
    secondRegistry.register(secondPlugin);
    await secondRegistry.updateConfig('logging', { preset: 'service' });

    const secondAdmin = new AdminServer({
      registry: secondRegistry,
      config: createBaseConfig(),
    });

    try {
      vi.mocked(secondPlugin.getRuntimeState!).mockReturnValue({
        deliveryHealth: createDeliveryHealth('healthy'),
      });

      const secondTransitions = await secondAdmin.fastify.inject({ method: 'GET', url: '/metrics/transitions' });
      expect(secondTransitions.statusCode).toBe(200);
      expect(secondTransitions.json().transitions).toEqual([]);
    } finally {
      await secondAdmin.stop().catch(() => undefined);
    }
  });

  it('returns alert recommendations at GET /metrics/alerts', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/metrics/alerts' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('recommendations');
    expect(Array.isArray(body.recommendations)).toBe(true);
    expect(body.recommendations.length).toBeGreaterThan(0);
    expect(body.recommendations[0]).toHaveProperty('name');
    expect(body.recommendations[0]).toHaveProperty('severity');
    expect(body.recommendations[0]).toHaveProperty('metric');
    expect(body.recommendations[0]).toHaveProperty('promqlExample');
    expect(body).toHaveProperty('policy.channels.default.queueDepthPct.warning');
    expect(body).toHaveProperty('policy.channels.audit.queueDepthPct.critical');
    expect(body).toHaveProperty('summary.status');
    expect(body).toHaveProperty('summary.guidance');
    expect(Array.isArray(body.alerts)).toBe(true);
  });

  it('returns Prometheus metrics with delivery data when plugin has runtime state', async () => {
    vi.mocked(plugin.getRuntimeState!).mockReturnValue({
      deliveryHealth: {
        overallHealth: 'healthy',
        pressure: 'nominal',
        channels: {
          default: {
            enabled: true,
            overallHealth: 'healthy',
            pressure: 'nominal',
            pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'spill-then-drop' },
            totalDestinations: 1,
            activeDestinations: 1,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: 0,
            saturatedDestinations: 0,
            queuedDestinations: 0,
            totalQueueSize: 5,
            totalQueuedBytes: 1024,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 50,
            sentEvents: 45,
            droppedEvents: 2,
            filteredEvents: 3,
            maxQueueUtilizationPct: 5.0,
            transports: {
              http: {
                configured: true,
                overallHealth: 'healthy',
                pressure: 'nominal',
                pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'spill-then-drop' },
                destinationCount: 1,
                activeDestinations: 1,
                pausedDestinations: 0,
                retryingDestinations: 0,
                degradedDestinations: 0,
                saturatedDestinations: 0,
                queuedDestinations: 0,
                totalQueueSize: 5,
                totalQueuedBytes: 1024,
                totalSpooledItems: 0,
                totalSpooledBytes: 0,
                acceptedEvents: 50,
                sentEvents: 45,
                droppedEvents: 2,
                filteredEvents: 3,
                maxQueueUtilizationPct: 5.0,
                destinations: [{
                  id: 'dd-logs',
                  transport: 'http',
                  health: 'healthy',
                  pressure: 'nominal',
                  queueSize: 5,
                  queuedBytes: 1024,
                  queueUtilizationPct: 5.0,
                  spilloverEnabled: false,
                  spooledItems: 0,
                  spooledBytes: 0,
                  spilloverUtilizationPct: 0,
                  acceptedEvents: 50,
                  sentEvents: 45,
                  droppedEvents: 2,
                  filteredEvents: 3,
                  consecutiveFailures: 0,
                }],
              },
              otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
            },
          },
          audit: {
            enabled: false,
            overallHealth: 'disabled',
            pressure: 'idle',
            pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' },
            totalDestinations: 0,
            activeDestinations: 0,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: 0,
            saturatedDestinations: 0,
            queuedDestinations: 0,
            totalQueueSize: 0,
            totalQueuedBytes: 0,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 0,
            sentEvents: 0,
            droppedEvents: 0,
            filteredEvents: 0,
            maxQueueUtilizationPct: 0,
            transports: {
              http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
            },
          },
        },
      },
    });

    const res = await admin.fastify.inject({ method: 'GET', url: '/metrics' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('plugcore_uptime_seconds');
    expect(res.body).toContain('plugcore_delivery_sent_events_total{channel="default",transport="http",destination="dd-logs"} 45');
    expect(res.body).toContain('plugcore_delivery_dropped_events_total{channel="default",transport="http",destination="dd-logs"} 2');
    expect(res.body).toContain('plugcore_delivery_health{channel="default",transport="http",destination="dd-logs",state="healthy"} 1');

    const jsonRes = await admin.fastify.inject({ method: 'GET', url: '/metrics/json' });
    expect(jsonRes.statusCode).toBe(200);
    const json = jsonRes.json();
    expect(json.overallHealth).toBe('healthy');
    expect(json.metrics.find((m: { name: string; labels: Record<string, string> }) => m.name === 'plugcore_delivery_sent_events_total' && m.labels.destination === 'dd-logs').value).toBe(45);
  });

  it('includes sampling metrics in Prometheus output when runtime exposes sampling counters', async () => {
    vi.mocked(plugin.getRuntimeState!).mockReturnValue({
      deliveryHealth: {
        overallHealth: 'healthy',
        pressure: 'nominal',
        channels: {
          default: { enabled: true, overallHealth: 'healthy', pressure: 'nominal', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, totalDestinations: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, transports: { http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] }, otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] }, sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] } } },
          audit: { enabled: false, overallHealth: 'disabled', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, totalDestinations: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, transports: { http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] }, otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] }, sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] } } },
        },
      },
      channels: {
        default: {
          sampling: {
            policy: { successRate: 0.5, errorRate: 1.0, slowRequests: { thresholdMs: 5000, rate: 0.8, level: 'warn' } },
            counters: { totalRequests: 100, sampledResponses: 60, droppedBySuccessRate: 35, droppedByErrorRate: 0, droppedBySlowRate: 5 },
          },
        },
        audit: {
          sampling: {
            policy: { successRate: 1.0, errorRate: 1.0, slowRequests: { thresholdMs: 5000, rate: 1.0, level: 'warn' } },
            counters: { totalRequests: 20, sampledResponses: 20, droppedBySuccessRate: 0, droppedByErrorRate: 0, droppedBySlowRate: 0 },
          },
        },
      },
    });

    const res = await admin.fastify.inject({ method: 'GET', url: '/metrics' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('plugcore_sampling_success_rate{channel="default"} 0.5');
    expect(res.body).toContain('plugcore_sampling_error_rate{channel="default"} 1');
    expect(res.body).toContain('plugcore_sampling_total_requests{channel="default"} 100');
    expect(res.body).toContain('plugcore_sampling_sampled_responses{channel="default"} 60');
    expect(res.body).toContain('plugcore_sampling_dropped_by_success_rate{channel="default"} 35');
    expect(res.body).toContain('plugcore_sampling_dropped_by_slow_rate{channel="default"} 5');

    const jsonRes = await admin.fastify.inject({ method: 'GET', url: '/metrics/json' });
    expect(jsonRes.statusCode).toBe(200);
    const json = jsonRes.json();
    const samplingMetrics = json.metrics.filter((m: { name: string }) => m.name.startsWith('plugcore_sampling_'));
    expect(samplingMetrics.length).toBeGreaterThan(0);
    expect(samplingMetrics.find((m: { name: string; labels: Record<string, string> }) => m.name === 'plugcore_sampling_total_requests' && m.labels.channel === 'default').value).toBe(100);
  });

  it('UI includes the metrics page and sampling controls', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('metrics');
    expect(res.body).toContain('Metrics');
    expect(res.body).toContain('pgMetrics');
    expect(res.body).toContain('/metrics/json');
    expect(res.body).toContain('Prometheus');
    expect(res.body).toContain('Alert Rule Recommendations');
    expect(res.body).toContain('Threshold Posture');
    expect(res.body).toContain('Threshold Policies');
    expect(res.body).toContain('metrics-threshold-preview');
    expect(res.body).toContain('metrics-threshold-default');
    // Sampling in wizard
    expect(res.body).toContain('wz-samp-success');
    expect(res.body).toContain('wz-samp-error');
    expect(res.body).toContain('wz-samp-slow-rate');
    // Sampling in dashboard/metrics
    expect(res.body).toContain('plugcore_sampling_');
    expect(res.body).toContain('Response Sampling');
  });

  it('capabilities catalog includes sampling capability', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const loggingCat = body.categories.find((c: { id: string }) => c.id === 'logging');
    expect(loggingCat).toBeDefined();
    const samplingCap = loggingCat.capabilities.find((c: { id: string }) => c.id === 'sampling');
    expect(samplingCap).toBeDefined();
    expect(samplingCap.name).toBe('Deterministic Sampling');
  });

  it('capabilities catalog includes event inspector capability', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const cats = body.categories.flatMap((c: { capabilities: { id: string }[] }) => c.capabilities);
    const inspectorCap = cats.find((c: { id: string }) => c.id === 'event-inspector');
    expect(inspectorCap).toBeDefined();
    expect(inspectorCap.name).toBe('Live Event Inspector');
  });

  it('UI includes guided rule delivery targeting controls and preview workflow', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Guided Delivery Intent');
    expect(res.body).toContain('rule-target-add');
    expect(res.body).toContain('Preview Matches & Outputs');
    expect(res.body).toContain('renderRuleTargetEditor');
    expect(res.body).toContain('renderRuleTestPanel');
    expect(res.body).toContain('Resolved Delivery');
  });

  it('capabilities catalog describes guided rule delivery workflows accurately', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    const operations = body.categories.find((category: { id: string }) => category.id === 'operations');
    expect(operations).toBeDefined();
    const rulesCapability = operations.capabilities.find((capability: { id: string }) => capability.id === 'rule-overrides');
    expect(rulesCapability).toBeDefined();
    expect(rulesCapability.details).toContain('Guide matching traffic to specific HTTP, OTLP, or sink destinations plus reusable output templates');
    expect(rulesCapability.details).toContain('Preview matched events and resolved output routing before saving the rule');
  });

  /* ── Event Inspector Routes ── */

  it('GET /events/recent returns events from inspector-query action', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      events: [
        { seq: 2, capturedAt: '2026-03-29T10:00:01Z', channel: 'http', eventType: 'http.response', level: 'info', method: 'GET', path: '/api/test', statusCode: 200, durationMs: 5.2, event: { message: 'response sent' } },
        { seq: 1, capturedAt: '2026-03-29T10:00:00Z', channel: 'http', eventType: 'http.request', level: 'info', method: 'GET', path: '/api/test', event: { message: 'incoming request' } },
      ],
      stats: { enabled: true, bufferSize: 200, currentCount: 2, totalCaptured: 2, oldestSeq: 1, newestSeq: 2 },
    });

    const res = await admin.fastify.inject({ method: 'GET', url: '/events/recent' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.events).toHaveLength(2);
    expect(body.stats.currentCount).toBe(2);
    expect((plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-query', expect.objectContaining({}));
  });

  it('GET /events/recent passes filter query params', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      events: [],
      stats: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null },
    });

    const res = await admin.fastify.inject({
      method: 'GET',
      url: '/events/recent?channel=audit&eventType=http.error&level=error&method=POST&path=/api&search=timeout&statusMin=500&statusMax=599&since=5&limit=10',
    });
    expect(res.statusCode).toBe(200);
    expect((plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-query', {
      channel: 'audit',
      eventType: 'http.error',
      level: 'error',
      method: 'POST',
      path: '/api',
      search: 'timeout',
      statusMin: 500,
      statusMax: 599,
      since: 5,
      limit: 10,
    });
  });

  it('GET /events/recent rejects invalid numeric query params', async () => {
    const res = await admin.fastify.inject({
      method: 'GET',
      url: '/events/recent?limit=not-a-number',
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'Query parameter "limit" must be an integer' });
    expect(plugin.controlRuntime).not.toHaveBeenCalled();
  });

  it('GET /events/recent returns structured errors when inspector queries fail', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockRejectedValueOnce('inspector offline');

    const res = await admin.fastify.inject({ method: 'GET', url: '/events/recent' });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'Failed to fetch recent events: inspector offline' });
  });

  it('GET /events/aggregate returns inspector aggregation data', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      summary: {
        totalMatches: 2,
        channels: [{ key: 'http', count: 2 }],
        eventTypes: [{ key: 'http.response', count: 2 }],
        levels: [{ key: 'info', count: 2 }],
        methods: [{ key: 'GET', count: 2 }],
        statusClasses: [{ key: '2xx', count: 2 }],
        outcomes: [{ key: 'success', count: 2 }],
        topPaths: [{ path: '/api/test', count: 2, errorCount: 0, avgMs: 12.5, p95Ms: 20, maxMs: 20 }],
        duration: { avgMs: 12.5, p95Ms: 20, maxMs: 20 },
      },
      stats: { enabled: true, bufferSize: 200, currentCount: 2, totalCaptured: 2, oldestSeq: 1, newestSeq: 2 },
    });

    const res = await admin.fastify.inject({ method: 'GET', url: '/events/aggregate' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.summary.totalMatches).toBe(2);
    expect((plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-aggregate', expect.objectContaining({}));
  });

  it('GET /events/aggregate passes search and aggregation query params', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      summary: {
        totalMatches: 0,
        channels: [],
        eventTypes: [],
        levels: [],
        methods: [],
        statusClasses: [],
        outcomes: [],
        topPaths: [],
        duration: { avgMs: null, p95Ms: null, maxMs: null },
      },
      stats: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null },
    });

    const res = await admin.fastify.inject({
      method: 'GET',
      url: '/events/aggregate?channel=http&eventType=http.response&level=info&method=GET&path=/api&search=tenant%3Aacme&statusMin=200&statusMax=299&since=12&topPaths=8',
    });
    expect(res.statusCode).toBe(200);
    expect((plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-aggregate', {
      channel: 'http',
      eventType: 'http.response',
      level: 'info',
      method: 'GET',
      path: '/api',
      search: 'tenant:acme',
      statusMin: 200,
      statusMax: 299,
      since: 12,
      topPaths: 8,
    });
  });

  it('GET /events/aggregate rejects invalid numeric query params', async () => {
    const res = await admin.fastify.inject({
      method: 'GET',
      url: '/events/aggregate?topPaths=oops',
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'Query parameter "topPaths" must be an integer' });
    expect(plugin.controlRuntime).not.toHaveBeenCalled();
  });

  it('DELETE /events clears the inspector buffer', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      stats: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 5, oldestSeq: null, newestSeq: null },
    });

    const res = await admin.fastify.inject({ method: 'DELETE', url: '/events' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.stats.currentCount).toBe(0);
    expect((plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-clear');
  });

  it('DELETE /events returns structured errors when inspector clear fails', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('clear failed'));

    const res = await admin.fastify.inject({ method: 'DELETE', url: '/events' });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'Failed to clear recent events: clear failed' });
  });

  it('POST /events/simulate forwards simulator requests to the logging plugin', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      source: { type: 'sample', eventType: 'http.response', channel: 'http', method: 'POST', path: '/orders' },
      canonicalEvent: { eventType: 'http.response' },
      shapedEvent: { eventType: 'http.response' },
      routing: [],
      targetPreview: null,
    });

    const payload = {
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.response',
          channel: 'http',
          request: { method: 'POST', path: '/orders' },
          response: { statusCode: 200 },
        },
      },
      target: {
        kind: 'output',
        transport: 'http',
        id: 'primary-http',
      },
    };

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/events/simulate',
      payload,
    });

    expect(res.statusCode).toBe(200);
    expect((plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-simulate', payload);
    expect(res.json().ok).toBe(true);
  });

  it('POST /events/privacy-preview forwards privacy preview requests to the logging plugin', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      before: {},
      after: {},
      changes: [],
      privacy: {
        redaction: { profile: 'strict', headers: [], queryParams: [], bodyFields: [] },
        masking: { enabled: false, builtinPatterns: [], customPatterns: [], maskFields: [], replacement: '[MASKED]' },
      },
    });

    const payload = {
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.request',
          channel: 'http',
          request: { method: 'POST', path: '/checkout' },
        },
      },
    };

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/events/privacy-preview',
      payload,
    });

    expect(res.statusCode).toBe(200);
    expect((plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('privacy-preview', payload);
    expect(res.json().ok).toBe(true);
  });

  it('GET /events/recent returns 404 when logging plugin is not registered', async () => {
    await registry.unregister('logging');
    const res = await admin.fastify.inject({ method: 'GET', url: '/events/recent' });
    expect(res.statusCode).toBe(404);
  });

  it('GET /events/aggregate returns 404 when logging plugin is not registered', async () => {
    await registry.unregister('logging');
    const res = await admin.fastify.inject({ method: 'GET', url: '/events/aggregate' });
    expect(res.statusCode).toBe(404);
  });

  it('DELETE /events returns 404 when logging plugin is not registered', async () => {
    await registry.unregister('logging');
    const res = await admin.fastify.inject({ method: 'DELETE', url: '/events' });
    expect(res.statusCode).toBe(404);
  });

  it('POST /events/simulate returns 404 when logging plugin is not registered', async () => {
    await registry.unregister('logging');
    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/events/simulate',
      payload: { source: { type: 'sample', sample: { eventType: 'http.response' } } },
    });
    expect(res.statusCode).toBe(404);
  });

  it('POST /events/privacy-preview returns 404 when logging plugin is not registered', async () => {
    await registry.unregister('logging');
    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/events/privacy-preview',
      payload: { source: { type: 'sample', sample: { eventType: 'http.request' } } },
    });
    expect(res.statusCode).toBe(404);
  });

  it('GET /rules returns rules with match stats', async () => {
    await admin.stop().catch(() => undefined);

    let localRules: PlugCoreConfig['rules'] = [];
    admin = new AdminServer({
      registry,
      config,
      ruleEngineUpdater: (rules) => { localRules = [...rules]; },
      rulesGetter: () => localRules,
      ruleStatsGetter: () => [
        { id: 'r1', plugin: 'logging', enabled: true, totalMatches: 42, lastMatchAt: 1711700000000 },
      ],
      proxyConfigUpdater: proxyUpdateSpy,
    });

    localRules = [{ id: 'r1', plugin: 'logging', match: { path: '/api' }, config: { level: 'debug' } }];

    const res = await admin.fastify.inject({ method: 'GET', url: '/rules' });
    expect(res.statusCode).toBe(200);
    const rules = res.json();
    expect(rules).toHaveLength(1);
    expect(rules[0].stats).toEqual({ totalMatches: 42, lastMatchAt: 1711700000000 });
  });

  it('GET /rules returns resolved delivery summaries for guided rule targets', async () => {
    const deliveryConfig = {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          { id: 'default-http', url: 'https://logs.example.com/default' },
        ],
      },
      templates: {
        outputs: {
          http: {
            'route-template': {
              url: 'https://logs.example.com/template',
            },
          },
        },
      },
    };
    await registry.updateConfig('logging', deliveryConfig);
    config.plugins.logging.config = deliveryConfig;
    updatedRules = [
      {
        id: 'route-output-rule',
        plugin: 'logging',
        match: { path: '/api/**' },
        delivery: {
          outputs: [
            { transport: 'http', destinationId: 'default-http' },
            { transport: 'http', template: 'route-template' },
          ],
        },
      },
    ];

    const res = await admin.fastify.inject({ method: 'GET', url: '/rules' });
    expect(res.statusCode).toBe(200);
    const rules = res.json();
    expect(rules[0].deliverySummary).toEqual({
      hasOverrides: true,
      outputs: expect.arrayContaining([
        expect.objectContaining({
          source: 'destination',
          destinationId: 'default-http',
          transport: 'http',
        }),
        expect.objectContaining({
          source: 'template',
          template: 'route-template',
          transport: 'http',
        }),
      ]),
    });
  });

  it('GET /rules returns zero stats when no stats getter is configured', async () => {
    const createRes = await admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: { plugin: 'logging', match: { path: '/test' } },
    });
    expect(createRes.statusCode).toBe(201);

    const listRes = await admin.fastify.inject({ method: 'GET', url: '/rules' });
    const rules = listRes.json();
    expect(rules[0].stats).toEqual({ totalMatches: 0, lastMatchAt: null });
  });

  it('POST /rules/test returns matching events from inspector', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      events: [
        createCapturedEvent({ seq: 1, path: '/api/users', method: 'GET', eventType: 'http.response', statusCode: 200 }),
        createCapturedEvent({ seq: 2, path: '/health', method: 'GET', eventType: 'http.response', statusCode: 200 }),
        createCapturedEvent({ seq: 3, path: '/api/orders', method: 'POST', eventType: 'http.response', statusCode: 201 }),
      ],
    });

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: { match: { path: '/api/**' } },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.totalTested).toBe(3);
    expect(body.matchedEvents).toHaveLength(2);
    expect(body.matchedEvents[0].path).toBe('/api/users');
    expect(body.matchedEvents[1].path).toBe('/api/orders');
  });

  it('POST /rules/test returns resolved delivery previews and output match counts', async () => {
    const deliveryConfig = {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          { id: 'default-http', url: 'https://logs.example.com/default' },
        ],
      },
      templates: {
        outputs: {
          http: {
            'route-template': {
              url: 'https://logs.example.com/template',
            },
          },
        },
      },
    };
    await registry.updateConfig('logging', deliveryConfig);
    config.plugins.logging.config = deliveryConfig;

    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      events: [
        createCapturedEvent({ seq: 1, path: '/api/users', method: 'GET', eventType: 'http.response', statusCode: 200, channel: 'http' }),
        createCapturedEvent({ seq: 2, path: '/health', method: 'GET', eventType: 'http.response', statusCode: 200, channel: 'http' }),
      ],
    });

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: {
        match: { path: '/api/**' },
        delivery: {
          outputs: [
            { transport: 'http', destinationId: 'default-http' },
            { transport: 'http', template: 'route-template' },
          ],
        },
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.deliverySummary).toEqual(expect.objectContaining({
      hasOverrides: true,
    }));
    expect(body.outputMatches).toEqual(expect.arrayContaining([
      expect.objectContaining({
        destinationId: 'default-http',
        matchCount: 1,
      }),
      expect.objectContaining({
        template: 'route-template',
        matchCount: 1,
      }),
    ]));
    expect(body.matchedEvents[0].matchedOutputs).toHaveLength(2);
  });

  it('POST /rules/test returns empty result when no events match', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      events: [
        createCapturedEvent({ seq: 1, path: '/health', method: 'GET', eventType: 'http.response' }),
      ],
    });

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: { match: { path: '/api/**' } },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.totalTested).toBe(1);
    expect(body.matchedEvents).toHaveLength(0);
  });

  it('POST /rules/test rejects invalid match body', async () => {
    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: { something: 'else' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST /rules/test returns empty when inspector has no events', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ events: [] });

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: { match: { path: '/test' } },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().matchedEvents).toEqual([]);
    expect(res.json().totalTested).toBe(0);
  });

  it('POST /rules/test returns structured errors when inspector access fails', async () => {
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockRejectedValueOnce({ message: 'runtime unavailable' });

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: { match: { path: '/test' } },
    });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'Failed to load recent events for rule testing: runtime unavailable' });
  });

  it('PUT /rules/:id toggles rule enabled state', async () => {
    const createRes = await admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: { plugin: 'logging', match: { path: '/health' } },
    });
    const id = createRes.json().id;

    const toggleRes = await admin.fastify.inject({
      method: 'PUT',
      url: `/rules/${id}`,
      payload: { enabled: false },
    });

    expect(toggleRes.statusCode).toBe(200);
    expect(updatedRules[0].enabled).toBe(false);

    const toggleBack = await admin.fastify.inject({
      method: 'PUT',
      url: `/rules/${id}`,
      payload: { enabled: true },
    });

    expect(toggleBack.statusCode).toBe(200);
    expect(updatedRules[0].enabled).toBe(true);
  });

  it('POST /rules returns structured errors when the runtime rule updater throws', async () => {
    await admin.stop().catch(() => undefined);
    admin = new AdminServer({
      registry,
      config,
      ruleEngineUpdater: async () => {
        throw new Error('rule engine unavailable');
      },
      rulesGetter: () => updatedRules,
      proxyConfigUpdater: proxyUpdateSpy,
    });

    const res = await admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: { plugin: 'logging', match: { path: '/health' } },
    });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'Failed to create runtime rule: rule engine unavailable' });
  });

  it('PUT /rules/:id returns structured errors when the runtime rule updater throws', async () => {
    await admin.stop().catch(() => undefined);
    const localRules: PlugCoreConfig['rules'] = [
      { id: 'toggle-me', plugin: 'logging', match: { path: '/health' } },
    ];
    admin = new AdminServer({
      registry,
      config,
      ruleEngineUpdater: async () => {
        throw 'update failed';
      },
      rulesGetter: () => localRules,
      proxyConfigUpdater: proxyUpdateSpy,
    });

    const res = await admin.fastify.inject({
      method: 'PUT',
      url: '/rules/toggle-me',
      payload: { enabled: false },
    });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'Failed to update rule "toggle-me": update failed' });
    expect(localRules[0].enabled).toBeUndefined();
  });

  it('DELETE /rules/:id returns structured errors when the runtime rule updater throws', async () => {
    await admin.stop().catch(() => undefined);
    const localRules: PlugCoreConfig['rules'] = [
      { id: 'delete-me', plugin: 'logging', match: { path: '/health' } },
    ];
    admin = new AdminServer({
      registry,
      config,
      ruleEngineUpdater: async () => {
        throw new Error('delete failed');
      },
      rulesGetter: () => localRules,
      proxyConfigUpdater: proxyUpdateSpy,
    });

    const res = await admin.fastify.inject({
      method: 'DELETE',
      url: '/rules/delete-me',
    });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'Failed to delete rule "delete-me": delete failed' });
    expect(localRules).toHaveLength(1);
  });
});
