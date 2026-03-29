import { describe, expect, it, vi } from 'vitest';
import { createRulesService } from '../../../../src/admin/services/rules.js';
import type { EventsRecentResponse } from '../../../../src/shared/api-types.js';
import { createBaseConfig, createPluginCatalogWithLogging } from './helpers.js';

describe('rules service', () => {
  it('creates, updates, and deletes runtime rules through the injected updater', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    const config = createBaseConfig();
    let localRules = [...config.rules];
    const ruleEngineUpdater = vi.fn(async (rules) => {
      localRules = [...rules];
    });

    const service = createRulesService({
      plugins,
      logging: plugin,
      config,
      getRules: () => localRules,
      setRules: (rules) => {
        localRules = [...rules];
      },
      ruleEngineUpdater,
      getRuleStats: () => [],
    });

    const created = await service.createRule({
      plugin: 'logging',
      match: { path: '/orders' },
      enabled: true,
    });
    expect(created.id).toBeDefined();
    expect(localRules).toHaveLength(1);

    const updated = await service.updateRule(created.id!, {
      match: { path: '/orders/:id' },
      enabled: false,
    });
    expect(updated.match).toEqual({ path: '/orders/:id' });
    expect(updated.enabled).toBe(false);

    await expect(service.deleteRule(created.id!)).resolves.toEqual({
      ok: true,
      id: created.id,
    });
    expect(localRules).toHaveLength(0);
    expect(ruleEngineUpdater).toHaveBeenCalledTimes(3);
  });

  it('tests draft rules against recent inspector events', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      events: [
        {
          seq: 1,
          capturedAt: new Date().toISOString(),
          channel: 'default',
          eventType: 'http.response',
          level: 'info',
          method: 'GET',
          path: '/orders/123',
          statusCode: 200,
          event: {
            clientIp: '127.0.0.1',
            outcome: 'success',
          },
        },
      ],
      stats: {
        enabled: true,
        bufferSize: 200,
        currentCount: 1,
        totalCaptured: 1,
        oldestSeq: 1,
        newestSeq: 1,
      },
    } satisfies EventsRecentResponse);

    const service = createRulesService({
      plugins,
      logging: plugin,
      config: createBaseConfig(),
      getRules: () => [],
      setRules: () => undefined,
      ruleEngineUpdater: vi.fn(),
      getRuleStats: () => [],
    });

    const result = await service.testRule({
      match: { path: '/orders/:id' },
      enabled: true,
    });

    expect(result.totalTested).toBe(1);
    expect(result.matchedEvents).toHaveLength(1);
  });
});
