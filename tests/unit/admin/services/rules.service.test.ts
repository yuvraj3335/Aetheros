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

  it('matches header-based draft rules against captured request headers', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      events: [
        {
          seq: 1,
          capturedAt: new Date().toISOString(),
          channel: 'default',
          eventType: 'http.request',
          level: 'info',
          method: 'GET',
          path: '/orders/123',
          event: {
            requestHeaders: {
              'x-tenant-id': 'acme',
            },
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
      match: {
        headers: {
          'x-tenant-id': 'acme',
        },
      },
    });

    expect(result.totalTested).toBe(1);
    expect(result.matchedEvents).toHaveLength(1);
  });

  it('preserves distinct stats for duplicate rule ids', () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    const rules = [
      { id: 'duplicate', plugin: 'logging', match: { path: '/orders' }, enabled: true },
      { id: 'duplicate', plugin: 'logging', match: { path: '/health' }, enabled: true },
    ] as const;
    const service = createRulesService({
      plugins,
      logging: plugin,
      config: createBaseConfig(),
      getRules: () => [...rules],
      setRules: () => undefined,
      ruleEngineUpdater: vi.fn(),
      getRuleStats: () => [
        { id: 'duplicate', plugin: 'logging', enabled: true, totalMatches: 5, lastMatchAt: 10 },
        { id: 'duplicate', plugin: 'logging', enabled: true, totalMatches: 1, lastMatchAt: 20 },
      ],
    });

    expect(service.listRules()).toEqual([
      expect.objectContaining({
        match: { path: '/orders' },
        stats: {
          totalMatches: 5,
          lastMatchAt: 10,
        },
      }),
      expect.objectContaining({
        match: { path: '/health' },
        stats: {
          totalMatches: 1,
          lastMatchAt: 20,
        },
      }),
    ]);
  });

  it('rejects array-valued match definitions', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    const service = createRulesService({
      plugins,
      logging: plugin,
      config: createBaseConfig(),
      getRules: () => [],
      setRules: () => undefined,
      ruleEngineUpdater: vi.fn(),
      getRuleStats: () => [],
    });

    await expect(service.testRule({
      match: [] as unknown as never,
    })).rejects.toMatchObject({
      statusCode: 400,
      message: 'Body must include a "match" object',
    });
  });

  it('serializes concurrent rule creation so overlapping requests do not lose earlier changes', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    const config = createBaseConfig();
    let localRules = [...config.rules];
    let firstRelease!: () => void;
    let firstStarted!: () => void;
    const firstStartedPromise = new Promise<void>((resolve) => {
      firstStarted = resolve;
    });
    const firstBlocked = new Promise<void>((resolve) => {
      firstRelease = resolve;
    });
    let callCount = 0;
    const ruleEngineUpdater = vi.fn(async (rules) => {
      callCount += 1;
      if (callCount === 1) {
        firstStarted();
        await firstBlocked;
      }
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

    const first = service.createRule({
      plugin: 'logging',
      match: { path: '/orders' },
      enabled: true,
    });
    await firstStartedPromise;
    const second = service.createRule({
      plugin: 'logging',
      match: { path: '/health' },
      enabled: true,
    });
    firstRelease();

    await expect(Promise.all([first, second])).resolves.toHaveLength(2);
    expect(localRules).toHaveLength(2);
    expect(localRules.map((rule) => rule.match)).toEqual([
      { path: '/orders' },
      { path: '/health' },
    ]);
    expect(ruleEngineUpdater).toHaveBeenNthCalledWith(1, expect.arrayContaining([
      expect.objectContaining({ match: { path: '/orders' } }),
    ]));
    expect(ruleEngineUpdater).toHaveBeenNthCalledWith(2, expect.arrayContaining([
      expect.objectContaining({ match: { path: '/orders' } }),
      expect.objectContaining({ match: { path: '/health' } }),
    ]));
  });
});
