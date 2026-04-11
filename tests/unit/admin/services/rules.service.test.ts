import { describe, expect, it, vi } from 'vitest';
import { createConfigHistoryService } from '../../../../src/admin/services/config-history.js';
import { createMutationQueue } from '../../../../src/admin/services/mutation-queue.js';
import { createPluginService } from '../../../../src/admin/services/plugins.js';
import type { LoggingConfig } from '../../../../src/plugins/logging/types.js';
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

  it('serializes 10 concurrent rule creations so overlapping requests do not lose earlier changes', async () => {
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

    const expectedPaths = Array.from({ length: 10 }, (_, index) => `/orders/${index}`);
    const first = service.createRule({
      plugin: 'logging',
      match: { path: expectedPaths[0] },
      enabled: true,
    });
    await firstStartedPromise;
    const remaining = expectedPaths.slice(1).map((path) => service.createRule({
      plugin: 'logging',
      match: { path },
      enabled: true,
    }));
    firstRelease();

    const createdRules = await Promise.all([first, ...remaining]);
    const createdIds = createdRules.map((rule) => rule.id);

    expect(createdRules).toHaveLength(expectedPaths.length);
    expect(createdIds.every((id): id is string => typeof id === 'string' && id.length > 0)).toBe(true);
    expect(new Set(createdIds).size).toBe(expectedPaths.length);
    expect(localRules).toHaveLength(expectedPaths.length);
    expect(localRules.map((rule) => rule.match)).toEqual(expectedPaths.map((path) => ({ path })));
    expect(ruleEngineUpdater).toHaveBeenCalledTimes(expectedPaths.length);
  });

  it('serializes rule writes behind shared plugin config mutations so validation uses the latest logging config', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    const config = createBaseConfig();
    const sharedMutationQueue = createMutationQueue();
    const initialConfig: LoggingConfig = {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          { id: 'default-http', url: 'https://logs.example.com/default' },
        ],
      },
    };
    await plugin.updateConfig(initialConfig);
    config.plugins.logging!.config = initialConfig;

    const configHistory = createConfigHistoryService({ plugins });
    const pluginService = createPluginService({
      plugins,
      config,
      mutationQueue: sharedMutationQueue,
    }, configHistory);

    let localRules = [...config.rules];
    const rulesService = createRulesService({
      plugins,
      logging: plugin,
      config,
      mutationQueue: sharedMutationQueue,
      getRules: () => localRules,
      setRules: (rules) => {
        localRules = [...rules];
      },
      ruleEngineUpdater: vi.fn(async (rules) => {
        localRules = [...rules];
      }),
      getRuleStats: () => [],
    });

    const baseUpdateConfig = plugin.updateConfig;
    let releaseFirstMutation!: () => void;
    let firstMutationStarted!: () => void;
    const firstMutationStartedPromise = new Promise<void>((resolve) => {
      firstMutationStarted = resolve;
    });
    const firstMutationBlocked = new Promise<void>((resolve) => {
      releaseFirstMutation = resolve;
    });
    let updateCallCount = 0;

    plugin.updateConfig = vi.fn(async (nextConfig, metadata) => {
      updateCallCount += 1;
      if (updateCallCount === 1) {
        firstMutationStarted();
        await firstMutationBlocked;
      }

      return baseUpdateConfig(nextConfig, metadata);
    });

    const pluginUpdate = pluginService.updatePluginConfig('logging', {
      preset: 'service',
    });
    await firstMutationStartedPromise;

    const concurrentRuleCreate = rulesService.createRule({
      plugin: 'logging',
      match: { path: '/orders/**' },
      delivery: {
        outputs: [
          { transport: 'http', destinationId: 'default-http' },
        ],
      },
      enabled: true,
    });

    releaseFirstMutation();

    await expect(concurrentRuleCreate).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining('default-http'),
    });
    await expect(pluginUpdate).resolves.toMatchObject({
      ok: true,
      config: {
        preset: 'service',
      },
    });
    expect(localRules).toEqual([]);
    expect(config.plugins.logging?.config).toEqual({ preset: 'service' });
  });
});
