import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Logger } from 'pino';
import {
  createLoggingPlugin,
  listLoggingSinkTypes,
  listLoggingVendorProfileTypes,
  listLoggingProcessorTypes,
  mergeLoggingConfig,
  normalizeConfig,
  registerLoggingVendorProfile,
  registerLoggingProcessor,
  resetLoggingSinkRegistry,
  resetLoggingVendorProfileRegistry,
  resetLoggingProcessorRegistry,
  setAuditEnabled,
  setAuditFields,
  setLogFields,
  shouldBufferRequestBody,
  unregisterLoggingVendorProfile,
  unregisterLoggingProcessor,
} from '../../../src/plugins/logging.plugin.js';
import type { PlugContext, PlugRequest, PlugResponse } from '../../../src/core/context.js';

function createMockLogger(): Logger {
  const logger = {
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: vi.fn(),
    flush: vi.fn(),
  } as unknown as Logger;

  (logger.child as ReturnType<typeof vi.fn>).mockReturnValue(logger);
  return logger;
}

function createMockContext(overrides?: Partial<PlugRequest>): { ctx: PlugContext; logger: Logger } {
  const logger = createMockLogger();

  const request: PlugRequest = {
    id: 'req-123',
    correlationId: 'corr-123',
    traceId: 'trace-123',
    spanId: 'span-123',
    method: 'POST',
    url: '/orders?token=secret&page=1',
    path: '/orders',
    query: { token: 'secret', page: '1' },
    headers: {
      'user-agent': 'vitest',
      authorization: 'Bearer secret-token',
      'content-type': 'application/json',
      'x-api-key': 'api-secret',
    },
    clientIp: '127.0.0.1',
    body: Buffer.from(JSON.stringify({
      email: 'user@example.com',
      password: 'super-secret',
      nested: { ssn: '123-45-6789' },
    })),
    startTime: process.hrtime.bigint(),
    timestamp: Date.now(),
    ...overrides,
  };

  const response: PlugResponse = {
    statusCode: 200,
    headers: {
      'content-type': 'application/json',
      'set-cookie': 'session=secret',
    },
    body: Buffer.from(JSON.stringify({ ok: true, email: 'user@example.com' })),
    sent: false,
  };

  const ctx: PlugContext = {
    request,
    response,
    state: new Map(),
    targetUrl: 'http://localhost:8080',
    skipProxy: false,
    error: null,
    logger,
    timing: {
      pluginDurations: new Map([['logging:onRequest', 1.5]]),
      proxyDuration: 12,
      totalDuration: 18,
    },
    raw: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      req: {} as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      res: {} as any,
    },
  };

  return { ctx, logger };
}

