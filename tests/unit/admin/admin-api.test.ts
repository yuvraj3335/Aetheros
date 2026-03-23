import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminServer } from '../../../src/admin/server.js';
import type { PlugCoreConfig } from '../../../src/config/schema.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';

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
    server: { port: 3000, host: '0.0.0.0', trustProxy: false, bufferRequestBody: false },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [],
  };
}

describe('Admin API', () => {
  let registry: PluginRegistry;
  let plugin: Plugin;
  let admin: AdminServer;
  let config: PlugCoreConfig;
  let updatedRules: Array<PlugCoreConfig['rules'][number]>;
  let proxyUpdateSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    registry = new PluginRegistry();
    plugin = createMockPlugin('logging');
    registry.register(plugin);
    await registry.updateConfig('logging', { preset: 'service' });

    config = createBaseConfig();
    updatedRules = [];
    proxyUpdateSpy = vi.fn();

    admin = new AdminServer({
      registry,
      config,
      ruleEngineUpdater: (rules) => {
        updatedRules = [...rules];
      },
      rulesGetter: () => updatedRules,
      proxyConfigUpdater: proxyUpdateSpy,
    });
  });

  afterEach(async () => {
    await admin.stop().catch(() => undefined);
  });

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
});
