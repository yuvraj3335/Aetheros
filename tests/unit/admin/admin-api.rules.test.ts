import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminServer } from '../../../src/admin/server.js';
import type { AetherosConfig } from '../../../src/config/schema.js';
import type { LoggingConfig } from '../../../src/plugins/logging/types.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';
import {
  createAdminApiHarness,
  createBaseConfig,
  createCapturedEvent,
  expectApiErrorResponse,
  type AdminApiHarness,
} from './admin-api.helpers.js';

function createInspectorResponse(events: ReturnType<typeof createCapturedEvent>[]) {
  return {
    ok: true,
    events,
    stats: {
      enabled: true,
      bufferSize: 200,
      currentCount: events.length,
      totalCaptured: events.length,
      oldestSeq: events.length ? events[events.length - 1].seq : null,
      newestSeq: events.length ? events[0].seq : null,
    },
  };
}

describe('Admin API rules routes', () => {
  let harness: AdminApiHarness;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('creates, updates, and deletes logging rules', async () => {
    let res = await harness.admin.fastify.inject({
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
    expect(harness.updatedRules).toHaveLength(1);

    res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: `/rules/${created.id}`,
      payload: {
        match: { path: '/orders' },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.updatedRules[0].match.path).toBe('/orders');

    res = await harness.admin.fastify.inject({
      method: 'DELETE',
      url: `/rules/${created.id}`,
    });

    expect(res.statusCode).toBe(200);
    expect(harness.updatedRules).toEqual([]);
  });

  it('serializes 10 concurrent POST /rules requests without duplicate ids or lost writes', async () => {
    let firstRelease!: () => void;
    let firstStarted!: () => void;
    const firstStartedPromise = new Promise<void>((resolve) => {
      firstStarted = resolve;
    });
    const firstBlocked = new Promise<void>((resolve) => {
      firstRelease = resolve;
    });
    let callCount = 0;

    await harness.restartAdmin({
      ruleEngineUpdater: async (rules) => {
        callCount += 1;
        if (callCount === 1) {
          firstStarted();
          await firstBlocked;
        }
        harness.updatedRules = rules;
      },
      rulesGetter: () => harness.updatedRules,
    });

    const expectedPaths = Array.from({ length: 10 }, (_, index) => `/concurrency/${index}`);
    const first = harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path: expectedPaths[0] },
      },
    });
    await firstStartedPromise;
    const remaining = expectedPaths.slice(1).map((path) => harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path },
      },
    }));
    firstRelease();

    const responses = await Promise.all([first, ...remaining]);
    const createdIds = responses.map((response) => response.json().id as string);

    expect(responses.every((response) => response.statusCode === 201)).toBe(true);
    expect(new Set(createdIds).size).toBe(expectedPaths.length);
    expect(harness.updatedRules).toHaveLength(expectedPaths.length);
    expect(harness.updatedRules.map((rule) => rule.match.path)).toEqual(expectedPaths);
  });

  it('waits for concurrent plugin config writes before validating new rule delivery targets', async () => {
    const deliveryConfig: LoggingConfig = {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          { id: 'default-http', url: 'https://logs.example.com/default' },
        ],
      },
    };
    await harness.registry.updateConfig('logging', deliveryConfig);
    harness.config.plugins.logging!.config = deliveryConfig;

    const updateConfig = harness.registry.updateConfig.bind(harness.registry);
    let releaseFirstUpdate!: () => void;
    let firstUpdateStarted!: () => void;
    const firstUpdateStartedPromise = new Promise<void>((resolve) => {
      firstUpdateStarted = resolve;
    });
    const firstUpdateBlocked = new Promise<void>((resolve) => {
      releaseFirstUpdate = resolve;
    });
    let updateCount = 0;

    vi.spyOn(harness.registry, 'updateConfig').mockImplementation(async (name, nextConfig, metadata) => {
      updateCount += 1;
      if (updateCount === 1) {
        firstUpdateStarted();
        await firstUpdateBlocked;
      }

      return updateConfig(name, nextConfig, metadata);
    });

    const removeOutputPromise = harness.admin.fastify.inject({
      method: 'PUT',
      url: '/plugins/logging/config',
      payload: { preset: 'service' },
    });
    await firstUpdateStartedPromise;

    const createRulePromise = harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path: '/orders/**' },
        delivery: {
          outputs: [
            { transport: 'http', destinationId: 'default-http' },
          ],
        },
      },
    });

    releaseFirstUpdate();

    const removeOutputResponse = await removeOutputPromise;
    const createRuleResponse = await createRulePromise;

    expect(removeOutputResponse.statusCode).toBe(200);
    expect(removeOutputResponse.json()).toMatchObject({
      ok: true,
      config: { preset: 'service' },
    });
    expect(createRuleResponse.statusCode).toBe(400);
    expectApiErrorResponse(createRuleResponse.json(), {
      code: 'bad_request',
      message: /default-http/,
    });
    expect(harness.updatedRules).toEqual([]);
    expect(harness.config.plugins.logging?.config).toEqual({ preset: 'service' });
  });

  it('rejects POST /rules when server.maxRules is reached', async () => {
    harness.config.server.maxRules = 1;
    await harness.restartAdmin();

    const first = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path: '/first' },
      },
    });
    expect(first.statusCode).toBe(201);

    const second = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path: '/second' },
      },
    });

    expect(second.statusCode).toBe(400);
    expectApiErrorResponse(second.json(), {
      code: 'bad_request',
      message: /must contain no more than 1 rule/,
    });
    expect(harness.updatedRules).toHaveLength(1);
  });

  it('validates logging rules against config-backed logging defaults when the plugin is not registered', async () => {
    const emptyRegistry = new PluginRegistry();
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
        harness.updatedRules = rules;
      },
      rulesGetter: () => harness.updatedRules,
    });

    try {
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
      expect(harness.updatedRules).toHaveLength(1);
    } finally {
      await adminWithoutPlugin.stop();
    }
  });

  it('rejects rules for removed plugins', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'removed-plugin',
        match: { path: '/api' },
      },
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: /"logging"/,
    });
  });

  it('rejects rule mutations when no runtime updater is configured', async () => {
    await harness.restartAdmin({
      ruleEngineUpdater: undefined,
      rulesGetter: undefined,
    });

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: {
        plugin: 'logging',
        match: { path: '/health' },
      },
    });

    expect(res.statusCode).toBe(501);
    expectApiErrorResponse(res.json(), {
      code: 'not_implemented',
      message: /not enabled/,
    });
  });

  it('GET /rules returns rules with match stats', async () => {
    let localRules: AetherosConfig['rules'] = [];
    await harness.restartAdmin({
      ruleEngineUpdater: (rules) => { localRules = [...rules]; },
      rulesGetter: () => localRules,
      ruleStatsGetter: () => [
        { id: 'r1', plugin: 'logging', enabled: true, totalMatches: 42, lastMatchAt: 1711700000000 },
      ],
    });

    localRules = [{ id: 'r1', plugin: 'logging', match: { path: '/api' }, config: { level: 'debug' } }];

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/rules' });
    expect(res.statusCode).toBe(200);
    const rules = res.json();
    expect(rules).toHaveLength(1);
    expect(rules[0].stats).toEqual({ totalMatches: 42, lastMatchAt: 1711700000000 });
  });

  it('GET /rules returns resolved delivery summaries for guided rule targets', async () => {
    const deliveryConfig: LoggingConfig = {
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
    await harness.registry.updateConfig('logging', deliveryConfig);
    harness.config.plugins.logging!.config = deliveryConfig;
    harness.updatedRules = [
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

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/rules' });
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

  it('GET /rules returns structured errors when saved delivery targets drift out of config', async () => {
    const deliveryConfig: LoggingConfig = {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          { id: 'default-http', url: 'https://logs.example.com/default' },
        ],
      },
    };
    await harness.registry.updateConfig('logging', deliveryConfig);
    harness.config.plugins.logging!.config = deliveryConfig;
    harness.updatedRules = [
      {
        id: 'drifted-route-output-rule',
        plugin: 'logging',
        match: { path: '/api/**' },
        delivery: {
          outputs: [
            { transport: 'http', destinationId: 'default-http' },
          ],
        },
      },
    ];

    await harness.registry.updateConfig('logging', { preset: 'service' });
    harness.config.plugins.logging!.config = { preset: 'service' } as LoggingConfig;

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/rules' });

    expect(res.statusCode).toBe(500);
    expectApiErrorResponse(res.json(), {
      code: 'internal_error',
      message: 'Failed to list rules: http destination "default-http" was not found on the default channel',
    });
  });

  it('GET /rules returns zero stats when no stats getter is configured', async () => {
    const createRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: { plugin: 'logging', match: { path: '/test' } },
    });
    expect(createRes.statusCode).toBe(201);

    const listRes = await harness.admin.fastify.inject({ method: 'GET', url: '/rules' });
    const rules = listRes.json();
    expect(rules[0].stats).toEqual({ totalMatches: 0, lastMatchAt: null });
  });

  it('POST /rules/test returns matching events from inspector', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce(createInspectorResponse([
      createCapturedEvent({ seq: 1, path: '/api/users', method: 'GET', eventType: 'http.response', statusCode: 200 }),
      createCapturedEvent({ seq: 2, path: '/health', method: 'GET', eventType: 'http.response', statusCode: 200 }),
      createCapturedEvent({ seq: 3, path: '/api/orders', method: 'POST', eventType: 'http.response', statusCode: 201 }),
    ]));

    const res = await harness.admin.fastify.inject({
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
    const deliveryConfig: LoggingConfig = {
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
    await harness.registry.updateConfig('logging', deliveryConfig);
    harness.config.plugins.logging!.config = deliveryConfig;

    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce(createInspectorResponse([
        createCapturedEvent({ seq: 1, path: '/api/users', method: 'GET', eventType: 'http.response', statusCode: 200, channel: 'http' }),
        createCapturedEvent({ seq: 2, path: '/health', method: 'GET', eventType: 'http.response', statusCode: 200, channel: 'http' }),
      ]));

    const res = await harness.admin.fastify.inject({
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
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce(createInspectorResponse([
        createCapturedEvent({ seq: 1, path: '/health', method: 'GET', eventType: 'http.response' }),
      ]));

    const res = await harness.admin.fastify.inject({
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
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: { something: 'else' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('POST /rules/test rejects unsupported runtime-managed request overrides', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: {
        match: { path: '/api/**' },
        config: {
          outputs: {
            http: [
              { id: 'per-request-http', url: 'https://logs.example.com/route-only' },
            ],
          },
        },
      },
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: /\/rules\/0\/config\/outputs/,
    });
    expect(res.json().error.message).toContain('rule.delivery.outputs');
  });

  it('POST /rules/test rejects request-scoped presets that would change runtime topology', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: {
        match: { path: '/api/**' },
        config: {
          preset: 'dev',
        },
      },
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: /\/rules\/0\/config/,
    });
    expect(res.json().error.message).toContain('default local logger mode would change from shared-request-logger to dedicated');
  });

  it('POST /rules/test returns empty when inspector has no events', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce(createInspectorResponse([]));

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: { match: { path: '/test' } },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().matchedEvents).toEqual([]);
    expect(res.json().totalTested).toBe(0);
  });

  it('POST /rules/test returns structured errors when inspector access fails', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockRejectedValueOnce({ message: 'runtime unavailable' });

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules/test',
      payload: { match: { path: '/test' } },
    });

    expect(res.statusCode).toBe(500);
    expectApiErrorResponse(res.json(), {
      code: 'internal_error',
      message: 'Failed to load recent events for rule testing: runtime unavailable',
    });
  });

  it('PUT /rules/:id toggles rule enabled state', async () => {
    const createRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: { plugin: 'logging', match: { path: '/health' } },
    });
    const id = createRes.json().id;

    const toggleRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: `/rules/${id}`,
      payload: { enabled: false },
    });

    expect(toggleRes.statusCode).toBe(200);
    expect(harness.updatedRules[0].enabled).toBe(false);

    const toggleBack = await harness.admin.fastify.inject({
      method: 'PUT',
      url: `/rules/${id}`,
      payload: { enabled: true },
    });

    expect(toggleBack.statusCode).toBe(200);
    expect(harness.updatedRules[0].enabled).toBe(true);
  });

  it('POST /rules returns structured errors when the runtime rule updater throws', async () => {
    await harness.restartAdmin({
      ruleEngineUpdater: async () => {
        throw new Error('rule engine unavailable');
      },
      rulesGetter: () => harness.updatedRules,
    });

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      payload: { plugin: 'logging', match: { path: '/health' } },
    });

    expect(res.statusCode).toBe(500);
    expectApiErrorResponse(res.json(), {
      code: 'internal_error',
      message: 'Failed to create runtime rule: rule engine unavailable',
    });
  });

  it('PUT /rules/:id returns structured errors when the runtime rule updater throws', async () => {
    const localRules: AetherosConfig['rules'] = [
      { id: 'toggle-me', plugin: 'logging', match: { path: '/health' } },
    ];
    await harness.restartAdmin({
      ruleEngineUpdater: async () => {
        throw 'update failed';
      },
      rulesGetter: () => localRules,
    });

    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/rules/toggle-me',
      payload: { enabled: false },
    });

    expect(res.statusCode).toBe(500);
    expectApiErrorResponse(res.json(), {
      code: 'internal_error',
      message: 'Failed to update rule "toggle-me": update failed',
    });
    expect(localRules[0].enabled).toBeUndefined();
  });

  it('DELETE /rules/:id returns structured errors when the runtime rule updater throws', async () => {
    const localRules: AetherosConfig['rules'] = [
      { id: 'delete-me', plugin: 'logging', match: { path: '/health' } },
    ];
    await harness.restartAdmin({
      ruleEngineUpdater: async () => {
        throw new Error('delete failed');
      },
      rulesGetter: () => localRules,
    });

    const res = await harness.admin.fastify.inject({
      method: 'DELETE',
      url: '/rules/delete-me',
    });

    expect(res.statusCode).toBe(500);
    expectApiErrorResponse(res.json(), {
      code: 'internal_error',
      message: 'Failed to delete rule "delete-me": delete failed',
    });
    expect(localRules).toHaveLength(1);
  });
});