describe('logging plugin v4', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetLoggingSinkRegistry();
    resetLoggingVendorProfileRegistry();
    resetLoggingProcessorRegistry();
  });

  it('exposes v4 metadata', () => {
    const plugin = createLoggingPlugin();
    expect(plugin.metadata.name).toBe('logging');
    expect(plugin.metadata.version).toBe('4.0.0');
    expect(plugin.metadata.priority).toBe(90);
  });

  it('normalizes empty config to the service preset', () => {
    const policy = normalizeConfig({});

    expect(policy.preset).toBe('service');
    expect(policy.capture.request.enabled).toBe(false);
    expect(policy.capture.response.enabled).toBe(true);
    expect(policy.outputs.stdout?.format).toBe('json');
    expect(policy.redaction.profile).toBe('strict');
    expect(policy.traceHeaderPriority).toContain('traceparent');
  });

  it('deep-merges logging configs and replaces arrays wholesale', () => {
    const merged = mergeLoggingConfig(
      {
        capture: {
          request: { enabled: false, headers: false, body: false },
          response: { enabled: true, headers: false, body: false },
        },
        redaction: {
          headers: ['authorization', 'cookie'],
        },
      },
      {
        capture: {
          request: { enabled: true, headers: true },
        },
        redaction: {
          headers: ['x-custom-secret'],
        },
      },
    );

    expect(merged.capture?.request).toEqual({ enabled: true, headers: true, body: false });
    expect(merged.capture?.response).toEqual({ enabled: true, headers: false, body: false });
    expect(merged.redaction?.headers).toEqual(['x-custom-secret']);
  });

  it('applies the dev preset with pretty stdout and request capture', () => {
    const policy = normalizeConfig({ preset: 'dev' });
    expect(policy.outputs.stdout?.format).toBe('pretty');
    expect(policy.capture.request.enabled).toBe(true);
    expect(policy.capture.request.headers).toBe(true);
  });

  it('applies the compliance preset with stronger built-in redaction', () => {
    const policy = normalizeConfig({ preset: 'compliance' });
    expect(policy.redaction.headers).toContain('x-session-id');
    expect(policy.redaction.queryParams).toContain('ssn');
    expect(policy.redaction.bodyFields).toContain('cardNumber');
    expect(policy.capture.request.body).toBe(false);
    expect(policy.capture.response.body).toBe(false);
  });

  it('rejects legacy top-level logging fields', () => {
    expect(() => normalizeConfig({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      includeHeaders: true as any,
    })).toThrow('Legacy logging field "includeHeaders"');
  });

  it('detects request body buffering from the new capture config', () => {
    expect(shouldBufferRequestBody({})).toBe(false);
    expect(shouldBufferRequestBody({
      capture: {
        request: { enabled: true, body: true },
      },
    })).toBe(true);
    expect(shouldBufferRequestBody({
      audit: {
        enabled: true,
        include: { request: true },
        capture: {
          request: { enabled: true, body: true },
        },
      },
    })).toBe(true);
  });

  it('normalizes remote HTTP outputs and delivery controls', () => {
    const policy = normalizeConfig({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'datadog-main',
            profile: 'datadog',
            url: 'https://logs.example.com/api/v2/logs',
            datadog: { apiKey: 'test-key' },
          },
        ],
      },
      delivery: {
        queue: { maxItems: 50, overflow: 'block' },
        retry: { maxAttempts: 7 },
      },
    });

    expect(policy.localOutputsEnabled).toBe(false);
    expect(policy.remoteOutputsEnabled).toBe(true);
    expect(policy.outputs.http?.[0]).toEqual(expect.objectContaining({
      id: 'datadog-main',
      profile: 'datadog',
    }));
    expect(policy.delivery.queue.maxItems).toBe(50);
    expect(policy.delivery.queue.overflow).toBe('block');
    expect(policy.delivery.retry.maxAttempts).toBe(7);
  });

  it('normalizes OTLP outputs and audit channel inheritance', () => {
    const policy = normalizeConfig({
      outputs: {
        stdout: { enabled: false },
        otlp: [
          {
            id: 'otel-main',
            url: 'http://collector:4318/v1/logs',
            resourceAttributes: {
              'service.namespace': 'platform',
            },
          },
        ],
      },
      audit: {
        enabled: true,
        include: {
          response: true,
          error: true,
        },
        outputs: {
          file: {
            enabled: true,
            path: './logs/audit.log',
          },
        },
      },
    });

    expect(policy.remoteOtlpEnabled).toBe(true);
    expect(policy.outputs.otlp?.[0]).toEqual(expect.objectContaining({
      id: 'otel-main',
      url: 'http://collector:4318/v1/logs',
    }));
    expect(policy.audit.enabled).toBe(true);
    expect(policy.audit.include.response).toBe(true);
    expect(policy.audit.outputs.file).toEqual(expect.objectContaining({
      path: './logs/audit.log',
    }));
    expect(policy.audit.outputs.otlp?.[0]).toEqual(expect.objectContaining({
      id: 'otel-main',
    }));
  });

  it('normalizes processor config for default and audit channels', () => {
    const policy = normalizeConfig({
      processors: [
        {
          id: 'tenant-header',
          type: 'header-enricher',
          events: ['http.response'],
          config: {
            mappings: [
              { from: 'x-tenant-id', to: 'tenant.id' },
            ],
          },
        },
      ],
      audit: {
        enabled: true,
        processors: [
          {
            id: 'audit-request-id',
            type: 'field-map',
            config: {
              mappings: [
                { from: 'requestId', to: 'audit.request_id' },
              ],
            },
          },
        ],
      },
    });

    expect(policy.processors).toEqual([
      expect.objectContaining({
        id: 'tenant-header',
        type: 'header-enricher',
        events: ['http.response'],
      }),
    ]);
    expect(policy.audit.processors).toEqual([
      expect.objectContaining({
        id: 'audit-request-id',
        type: 'field-map',
      }),
    ]);
  });

  it('does not emit request logs under the default service preset', async () => {
    const plugin = createLoggingPlugin();
    const { ctx, logger } = createMockContext();

    await plugin.onRequest!(ctx);

    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.debug).not.toHaveBeenCalled();
  });

  it('emits request logs with stable fields and redacted headers under dev-style config', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      preset: 'dev',
      outputs: {
        stdout: { format: 'json' },
      },
    });

    const { ctx, logger } = createMockContext();
    await plugin.onRequest!(ctx);

    expect(logger.debug).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'http.request',
      channel: 'http',
      outcome: 'received',
      method: 'POST',
      path: '/orders',
      requestHeaders: expect.objectContaining({
        authorization: '[REDACTED]',
      }),
    }));
  });

  it('emits response logs with _log enrichments', async () => {
    const plugin = createLoggingPlugin();
    const { ctx, logger } = createMockContext();
    setLogFields(ctx, { tenantId: 'tenant-123' });

    await plugin.onResponse!(ctx);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'http.response',
      channel: 'http',
      outcome: 'success',
      statusCode: 200,
      tenantId: 'tenant-123',
    }));
  });

  it('serializes ECS output when configured', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      schemaProfile: 'ecs',
    });

    const { ctx, logger } = createMockContext();
    await plugin.onResponse!(ctx);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      '@timestamp': expect.any(String),
      'event.outcome': 'success',
      'http.request.method': 'POST',
      'http.response.status_code': 200,
      'trace.id': 'trace-123',
      'service.name': 'plugcore',
    }));
  });

  it('redacts recursive JSON body fields and masks email addresses', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      preset: 'dev',
      outputs: {
        stdout: { format: 'json' },
      },
      capture: {
        request: { enabled: true, headers: false, body: true },
      },
      redaction: {
        profile: 'strict',
        bodyFields: ['password', 'ssn'],
        masking: {
          enabled: true,
          builtinPatterns: ['email'],
        },
      },
    });

    const { ctx, logger } = createMockContext();
    await plugin.onRequest!(ctx);

    expect(logger.debug).toHaveBeenCalledWith(expect.objectContaining({
      requestBody: expect.stringContaining('[MASKED]'),
    }));

    const call = (logger.debug as ReturnType<typeof vi.fn>).mock.calls[0][0] as Record<string, unknown>;
    expect(call.requestBody).not.toContain('user@example.com');
    expect(call.requestBody).toContain('"password":"[REDACTED]"');
    expect(call.requestBody).toContain('"ssn":"[REDACTED]"');
  });

  it('honors includeStack for error events', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      capture: {
        error: { enabled: true, includeStack: false },
      },
    });

    const { ctx, logger } = createMockContext();
    await plugin.onError!(ctx, new Error('boom'));

    const call = (logger.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as Record<string, unknown>;
    expect(call).toEqual(expect.objectContaining({
      eventType: 'http.error',
      outcome: 'failure',
      timing: {
        proxyDurationMs: 12,
        totalDurationMs: 18,
        pluginDurations: {
          'logging:onRequest': 1.5,
        },
      },
    }));
    expect(call.error).toEqual(expect.objectContaining({
      message: 'boom',
      name: 'Error',
    }));
    expect(call.error).not.toHaveProperty('stack');
  });

  it('stores enrichment fields via setLogFields', () => {
    const { ctx } = createMockContext();
    setLogFields(ctx, { region: 'us-east-1', tenantId: 'tenant-1' });

    expect(ctx.state.get('_log.region')).toBe('us-east-1');
    expect(ctx.state.get('_log.tenantId')).toBe('tenant-1');
  });

  it('stores audit enrichment and enable state helpers', () => {
    const { ctx } = createMockContext();
    setAuditEnabled(ctx);
    setAuditFields(ctx, { auditAction: 'order.approved' });

    expect(ctx.state.get('_logging.audit.enabled')).toBe(true);
    expect(ctx.state.get('_audit.auditAction')).toBe('order.approved');
  });

  it('emits audit response events with audit-specific enrichments', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
      },
      audit: {
        enabled: true,
        outputs: {
          stdout: {
            enabled: true,
            format: 'json',
          },
        },
        capture: {
          response: { enabled: true, headers: true, body: false },
        },
      },
    });

    const { ctx, logger } = createMockContext();
    setAuditFields(ctx, { auditAction: 'order.approved' });

    await plugin.onResponse!(ctx);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      channel: 'audit',
      eventType: 'http.response',
      auditAction: 'order.approved',
    }));
  });

  it('runs configured processors before schema shaping and exposes runtime processor state', async () => {
    registerLoggingProcessor({
      type: 'route-marker',
      create(config) {
        const field = typeof config.field === 'string' ? config.field : 'route.marker';
        return {
          process: ({ event, ctx }) => {
            event.enrichments ??= {};
            event.enrichments[field] = `${ctx.request.path}:${event.eventType}`;
            return event;
          },
        };
      },
    });

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      schemaProfile: 'ecs',
      processors: [
        {
          id: 'tenant-header',
          type: 'header-enricher',
          events: ['http.response'],
          config: {
            mappings: [
              { from: 'x-tenant-id', to: 'tenant.id' },
            ],
          },
        },
        {
          id: 'route-marker',
          type: 'route-marker',
          events: ['http.response'],
          config: {
            field: 'route.marker',
          },
        },
      ],
    });

    const { ctx, logger } = createMockContext();
    ctx.request.headers['x-tenant-id'] = 'tenant-42';
    await plugin.onResponse!(ctx);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      'tenant.id': 'tenant-42',
      'route.marker': '/orders:http.response',
    }));

    const runtime = plugin.getRuntimeState?.();
    expect(listLoggingProcessorTypes().custom).toContain('route-marker');
    expect(runtime?.processorRegistry).toEqual(expect.objectContaining({
      builtIn: expect.arrayContaining(['datadog-log-correlation', 'field-map', 'header-enricher', 'state-enricher']),
      custom: ['route-marker'],
    }));
    expect(runtime?.channels.default.processors).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'tenant-header', type: 'header-enricher' }),
      expect.objectContaining({ id: 'route-marker', type: 'route-marker' }),
    ]));

    await plugin.onDestroy?.();
    unregisterLoggingProcessor('route-marker');
  });

  it('allows processors to drop events before local or remote emission', async () => {
    registerLoggingProcessor({
      type: 'drop-response',
      create() {
        return {
          process: ({ event }) => (event.eventType === 'http.response' ? null : event),
        };
      },
    });

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      processors: [
        {
          type: 'drop-response',
        },
      ],
    });

    const { ctx, logger } = createMockContext();
    await plugin.onResponse!(ctx);

    expect(logger.info).not.toHaveBeenCalled();

    await plugin.onDestroy?.();
    unregisterLoggingProcessor('drop-response');
  });

  it('exposes delivery runtime state for remote destinations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
      },
    });

    const { ctx } = createMockContext();
    await plugin.onResponse!(ctx);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const runtime = plugin.getRuntimeState?.();
    expect(runtime?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      sentEvents: 1,
    }));
    expect(runtime?.channels.default.remote.http.supportedActions).toEqual(
      expect.arrayContaining(['pause', 'resume', 'flush', 'test']),
    );
    expect(runtime?.channels.default.remote.otlp).toEqual(expect.objectContaining({
      destinations: [],
      supportedActions: expect.arrayContaining(['pause', 'resume', 'flush', 'test']),
    }));

    await plugin.onDestroy?.();
    vi.unstubAllGlobals();
  });

  it('supports runtime delivery controls for configured remote destinations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    });

    const pause = await plugin.controlRuntime?.('pause', {
      channel: 'default',
      transport: 'http',
      destinationId: 'remote-main',
    });
    expect(pause).toEqual(expect.objectContaining({
      ok: true,
      action: 'pause',
      channel: 'default',
      transport: 'http',
    }));

    const { ctx } = createMockContext();
    await plugin.onResponse!(ctx);

    const pausedRuntime = plugin.getRuntimeState?.();
    expect(pausedRuntime?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      paused: true,
      health: 'paused',
      queueSize: 1,
    }));

    const resume = await plugin.controlRuntime?.('resume', {
      channel: 'default',
      transport: 'http',
      destinationId: 'remote-main',
    });
    expect(resume?.ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const diagnostic = await plugin.controlRuntime?.('test', {
      channel: 'default',
      transport: 'http',
      destinationId: 'remote-main',
    });
    expect(diagnostic?.ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    await plugin.onDestroy?.();
    vi.unstubAllGlobals();
  });

  it('supports configurable buffered-http sinks with vendor profiles and sink runtime controls', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    registerLoggingVendorProfile({
      type: 'splunk-hec',
      buildPayload({ event, config }) {
        return {
          event: event.shaped,
          source: typeof config.source === 'string' ? config.source : 'plugcore',
        };
      },
    });

    expect(listLoggingSinkTypes().builtIn).toContain('buffered-http');
    expect(listLoggingVendorProfileTypes().custom).toContain('splunk-hec');

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        sinks: [
          {
            id: 'splunk-main',
            type: 'buffered-http',
            profile: 'splunk-hec',
            config: {
              url: 'https://logs.example.com/services/collector/event',
              profileConfig: {
                source: 'orders-api',
              },
            },
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    });

    const pause = await plugin.controlRuntime?.('pause', {
      channel: 'default',
      sinkId: 'splunk-main',
    });
    expect(pause).toEqual(expect.objectContaining({
      ok: true,
      action: 'pause',
      channel: 'default',
      sinkId: 'splunk-main',
    }));

    const { ctx } = createMockContext();
    await plugin.onResponse!(ctx);

    const pausedRuntime = plugin.getRuntimeState?.();
    expect(pausedRuntime?.sinkRegistry.builtIn).toContain('buffered-http');
    expect(pausedRuntime?.vendorProfileRegistry.custom).toContain('splunk-hec');
    expect(pausedRuntime?.channels.default.remote.sinks).toEqual([
      expect.objectContaining({
        id: 'splunk-main',
        type: 'buffered-http',
        profile: 'splunk-hec',
        destinations: [expect.objectContaining({
          id: 'splunk-main',
          paused: true,
          queueSize: 1,
          health: 'paused',
        })],
      }),
    ]);

    const resume = await plugin.controlRuntime?.('resume', {
      channel: 'default',
      sinkId: 'splunk-main',
    });
    expect(resume?.ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(options.body as string);
    expect(payload[0]).toEqual({
      event: expect.objectContaining({
        msg: 'response sent',
        eventType: 'http.response',
      }),
      source: 'orders-api',
    });

    const diagnostic = await plugin.controlRuntime?.('test', {
      channel: 'default',
      sinkId: 'splunk-main',
    });
    expect(diagnostic?.ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    const updatedRuntime = plugin.getRuntimeState?.();
    expect(updatedRuntime?.channels.default.remote.sinks[0].supportedActions).toEqual(
      expect.arrayContaining(['pause', 'resume', 'flush', 'test']),
    );

    await plugin.onDestroy?.();
    vi.unstubAllGlobals();
    unregisterLoggingVendorProfile('splunk-hec');
  });
});
