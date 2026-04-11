import { beforeEach, describe, expect, it } from 'vitest';
import { createLoggingPlugin } from '../../../../src/plugins/logging.plugin.js';
import {
  createMockContext,
  resetLoggingPluginTestState,
  type RuntimeState,
} from './plugin-test-helpers.js';

describe('logging plugin simulation and privacy preview', () => {
  beforeEach(() => {
    resetLoggingPluginTestState();
  });

  it('inspector-simulate previews processor chains, routing, and partner payload output from sample input', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
      },
    });

    const result = await plugin.controlRuntime?.('inspector-simulate', {
      configOverride: {
        templates: {
          processors: {
            'tenant-template': [
              {
                type: 'header-enricher',
                config: {
                  mappings: [
                    { from: 'x-tenant-id', to: 'tenant.id', transforms: ['lowercase'] },
                  ],
                },
              },
            ],
          },
          enrichmentProfiles: {
            shared: {
              staticFields: {
                team: 'platform',
              },
              processors: [
                {
                  template: 'tenant-template',
                },
              ],
            },
          },
        },
        enrichment: {
          profiles: ['shared'],
        },
        outputs: {
          stdout: { enabled: false },
          http: [
            {
              id: 'datadog-preview',
              profile: 'datadog',
              url: 'https://logs.example.com/api/v2/logs',
              datadog: {
                apiKey: 'test-api-key',
              },
              routing: {
                outcomes: ['success'],
              },
            },
            {
              id: 'errors-only',
              url: 'https://logs.example.com/errors',
              routing: {
                outcomes: ['failure'],
              },
            },
          ],
        },
      },
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.response',
          channel: 'http',
          request: {
            method: 'POST',
            path: '/orders',
            headers: {
              'content-type': 'application/json',
              'x-tenant-id': 'ACME',
            },
          },
          response: {
            statusCode: 200,
          },
          state: {
            '_log.region': 'us-east-1',
          },
        },
      },
      target: {
        kind: 'output',
        transport: 'http',
        id: 'datadog-preview',
      },
    }) as RuntimeState;

    expect(result.ok).toBe(true);
    expect(result.policy.schemaProfile).toBe('aetheros');
    expect(result.canonicalEvent.staticFields.team).toBe('platform');
    expect(result.canonicalEvent.enrichments['tenant.id']).toBe('acme');
    expect(result.canonicalEvent.enrichments.region).toBe('us-east-1');
    expect(result.routing.find((entry: RuntimeState) => entry.id === 'datadog-preview').matched).toBe(true);
    expect(result.routing.find((entry: RuntimeState) => entry.id === 'errors-only').matched).toBe(false);
    expect(result.targetPreview.request.body).toContain('"message"');

    await plugin.onDestroy?.();
  });

  it('inspector-simulate can replay a recent inspector event against an output template', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
      preset: 'service',
      inspector: { enabled: true, bufferSize: 50 },
      templates: {
        outputs: {
          http: {
            datadogShared: {
              profile: 'datadog',
              datadog: {
                apiKey: 'test-api-key',
              },
              routing: {
                outcomes: ['success'],
              },
            },
          },
        },
      },
    });

    const { ctx } = createMockContext({
      method: 'POST',
      path: '/orders',
      url: '/orders',
      headers: {
        'user-agent': 'vitest',
        'content-type': 'application/json',
        'x-tenant-id': 'acme',
      },
    });
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const recent = await plugin.controlRuntime?.('inspector-query', { limit: 5 }) as RuntimeState;
    expect(recent.events.length).toBeGreaterThan(0);
    const responseEvent = recent.events.find((entry: RuntimeState) => entry.eventType === 'http.response') ?? recent.events[0];

    const result = await plugin.controlRuntime?.('inspector-simulate', {
      source: {
        type: 'recent',
        seq: responseEvent.seq,
      },
      target: {
        kind: 'template',
        transport: 'http',
        name: 'datadogShared',
      },
    }) as RuntimeState;

    expect(result.ok).toBe(true);
    expect(result.source.type).toBe('recent');
    expect(result.source.seq).toBe(responseEvent.seq);
    expect(result.targetPreview.template).toBe('datadogShared');
    expect(result.targetPreview.request.body).toContain('"message"');
    expect(result.targetPreview.matched).toBe(true);

    await plugin.onDestroy?.();
  });

  it('inspector-simulate replays the processed inspector snapshot even when draft processors are removed', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
      preset: 'service',
      inspector: { enabled: true, bufferSize: 50 },
      processors: [
        {
          type: 'request-enricher',
          events: ['http.response'],
          config: {
            mappings: [
              { from: 'path', to: 'route.path' },
            ],
          },
        },
      ],
    });

    const { ctx } = createMockContext({
      method: 'GET',
      path: '/orders/replay',
      url: '/orders/replay',
      query: {},
    });
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const recent = await plugin.controlRuntime?.('inspector-query', { limit: 5 }) as RuntimeState;
    expect(recent.events.length).toBeGreaterThan(0);
    const responseEvent = recent.events.find((entry: RuntimeState) => entry.eventType === 'http.response') ?? recent.events[0];

    const result = await plugin.controlRuntime?.('inspector-simulate', {
      source: {
        type: 'recent',
        seq: responseEvent.seq,
      },
      configOverride: {
        processors: [],
      },
    }) as RuntimeState;

    expect(result.ok).toBe(true);
    expect(result.canonicalEvent.enrichments['route.path']).toBe('/orders/replay');

    await plugin.onDestroy?.();
  });

  it('inspector-simulate keeps sample error previews aligned with live error events', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
      },
    });

    const result = await plugin.controlRuntime?.('inspector-simulate', {
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.error',
          channel: 'http',
          request: {
            method: 'POST',
            path: '/orders',
            query: { page: '1' },
            headers: {
              authorization: 'Bearer secret-token',
              'content-type': 'application/json',
            },
            body: JSON.stringify({ password: 'super-secret' }),
          },
          response: {
            statusCode: 200,
            headers: {
              'content-type': 'application/json',
            },
            body: JSON.stringify({ ok: false }),
          },
          error: {
            message: 'downstream failed',
            stack: 'Error: downstream failed',
          },
        },
      },
    }) as RuntimeState;

    expect(result.ok).toBe(true);
    expect(result.canonicalEvent.outcome).toBe('failure');
    expect(result.canonicalEvent.query).toBeUndefined();
    expect(result.canonicalEvent.requestHeaders).toBeUndefined();
    expect(result.canonicalEvent.requestBody).toBeUndefined();
    expect(result.canonicalEvent.responseHeaders).toBeUndefined();
    expect(result.canonicalEvent.responseBody).toBeUndefined();
    expect(result.canonicalEvent.error).toEqual(expect.objectContaining({
      message: 'downstream failed',
    }));
    expect(result.canonicalEvent.timing).toBeDefined();

    await plugin.onDestroy?.();
  });

  it('inspector-simulate keeps sample response previews aligned with live response events', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
      },
    });

    const result = await plugin.controlRuntime?.('inspector-simulate', {
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.response',
          channel: 'http',
          request: {
            method: 'POST',
            path: '/orders',
            headers: {
              authorization: 'Bearer secret-token',
              'content-type': 'application/json',
            },
            body: JSON.stringify({ password: 'super-secret' }),
          },
          response: {
            statusCode: 200,
            headers: {
              'content-type': 'application/json',
            },
            body: JSON.stringify({ ok: true }),
          },
        },
      },
    }) as RuntimeState;

    expect(result.ok).toBe(true);
    expect(result.canonicalEvent.requestHeaders).toBeUndefined();
    expect(result.canonicalEvent.requestBody).toBeUndefined();
    expect(result.canonicalEvent.statusCode).toBe(200);
    expect(result.canonicalEvent.durationMs).toBeGreaterThan(0);
    expect(result.canonicalEvent.query).toBeUndefined();

    await plugin.onDestroy?.();
  });

  it('privacy-preview returns safe before/after output for reusable privacy profiles', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
      },
    });

    const result = await plugin.controlRuntime?.('privacy-preview', {
      configOverride: {
        templates: {
          redactionProfiles: {
            serviceSafe: {
              baseProfile: 'strict',
              headers: ['authorization'],
              bodyFields: ['password'],
            },
          },
          maskingProfiles: {
            piiDefault: {
              enabled: true,
              builtinPatterns: ['email'],
              maskFields: ['customerEmail'],
            },
          },
        },
        redaction: {
          template: 'serviceSafe',
          masking: {
            template: 'piiDefault',
          },
        },
      },
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.request',
          channel: 'http',
          request: {
            method: 'POST',
            path: '/checkout',
            headers: {
              authorization: 'Bearer secret-token',
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              email: 'customer@example.com',
              password: 'super-secret',
            }),
          },
          state: {
            '_log.customerEmail': 'customer@example.com',
          },
        },
      },
    }) as RuntimeState;

    expect(result.ok).toBe(true);
    expect(result.privacy.redaction.template).toBe('serviceSafe');
    expect(result.privacy.masking.template).toBe('piiDefault');
    expect(result.before.requestHeaders.authorization).toContain('hidden');
    expect(result.after.requestHeaders.authorization).toBe('[REDACTED]');
    expect(result.after.requestBody).toContain('"password":"[REDACTED]"');
    expect(result.after.requestBody).not.toContain('customer@example.com');
    expect(result.after.enrichments.customerEmail).toBe('[MASKED]');
    expect(result.changes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: 'requestHeaders.authorization',
        type: 'redacted',
      }),
    ]));

    await plugin.onDestroy?.();
  });

  it('keeps inspector capture available when request state contains cycles', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext({ method: 'GET', path: '/cycles', url: '/cycles' });
    const cyclic: Record<string, unknown> = { label: 'root' };
    cyclic.self = cyclic;
    ctx.state.set('cyclic', cyclic);

    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const recent = await plugin.controlRuntime?.('inspector-query', { limit: 5 }) as RuntimeState;
    expect(recent.events.length).toBeGreaterThan(0);

    const responseEvent = recent.events.find((entry: RuntimeState) => entry.eventType === 'http.response') ?? recent.events[0];
    const simulated = await plugin.controlRuntime?.('inspector-simulate', {
      source: {
        type: 'recent',
        seq: responseEvent.seq,
      },
    }) as RuntimeState;

    expect(simulated.ok).toBe(true);

    await plugin.onDestroy?.();
  });

  it('inspector-aggregate returns pattern summaries for matched events', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx: errorCtx } = createMockContext({ method: 'POST', path: '/api/orders' });
    errorCtx.response.statusCode = 502;
    await plugin.onRequest?.(errorCtx);
    await plugin.onResponse?.(errorCtx);

    const { ctx: okCtx } = createMockContext({ method: 'GET', path: '/health' });
    await plugin.onRequest?.(okCtx);
    await plugin.onResponse?.(okCtx);

    const result = await plugin.controlRuntime?.('inspector-aggregate', { search: '/api/orders', topPaths: 5 }) as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.summary.totalMatches).toBeGreaterThan(0);
    expect(result.summary.topPaths[0].path).toBe('/api/orders');
    expect(result.summary.statusClasses.some((bucket: { key: string }) => bucket.key === '5xx')).toBe(true);

    await plugin.onDestroy?.();
  });
});
