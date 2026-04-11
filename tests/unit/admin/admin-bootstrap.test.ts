import { describe, expect, it, vi } from 'vitest';
import { createAdminBootstrap, resolveAdminPluginCatalog } from '../../../src/admin/bootstrap.js';
import type { IPluginCatalog } from '../../../src/admin/interfaces/plugins.js';
import type { AetherosConfig } from '../../../src/config/schema.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';
import { createMockPlugin } from './admin-api.helpers.js';

function createBaseConfig(): AetherosConfig {
  return {
    server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [
      {
        id: 'base-rule',
        plugin: 'logging',
        match: { path: '/orders' },
      },
    ],
  };
}

describe('admin bootstrap composition', () => {
  it('requires either a plugin catalog or registry', () => {
    expect(() => resolveAdminPluginCatalog({})).toThrow('AdminServer requires either plugins or registry');
  });

  it('prefers an explicit plugin catalog over the registry fallback', async () => {
    const catalogPlugin = createMockPlugin('logging');
    const catalog: IPluginCatalog = {
      get: vi.fn(() => catalogPlugin),
      list: vi.fn(() => [catalogPlugin]),
      count: vi.fn(() => 1),
      getConfigHistoryLimit: vi.fn(() => 25),
    };
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging'));
    await registry.updateConfig('logging', { preset: 'service' });

    const resolved = resolveAdminPluginCatalog({
      plugins: catalog,
      registry,
    });

    expect(resolved).toBe(catalog);
  });

  it('keeps rules service reads attached to the external rules getter when provided', async () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging'));
    await registry.updateConfig('logging', { preset: 'service' });

    const rules = [
      {
        id: 'rule-1',
        plugin: 'logging' as const,
        match: { path: '/orders' },
      },
    ];

    const bootstrap = createAdminBootstrap({
      registry,
      config: createBaseConfig(),
      rulesGetter: () => rules.map((rule) => structuredClone(rule)),
    }, Date.UTC(2026, 2, 31));

    expect(bootstrap.services.rules.listRules().map((rule) => rule.id)).toEqual(['rule-1']);

    rules.push({
      id: 'rule-2',
      plugin: 'logging',
      match: { path: '/health' },
    });

    expect(bootstrap.services.rules.listRules().map((rule) => rule.id)).toEqual(['rule-1', 'rule-2']);
  });

  it('updates config-backed rule storage when the rules service mutates local state', async () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging'));
    await registry.updateConfig('logging', { preset: 'service' });

    const config = createBaseConfig();
    const updates: Array<AetherosConfig['rules']> = [];
    const bootstrap = createAdminBootstrap({
      registry,
      config,
      ruleEngineUpdater: async (rules) => {
        updates.push(rules.map((rule) => structuredClone(rule)));
      },
    }, Date.UTC(2026, 2, 31));

    const created = await bootstrap.services.rules.createRule({
      id: 'rule-2',
      plugin: 'logging',
      match: { path: '/health' },
    });

    expect(created.id).toBe('rule-2');
    expect(config.rules.map((rule) => rule.id)).toEqual(['base-rule', 'rule-2']);
    expect(updates.at(-1)?.map((rule) => rule.id)).toEqual(['base-rule', 'rule-2']);
  });

  it('passes upstream reachability through the health service when provided', async () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging'));
    await registry.updateConfig('logging', { preset: 'service' });

    const bootstrap = createAdminBootstrap({
      registry,
      config: createBaseConfig(),
      upstreamReachabilityGetter: () => true,
    }, Date.UTC(2026, 2, 31));

    expect(bootstrap.services.health.getHealth()).toMatchObject({
      status: 'ok',
      plugins: 1,
      upstreamReachable: true,
    });
  });

  it('prefers an external rule snapshot over split getters when one is provided', async () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging'));
    await registry.updateConfig('logging', { preset: 'service' });

    const bootstrap = createAdminBootstrap({
      registry,
      config: createBaseConfig(),
      rulesGetter: vi.fn(() => {
        throw new Error('split rules getter should not be used when a snapshot getter exists');
      }),
      ruleStatsGetter: vi.fn(() => {
        throw new Error('split stats getter should not be used when a snapshot getter exists');
      }),
      ruleSnapshotGetter: () => ({
        rules: [
          {
            id: 'snapshot-rule',
            plugin: 'logging',
            match: { path: '/snapshot' },
          },
        ],
        stats: [
          {
            id: 'snapshot-rule',
            plugin: 'logging',
            enabled: true,
            totalMatches: 9,
            lastMatchAt: 1711756800000,
          },
        ],
      }),
    }, Date.UTC(2026, 2, 31));

    expect(bootstrap.services.rules.listRules()).toEqual([
      expect.objectContaining({
        id: 'snapshot-rule',
        stats: {
          totalMatches: 9,
          lastMatchAt: 1711756800000,
        },
      }),
    ]);
  });
});
