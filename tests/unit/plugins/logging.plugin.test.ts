import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import pino from 'pino';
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
  registerLoggingSink,
  resetLoggingSinkRegistry,
  resetLoggingVendorProfileRegistry,
  resetLoggingProcessorRegistry,
  setAuditEnabled,
  setAuditFields,
  setLogFields,
  shouldBufferRequestBody,
  unregisterLoggingVendorProfile,
  unregisterLoggingProcessor,
  validateLoggingConfig,
} from '../../../src/plugins/logging.plugin.js';
import type { PlugContext, PlugRequest, PlugResponse } from '../../../src/core/context.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RuntimeState = Record<string, any>;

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

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'plugcore-plugin-spillover-'));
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

  it('resolves reusable redaction and masking profiles with provenance', () => {
    const policy = normalizeConfig({
      templates: {
        redactionProfiles: {
          serviceSafe: {
            baseProfile: 'strict',
            headers: ['authorization', 'x-internal-token'],
            queryParams: ['token', 'email'],
            bodyFields: ['password', 'ssn'],
          },
        },
        maskingProfiles: {
          piiDefault: {
            enabled: true,
            builtinPatterns: ['email', { name: 'creditCard', mode: 'partial' }],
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
    });

    expect(policy.redaction.profile).toBe('strict');
    expect(policy.redaction.template).toBe('serviceSafe');
    expect(policy.redaction.headers).toEqual(['authorization', 'x-internal-token']);
    expect(policy.redaction.queryParams).toEqual(['token', 'email']);
    expect(policy.redaction.bodyFields).toEqual(['password', 'ssn']);
    expect(policy.redaction.maskingTemplate).toBe('piiDefault');
    expect(policy.redaction.masking).toEqual(expect.objectContaining({
      enabled: true,
      builtinPatterns: ['email', { name: 'creditCard', mode: 'partial' }],
      maskFields: ['customerEmail'],
    }));
  });

  it('surfaces active privacy profile provenance in runtime state', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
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
    });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.channels.default.privacy).toEqual(expect.objectContaining({
      redaction: expect.objectContaining({
        profile: 'strict',
        template: 'serviceSafe',
        headers: ['authorization'],
        bodyFields: ['password'],
      }),
      masking: expect.objectContaining({
        enabled: true,
        template: 'piiDefault',
        maskFields: ['customerEmail'],
      }),
    }));

    await plugin.onDestroy?.();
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

  it('fails initialization when a dedicated logging transport cannot be created', async () => {
    const plugin = createLoggingPlugin();
    vi.spyOn(pino, 'transport').mockImplementation(() => {
      throw new Error('missing transport');
    });

    await expect(plugin.onInit?.({ preset: 'dev' })).rejects.toThrow(
      'default logging transport creation failed: missing transport',
    );
  });

  it('rejects request-scoped output overrides that would change runtime topology', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({});

    const { ctx, logger } = createMockContext();
    ctx.state.set('_pluginConfig.logging', {
      outputs: {
        stdout: {
          format: 'pretty',
        },
      },
    });

    await expect(plugin.onResponse?.(ctx)).rejects.toThrow(
      'Request-scoped logging overrides cannot change runtime-compiled outputs or delivery settings',
    );
    expect(logger.info).not.toHaveBeenCalled();

    await plugin.onDestroy?.();
  });

  it('rejects request-scoped presets that would switch the local logger mode', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({});

    const { ctx } = createMockContext();
    ctx.state.set('_pluginConfig.logging', {
      preset: 'dev',
    });

    await expect(plugin.onResponse?.(ctx)).rejects.toThrow(
      'default local logger mode would change from shared-request-logger to dedicated',
    );

    await plugin.onDestroy?.();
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

  it('resolves destination templates, shared remote defaults, and delivery templates', () => {
    const policy = normalizeConfig({
      remoteDefaults: {
        http: {
          timeoutMs: 4000,
          compression: 'gzip',
          headers: {
            'x-default-header': 'default',
          },
          tls: {
            verify: false,
            ca: 'SHARED CA DATA',
          },
        },
        otlp: {
          timeoutMs: 6000,
          tls: {
            verify: false,
          },
        },
        sinks: {
          'buffered-http': {
            profile: 'splunk-hec',
            config: {
              tls: {
                ca: 'SINK CA DATA',
              },
            },
          },
        },
      },
      templates: {
        delivery: {
          buffered: {
            batch: {
              maxItems: 25,
            },
          },
        },
        outputs: {
          http: {
            datadogShared: {
              profile: 'datadog',
              url: 'https://logs.example.com/api/v2/logs',
              datadog: {
                apiKey: 'dd-template-key',
              },
              profileConfig: {
                source: 'plugcore',
              },
              tls: {
                serverName: 'collector.internal',
              },
            },
          },
          otlp: {
            collectorShared: {
              url: 'https://collector.example.com/v1/logs',
              resourceAttributes: {
                'service.namespace': 'platform',
              },
              tls: {
                serverName: 'collector.internal',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              type: 'buffered-http',
              config: {
                url: 'https://logs.example.com/services/collector/event',
                auth: {
                  type: 'header',
                  header: 'authorization',
                  scheme: 'Splunk',
                  value: 'sink-secret',
                },
                tls: {
                  serverName: 'collector.internal',
                },
              },
            },
          },
        },
      },
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            template: 'datadogShared',
            profileConfig: {
              service: 'orders-api',
            },
            tls: {
              cert: 'CLIENT CERT DATA',
              key: 'CLIENT KEY DATA',
            },
          },
        ],
        otlp: [
          {
            id: 'collector-main',
            template: 'collectorShared',
            tls: {
              ca: 'OTLP CA DATA',
            },
          },
        ],
        sinks: [
          {
            id: 'splunk-main',
            template: 'splunkBuffered',
          },
        ],
      },
      delivery: {
        template: 'buffered',
        batch: {
          maxBytes: 2048,
        },
      },
    });

    expect(policy.deliveryTemplate).toBe('buffered');
    expect(policy.delivery.batch.maxItems).toBe(25);
    expect(policy.delivery.batch.maxBytes).toBe(2048);
    expect(policy.outputs.http?.[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      template: 'datadogShared',
      timeoutMs: 4000,
      compression: 'gzip',
      profileConfig: {
        source: 'plugcore',
        service: 'orders-api',
      },
      __resolvedFrom: {
        template: 'datadogShared',
        defaultsApplied: true,
      },
      headers: {
        'x-default-header': 'default',
      },
      tls: {
        verify: false,
        ca: 'SHARED CA DATA',
        serverName: 'collector.internal',
        cert: 'CLIENT CERT DATA',
        key: 'CLIENT KEY DATA',
      },
    }));
    expect(policy.outputs.otlp?.[0]).toEqual(expect.objectContaining({
      id: 'collector-main',
      template: 'collectorShared',
      timeoutMs: 6000,
      resourceAttributes: {
        'service.namespace': 'platform',
      },
      __resolvedFrom: {
        template: 'collectorShared',
        defaultsApplied: true,
      },
      tls: {
        verify: false,
        serverName: 'collector.internal',
        ca: 'OTLP CA DATA',
      },
    }));
    expect(policy.outputs.sinks?.[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      template: 'splunkBuffered',
      type: 'buffered-http',
      profile: 'splunk-hec',
      config: {
        url: 'https://logs.example.com/services/collector/event',
        auth: {
          type: 'header',
          header: 'authorization',
          scheme: 'Splunk',
          value: 'sink-secret',
        },
        tls: {
          ca: 'SINK CA DATA',
          serverName: 'collector.internal',
        },
      },
      __resolvedFrom: {
        template: 'splunkBuffered',
        defaultsApplied: true,
      },
    }));
  });

  it('accepts registered custom HTTP vendor profiles during validation', () => {
    registerLoggingVendorProfile({
      type: 'partner-http',
      buildPayload({ event }) {
        return event.shaped;
      },
    });

    expect(() => validateLoggingConfig({
      outputs: {
        http: [
          {
            profile: 'partner-http',
            url: 'https://logs.example.com/intake',
            profileConfig: {
              dataset: 'edge',
            },
          },
        ],
      },
    })).not.toThrow();
  });

  it('redacts transport secrets in the public config view', () => {
    const plugin = createLoggingPlugin();

    const publicConfig = plugin.getPublicConfig?.({
      remoteDefaults: {
        http: {
          headers: {
            authorization: 'Bearer remote-default-secret',
          },
          auth: {
            type: 'bearer',
            token: 'remote-default-token',
          },
          tls: {
            ca: 'remote-default-ca',
            cert: 'remote-default-cert',
            key: 'remote-default-key',
            passphrase: 'remote-default-passphrase',
          },
        },
        sinks: {
          'buffered-http': {
            config: {
              auth: {
                type: 'header',
                header: 'x-api-key',
                value: 'sink-default-token',
              },
              tls: {
                ca: 'sink-default-ca',
              },
            },
          },
        },
      },
      templates: {
        outputs: {
          http: {
            datadogShared: {
              datadog: {
                apiKey: 'dd-template-secret',
              },
              tls: {
                cert: 'template-cert',
                key: 'template-key',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              config: {
                headers: {
                  authorization: 'Splunk template-secret',
                },
                tls: {
                  passphrase: 'template-passphrase',
                },
              },
            },
          },
        },
      },
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
            headers: {
              authorization: 'Bearer raw-secret',
              'x-request-id': 'safe-header',
            },
            auth: {
              type: 'header',
              header: 'x-api-key',
              value: 'inline-api-key',
            },
            tls: {
              ca: 'inline-ca',
              cert: 'inline-cert',
              key: 'inline-key',
              passphrase: 'inline-passphrase',
            },
            datadog: {
              apiKey: 'dd-inline-secret',
            },
          },
        ],
        otlp: [
          {
            url: 'https://collector.example.com/v1/logs',
            auth: {
              type: 'basic',
              username: 'inline-user',
              password: 'inline-password',
            },
            tls: {
              ca: 'otlp-inline-ca',
            },
          },
        ],
        sinks: [
          {
            id: 'sink-main',
            type: 'buffered-http',
            config: {
              url: 'https://logs.example.com/services/collector/event',
              headers: {
                authorization: 'Splunk raw-secret',
              },
              auth: {
                type: 'bearer',
                token: 'sink-secret',
              },
              tls: {
                cert: 'sink-inline-cert',
                key: 'sink-inline-key',
              },
            },
          },
        ],
      },
    });

    expect(publicConfig).toMatchObject({
      remoteDefaults: {
        http: {
          headers: {
            authorization: '[REDACTED]',
          },
          auth: {
            type: 'bearer',
            token: '[REDACTED]',
          },
          tls: {
            ca: '[REDACTED]',
            cert: '[REDACTED]',
            key: '[REDACTED]',
            passphrase: '[REDACTED]',
          },
        },
        sinks: {
          'buffered-http': {
            config: {
              auth: {
                type: 'header',
                header: 'x-api-key',
                value: '[REDACTED]',
              },
              tls: {
                ca: '[REDACTED]',
              },
            },
          },
        },
      },
      templates: {
        outputs: {
          http: {
            datadogShared: {
              datadog: {
                apiKey: '[REDACTED]',
              },
              tls: {
                cert: '[REDACTED]',
                key: '[REDACTED]',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              config: {
                headers: {
                  authorization: '[REDACTED]',
                },
                tls: {
                  passphrase: '[REDACTED]',
                },
              },
            },
          },
        },
      },
      outputs: {
        http: [
          {
            headers: {
              authorization: '[REDACTED]',
              'x-request-id': 'safe-header',
            },
            auth: {
              type: 'header',
              header: 'x-api-key',
              value: '[REDACTED]',
            },
            tls: {
              ca: '[REDACTED]',
              cert: '[REDACTED]',
              key: '[REDACTED]',
              passphrase: '[REDACTED]',
            },
            datadog: {
              apiKey: '[REDACTED]',
            },
          },
        ],
        otlp: [
          {
            auth: {
              type: 'basic',
              username: '[REDACTED]',
              password: '[REDACTED]',
            },
            tls: {
              ca: '[REDACTED]',
            },
          },
        ],
        sinks: [
          {
            config: {
              headers: {
                authorization: '[REDACTED]',
              },
              auth: {
                type: 'bearer',
                token: '[REDACTED]',
              },
              tls: {
                cert: '[REDACTED]',
                key: '[REDACTED]',
              },
            },
          },
        ],
      },
    });
  });

  it('emits an omission marker when request body capture is skipped for oversized payloads', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
      preset: 'service',
      capture: {
        request: { enabled: true, body: true },
      },
    });

    const { ctx, logger } = createMockContext({ body: null });
    ctx.state.set('_logging.requestBodyOmitted', {
      kind: 'too-large',
      bytes: 128,
      maxBytes: 32,
    });

    await plugin.onRequest?.(ctx);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      requestBody: '<omitted, declared content-length 128 exceeds capture limit 32 bytes>',
    }));
  });

  it('emits an omission marker when streamed response capture exceeds the limit', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({
      preset: 'service',
      capture: {
        response: { enabled: true, body: true },
      },
    });

    const { ctx, logger } = createMockContext();
    ctx.response.body = null;
    ctx.state.set('_logging.responseBodyOmitted', {
      kind: 'too-large',
      bytes: 128,
      maxBytes: 32,
      source: 'capture-limit',
    });

    await plugin.onResponse?.(ctx);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      responseBody: '<omitted, streamed response body exceeded capture limit 32 bytes after 128 bytes>',
    }));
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

  it('resolves enrichment profiles and processor templates for default and audit channels', () => {
    const policy = normalizeConfig({
      templates: {
        enrichmentProfiles: {
          serviceShared: {
            staticFields: {
              team: 'platform',
              'deployment.tier': 'production',
            },
            processors: [
              {
                template: 'tenant-context',
              },
            ],
          },
          auditShared: {
            staticFields: {
              auditDomain: 'orders',
            },
          },
        },
        processors: {
          'tenant-context': [
            {
              type: 'query-enricher',
              config: {
                mappings: [
                  { from: 'tenant', to: 'tenant.id', transforms: ['trim', 'lowercase'] },
                ],
              },
            },
          ],
          'audit-context': [
            {
              type: 'request-enricher',
              config: {
                mappings: [
                  { from: 'path', to: 'audit.route.path' },
                ],
              },
            },
          ],
        },
      },
      enrichment: {
        profiles: ['serviceShared'],
        staticFields: {
          region: 'us-east-1',
        },
      },
      processors: [
        {
          id: 'status-code',
          type: 'field-map',
          config: {
            mappings: [
              { from: 'statusCode', to: 'http.status.code', default: 200 },
            ],
          },
        },
      ],
      audit: {
        enabled: true,
        enrichment: {
          profiles: ['auditShared'],
        },
        processors: [
          {
            template: 'audit-context',
          },
        ],
      },
    });

    expect(policy.enrichmentProfiles).toEqual(['serviceShared']);
    expect(policy.processorTemplates).toEqual(['tenant-context']);
    expect(policy.staticFields).toEqual({
      team: 'platform',
      'deployment.tier': 'production',
      region: 'us-east-1',
    });
    expect(policy.processors).toEqual([
      expect.objectContaining({
        type: 'query-enricher',
        __resolvedFrom: {
          enrichmentProfile: 'serviceShared',
          templateChain: ['tenant-context'],
        },
      }),
      expect.objectContaining({
        id: 'status-code',
        type: 'field-map',
      }),
    ]);
    expect(policy.audit.enrichmentProfiles).toEqual(['auditShared']);
    expect(policy.audit.processorTemplates).toEqual(['audit-context']);
    expect(policy.audit.staticFields).toEqual({
      auditDomain: 'orders',
      region: 'us-east-1',
    });
    expect(policy.audit.processors).toEqual([
      expect.objectContaining({
        type: 'request-enricher',
        __resolvedFrom: {
          templateChain: ['audit-context'],
        },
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

  it('rejects enrichment fields that collide with canonical log fields', () => {
    const { ctx } = createMockContext();

    expect(() => setLogFields(ctx, { requestId: 'shadowed' })).toThrow('reserved canonical log field');
    expect(() => setAuditFields(ctx, { serviceName: 'fake' })).toThrow('reserved canonical log field');
  });

  it('rejects static fields that collide with canonical log fields', () => {
    expect(() => validateLoggingConfig({
      enrichment: {
        staticFields: {
          requestId: 'shadowed',
        },
      },
    })).toThrow('reserved canonical log field');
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

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(listLoggingProcessorTypes().custom).toContain('route-marker');
    expect(runtime?.processorRegistry).toEqual(expect.objectContaining({
      builtIn: expect.arrayContaining([
        'datadog-log-correlation',
        'field-map',
        'header-enricher',
        'query-enricher',
        'request-enricher',
        'state-enricher',
      ]),
      custom: ['route-marker'],
    }));
    expect(runtime?.channels.default.processors).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'tenant-header', type: 'header-enricher' }),
      expect.objectContaining({ id: 'route-marker', type: 'route-marker' }),
    ]));

    await plugin.onDestroy?.();
    unregisterLoggingProcessor('route-marker');
  });

  it('applies enrichment profiles and processor templates before emission and exposes enrichment runtime state', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: {
          enabled: true,
          format: 'json',
        },
      },
      templates: {
        enrichmentProfiles: {
          serviceShared: {
            staticFields: {
              team: 'platform',
              'deployment.tier': 'production',
            },
            processors: [
              {
                template: 'shared-context',
              },
            ],
          },
        },
        processors: {
          'shared-context': [
            {
              type: 'query-enricher',
              config: {
                mappings: [
                  { from: 'tenant', to: 'tenant.id', transforms: ['trim', 'lowercase'] },
                ],
              },
            },
            {
              type: 'request-enricher',
              config: {
                mappings: [
                  { from: 'method', to: 'request.method.upper', transforms: ['uppercase'] },
                ],
              },
            },
            {
              type: 'state-enricher',
              config: {
                mappings: [
                  { from: '_tenant.meta.priority', to: 'tenant.priority', transforms: ['number'] },
                ],
              },
            },
          ],
        },
      },
      enrichment: {
        profiles: ['serviceShared'],
        staticFields: {
          region: 'us-east-1',
        },
      },
    });

    const { ctx, logger } = createMockContext();
    ctx.request.query = {
      tenant: '  ACME  ',
    };
    ctx.state.set('_tenant', {
      meta: {
        priority: '4',
      },
    });

    await plugin.onResponse!(ctx);

    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      team: 'platform',
      'deployment.tier': 'production',
      region: 'us-east-1',
      'tenant.id': 'acme',
      'request.method.upper': 'POST',
      'tenant.priority': 4,
    }));

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime?.channels.default.enrichment).toEqual({
      profiles: ['serviceShared'],
      processorTemplates: ['shared-context'],
      staticFields: {
        team: 'platform',
        'deployment.tier': 'production',
        region: 'us-east-1',
      },
    });
    expect(runtime?.channels.default.processors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        type: 'query-enricher',
        resolvedFrom: {
          enrichmentProfile: 'serviceShared',
          templateChain: ['shared-context'],
        },
      }),
      expect.objectContaining({
        type: 'request-enricher',
        resolvedFrom: {
          enrichmentProfile: 'serviceShared',
          templateChain: ['shared-context'],
        },
      }),
    ]));

    await plugin.onDestroy?.();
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

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      sentEvents: 1,
    }));
    expect(runtime?.channels.default.remote.http.supportedActions).toEqual(
      expect.arrayContaining(['pause', 'resume', 'flush', 'replay', 'purge', 'test']),
    );
    expect(runtime?.channels.default.remote.otlp).toEqual(expect.objectContaining({
      destinations: [],
      supportedActions: expect.arrayContaining(['pause', 'resume', 'flush', 'replay', 'purge', 'test']),
    }));

    await plugin.onDestroy?.();
    vi.unstubAllGlobals();
  });

  it('exposes resolved template/default metadata in runtime state', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            template: 'datadogShared',
          },
        ],
        otlp: [
          {
            id: 'collector-main',
            template: 'collectorShared',
          },
        ],
        sinks: [
          {
            id: 'splunk-main',
            template: 'splunkBuffered',
          },
        ],
      },
      remoteDefaults: {
        http: {
          timeoutMs: 4000,
          headers: {
            'x-default-header': 'default',
          },
          tls: {
            verify: false,
            ca: 'HTTP CA DATA',
            serverName: 'collector.internal',
          },
        },
        otlp: {
          timeoutMs: 6000,
          headers: {
            'x-tenant': 'platform',
          },
          tls: {
            verify: false,
            ca: 'OTLP CA DATA',
            serverName: 'collector.internal',
          },
        },
        sinks: {
          'buffered-http': {
            profile: 'splunk-hec',
            config: {
              tls: {
                verify: false,
                ca: 'SINK CA DATA',
              },
            },
          },
        },
      },
      templates: {
        delivery: {
          buffered: {
            batch: {
              maxItems: 25,
            },
          },
        },
        outputs: {
          http: {
            datadogShared: {
              profile: 'datadog',
              url: 'https://logs.example.com/api/v2/logs',
              datadog: {
                apiKey: 'dd-template-key',
              },
              profileConfig: {
                source: 'plugcore',
              },
              tls: {
                cert: 'HTTP CLIENT CERT',
                key: 'HTTP CLIENT KEY',
              },
            },
          },
          otlp: {
            collectorShared: {
              url: 'https://collector.example.com/v1/logs',
              resourceAttributes: {
                'service.namespace': 'platform',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              type: 'buffered-http',
              config: {
                url: 'https://logs.example.com/services/collector/event',
                auth: {
                  type: 'header',
                  header: 'authorization',
                  scheme: 'Splunk',
                  value: 'sink-secret',
                },
                tls: {
                  cert: 'SINK CLIENT CERT',
                  key: 'SINK CLIENT KEY',
                  serverName: 'sink.internal',
                },
              },
            },
          },
        },
      },
      delivery: {
        template: 'buffered',
      },
    });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime?.channels.default.delivery).toEqual(expect.objectContaining({
      template: 'buffered',
      batch: expect.objectContaining({
        maxItems: 25,
      }),
    }));
    expect(runtime?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      tls: {
        verify: false,
        serverName: 'collector.internal',
        customCa: true,
        mtls: true,
        sources: {
          ca: 'inline',
          cert: 'inline',
          key: 'inline',
        },
      },
      template: 'datadogShared',
      defaultsApplied: true,
      resolvedConfig: expect.objectContaining({
        timeoutMs: 4000,
        profileConfig: expect.objectContaining({
          source: 'plugcore',
        }),
        headers: {
          'x-default-header': 'default',
          'dd-api-key': '[REDACTED]',
        },
      }),
    }));
    expect(runtime?.channels.default.remote.otlp.destinations[0]).toEqual(expect.objectContaining({
      id: 'collector-main',
      tls: {
        verify: false,
        serverName: 'collector.internal',
        customCa: true,
        mtls: false,
        sources: {
          ca: 'inline',
        },
      },
      template: 'collectorShared',
      defaultsApplied: true,
      resolvedConfig: expect.objectContaining({
        timeoutMs: 6000,
        headers: {
          'x-tenant': 'platform',
        },
        resourceAttributes: {
          'service.namespace': 'platform',
        },
      }),
    }));
    expect(runtime?.channels.default.remote.sinks[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      template: 'splunkBuffered',
      defaultsApplied: true,
      destinations: [
        expect.objectContaining({
          tls: {
            verify: false,
            serverName: 'sink.internal',
            customCa: true,
            mtls: true,
            sources: {
              ca: 'inline',
              cert: 'inline',
              key: 'inline',
            },
          },
        }),
      ],
    }));

    await plugin.onDestroy?.();
  });

  it('surfaces secret reference posture for destinations and reusable config in runtime state', async () => {
    delete process.env.MISSING_HTTP_TOKEN;
    delete process.env.MISSING_DEFAULT_TOKEN;
    delete process.env.MISSING_TEMPLATE_TOKEN;

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
            auth: {
              type: 'bearer',
              tokenEnv: 'MISSING_HTTP_TOKEN',
            },
          },
        ],
      },
      remoteDefaults: {
        http: {
          auth: {
            type: 'bearer',
            tokenEnv: 'MISSING_DEFAULT_TOKEN',
          },
        },
      },
      templates: {
        outputs: {
          http: {
            sharedTemplate: {
              url: 'https://logs.example.com/intake',
              auth: {
                type: 'bearer',
                tokenEnv: 'MISSING_TEMPLATE_TOKEN',
              },
            },
          },
        },
      },
    });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      health: 'degraded',
      secretPosture: expect.objectContaining({
        status: 'degraded',
        ready: false,
        issueCount: 1,
      }),
    }));
    expect(runtime.secretReferenceHealth).toMatchObject({
      summary: expect.objectContaining({
        status: 'degraded',
        totalEntries: 4,
        degradedEntries: 4,
      }),
      reusable: expect.objectContaining({
        remoteDefaults: expect.objectContaining({
          http: expect.objectContaining({
            ready: false,
            components: expect.arrayContaining([
              expect.objectContaining({
                component: 'auth',
              }),
            ]),
          }),
        }),
        templates: expect.objectContaining({
          outputs: expect.objectContaining({
            http: expect.objectContaining({
              sharedTemplate: expect.objectContaining({
                ready: false,
                components: expect.arrayContaining([
                  expect.objectContaining({
                    component: 'auth',
                  }),
                ]),
              }),
            }),
          }),
        }),
      }),
    });

    await plugin.onDestroy?.();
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

    const pausedRuntime = plugin.getRuntimeState?.() as RuntimeState;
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

  it('exposes spillover runtime state and supports replay and purge controls', async () => {
    const spilloverPath = createTempDir();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const plugin = createLoggingPlugin();

    try {
      fetchMock.mockResolvedValueOnce(new Response('collector down', { status: 503 }));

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
            flushIntervalMs: 60_000,
          },
          retry: {
            maxAttempts: 1,
            initialDelayMs: 1,
            maxDelayMs: 1,
          },
          spillover: {
            enabled: true,
            path: spilloverPath,
            maxItems: 10,
            maxBytes: 1_000_000,
          },
        },
      });

      const { ctx } = createMockContext();
      await plugin.onResponse!(ctx);

      await expect.poll(() => (plugin.getRuntimeState?.() as RuntimeState)?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
        id: 'remote-main',
        spillover: expect.objectContaining({
          enabled: true,
          storedItems: 1,
          spooledEvents: 1,
        }),
      }));

      const runtime = plugin.getRuntimeState?.() as RuntimeState;
      expect(runtime?.channels.default.delivery).toEqual(expect.objectContaining({
        spillover: expect.objectContaining({
          enabled: true,
          path: spilloverPath,
        }),
      }));
      expect(runtime?.channels.default.remote.summary).toEqual(expect.objectContaining({
        totalSpooledItems: 1,
        pressurePolicy: expect.objectContaining({
          queueFullBehavior: 'spill-then-drop',
        }),
      }));
      expect(runtime?.spilloverOperations).toEqual(expect.objectContaining({
        summary: expect.objectContaining({
          status: 'backlogged',
          totalSpooledItems: 1,
          backloggedDestinations: 1,
        }),
        channels: expect.objectContaining({
          default: expect.objectContaining({
            queueFullBehavior: 'spill-then-drop',
            transports: expect.objectContaining({
              http: expect.objectContaining({
                backloggedDestinations: 1,
                destinations: expect.arrayContaining([
                  expect.objectContaining({
                    id: 'remote-main',
                    status: 'backlogged',
                    actions: expect.objectContaining({
                      canReplay: true,
                      canPurge: true,
                      requiresPurgeConfirmation: true,
                    }),
                    spillover: expect.objectContaining({
                      path: expect.stringContaining('remote-main'),
                      scope: expect.objectContaining({
                        channel: 'default',
                        transport: 'http',
                        destinationId: 'remote-main',
                      }),
                      oldestStoredAt: expect.any(String),
                      newestStoredAt: expect.any(String),
                      remainingItems: 9,
                      purgeOnStartup: false,
                    }),
                  }),
                ]),
              }),
            }),
          }),
        }),
      }));
      expect(runtime?.channels.default.remote.http.supportedActions).toEqual(
        expect.arrayContaining(['pause', 'resume', 'flush', 'replay', 'purge', 'test']),
      );

      await expect(plugin.controlRuntime?.('purge', {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      })).rejects.toThrow('confirmPurge=true');

      const purge = await plugin.controlRuntime?.('purge', {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
        confirmPurge: true,
      });
      expect(purge).toEqual(expect.objectContaining({
        ok: true,
        action: 'purge',
        transport: 'http',
      }));
      expect((plugin.getRuntimeState?.() as RuntimeState)?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
        spillover: expect.objectContaining({
          storedItems: 0,
          purgedEvents: 1,
        }),
      }));

      fetchMock.mockResolvedValueOnce(new Response('collector still down', { status: 503 }));

      const { ctx: retryCtx } = createMockContext({
        id: 'req-replay',
        correlationId: 'corr-replay',
      });
      await plugin.onResponse!(retryCtx);

      await expect.poll(() => (plugin.getRuntimeState?.() as RuntimeState)?.channels.default.remote.http.destinations[0].spillover.storedItems).toBe(1);

      fetchMock.mockResolvedValueOnce(new Response('{}', { status: 202 }));

      const replay = await plugin.controlRuntime?.('replay', {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      });
      expect(replay).toEqual(expect.objectContaining({
        ok: true,
        action: 'replay',
        transport: 'http',
      }));

      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(3);
      });

      expect((plugin.getRuntimeState?.() as RuntimeState)?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
        sentEvents: 1,
        spillover: expect.objectContaining({
          storedItems: 0,
          replayedEvents: 1,
        }),
      }));
    } finally {
      await plugin.onDestroy?.();
      vi.unstubAllGlobals();
      fs.rmSync(spilloverPath, { recursive: true, force: true });
    }
  });

  it('summarizes delivery health and fail-open pressure for paused destinations', async () => {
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
        queue: {
          maxItems: 10,
          maxBytes: 10_000,
          overflow: 'block',
        },
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    });

    await plugin.controlRuntime?.('pause', {
      channel: 'default',
      transport: 'http',
      destinationId: 'remote-main',
    });

    const { ctx } = createMockContext();
    await plugin.onResponse!(ctx);

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime?.deliveryHealth).toEqual(expect.objectContaining({
      overallHealth: 'paused',
      pressure: 'saturated',
      channels: expect.objectContaining({
        default: expect.objectContaining({
          overallHealth: 'paused',
          pressure: 'saturated',
          totalDestinations: 1,
          totalQueueSize: 1,
          pressurePolicy: expect.objectContaining({
            overflow: 'block',
            requestPathBehavior: 'bounded-block',
            blockTimeoutMs: 250,
            queueFullBehavior: 'flush-then-drop',
          }),
          transports: expect.objectContaining({
            http: expect.objectContaining({
              overallHealth: 'paused',
              pressure: 'saturated',
              pausedDestinations: 1,
              destinations: [
                expect.objectContaining({
                  id: 'remote-main',
                  pressure: 'saturated',
                  queueSize: 1,
                }),
              ],
            }),
          }),
        }),
      }),
    }));
    expect(runtime?.channels.default.remote.summary).toEqual(expect.objectContaining({
      overallHealth: 'paused',
      pressure: 'saturated',
      pressurePolicy: expect.objectContaining({
        overflow: 'block',
        requestPathBehavior: 'bounded-block',
        blockTimeoutMs: 250,
        queueFullBehavior: 'flush-then-drop',
      }),
    }));

    await plugin.onDestroy?.();
    vi.unstubAllGlobals();
  });

  it('supports configurable buffered-http sinks with vendor profiles and sink runtime controls', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    registerLoggingVendorProfile({
      type: 'splunk-hec-custom',
      buildPayload({ event, config }) {
        return {
          event: event.shaped,
          source: typeof config.source === 'string' ? config.source : 'plugcore',
        };
      },
    });

    expect(listLoggingSinkTypes().builtIn).toContain('buffered-http');
    expect(listLoggingVendorProfileTypes().custom).toContain('splunk-hec-custom');

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        sinks: [
          {
            id: 'splunk-main',
            type: 'buffered-http',
            profile: 'splunk-hec-custom',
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

    const pausedRuntime = plugin.getRuntimeState?.() as RuntimeState;
    expect(pausedRuntime?.sinkRegistry.builtIn).toContain('buffered-http');
    expect(pausedRuntime?.vendorProfileRegistry.custom).toContain('splunk-hec-custom');
    expect(pausedRuntime?.channels.default.remote.sinks).toEqual([
      expect.objectContaining({
        id: 'splunk-main',
        type: 'buffered-http',
        profile: 'splunk-hec-custom',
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

    const updatedRuntime = plugin.getRuntimeState?.() as RuntimeState;
    expect(updatedRuntime?.channels.default.remote.sinks[0].supportedActions).toEqual(
      expect.arrayContaining(['pause', 'resume', 'flush', 'replay', 'purge', 'test']),
    );

    await plugin.onDestroy?.();
    vi.unstubAllGlobals();
    unregisterLoggingVendorProfile('splunk-hec-custom');
  });

  it('keeps audit emission fail-open when a default sink enqueue rejects', async () => {
    const brokenEnqueue = vi.fn().mockRejectedValue(new Error('sink exploded'));
    registerLoggingSink({
      type: 'broken-sink',
      create() {
        return {
          enqueue: brokenEnqueue,
          async control(action) {
            return { action, destinations: [] };
          },
          getRuntimeState() {
            return {
              supportedActions: ['pause', 'resume', 'flush', 'test'],
              destinations: [],
            };
          },
          async close() {},
        };
      },
    });

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        sinks: [
          {
            id: 'broken-default',
            type: 'broken-sink',
          },
        ],
      },
      audit: {
        enabled: true,
        include: {
          response: true,
        },
        outputs: {
          stdout: {
            enabled: true,
            format: 'json',
          },
          sinks: [],
        },
      },
    });

    const { ctx, logger } = createMockContext();
    await expect(plugin.onResponse!(ctx)).resolves.toBeUndefined();

    expect(brokenEnqueue).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      channel: 'audit',
      eventType: 'http.response',
    }));
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      sinkId: 'broken-default',
      channel: 'http',
      eventType: 'http.response',
      err: expect.any(Error),
    }), 'Logging sink enqueue failed');

    await plugin.onDestroy?.();
  });

  it('keeps audit emission fail-open when a default processor throws', async () => {
    const auditEnqueue = vi.fn().mockResolvedValue(undefined);
    registerLoggingProcessor({
      type: 'broken-processor',
      create() {
        return {
          process() {
            throw new Error('processor exploded');
          },
        };
      },
    });
    registerLoggingSink({
      type: 'audit-collector',
      create() {
        return {
          enqueue: auditEnqueue,
          async control(action) {
            return { action, destinations: [] };
          },
          getRuntimeState() {
            return {
              supportedActions: ['pause', 'resume', 'flush', 'test'],
              destinations: [],
            };
          },
          async close() {},
        };
      },
    });

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: true, format: 'json' },
      },
      processors: [
        {
          id: 'broken-default-processor',
          type: 'broken-processor',
        },
      ],
      audit: {
        enabled: true,
        include: {
          response: true,
        },
        processors: [],
        outputs: {
          stdout: { enabled: false },
          sinks: [
            {
              id: 'audit-collector',
              type: 'audit-collector',
            },
          ],
        },
      },
    });

    const { ctx, logger } = createMockContext();
    await expect(plugin.onResponse!(ctx)).resolves.toBeUndefined();

    expect(auditEnqueue).toHaveBeenCalledWith(expect.objectContaining({
      canonical: expect.objectContaining({
        channel: 'audit',
        eventType: 'http.response',
      }),
    }), undefined);
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      channel: 'default',
      hook: 'onResponse',
      err: expect.any(Error),
    }), 'Logging channel emission failed');

    await plugin.onDestroy?.();
    unregisterLoggingProcessor('broken-processor');
  });

  it('exposes effective sampling policy and counters in runtime state', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({
      preset: 'service',
      sampling: {
        successRate: 0.5,
        errorRate: 1.0,
        slowRequests: { thresholdMs: 3000, rate: 0.8 },
      },
    });

    // Before any requests, counters should be zero
    const runtimeBefore = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtimeBefore.channels.default.sampling).toBeDefined();
    expect(runtimeBefore.channels.default.sampling.policy).toEqual({
      successRate: 0.5,
      errorRate: 1.0,
      slowRequests: { thresholdMs: 3000, rate: 0.8, level: 'warn' },
    });
    expect(runtimeBefore.channels.default.sampling.counters).toEqual({
      totalRequests: 0,
      sampledResponses: 0,
      droppedBySuccessRate: 0,
      droppedByErrorRate: 0,
      droppedBySlowRate: 0,
    });

    // Process enough responses to ensure deterministic hashing produces both sampled and dropped
    for (let i = 0; i < 100; i++) {
      const { ctx } = createMockContext({ id: `request-uuid-${i}-${String.fromCharCode(65 + (i % 26))}` });
      await plugin.onRequest?.(ctx);
      await plugin.onResponse?.(ctx);
    }

    const runtimeAfter = plugin.getRuntimeState?.() as RuntimeState;
    const counters = runtimeAfter.channels.default.sampling.counters;
    expect(counters.totalRequests).toBe(100);
    // With successRate 0.5, deterministic hashing should produce both sampled and dropped
    expect(counters.sampledResponses + counters.droppedBySuccessRate).toBe(100);
    expect(counters.sampledResponses).toBeGreaterThan(0);
    expect(counters.droppedBySuccessRate).toBeGreaterThan(0);
    expect(counters.droppedByErrorRate).toBe(0);
    expect(counters.droppedBySlowRate).toBe(0);

    await plugin.onDestroy?.();
  });

  it('tracks error sampling counters separately', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({
      preset: 'service',
      sampling: {
        successRate: 1.0,
        errorRate: 0.5,
      },
    });

    // Send enough error requests to ensure both sampled and dropped with 0.5 rate
    for (let i = 0; i < 100; i++) {
      const { ctx } = createMockContext({ id: `error-request-uuid-${i}-${String.fromCharCode(65 + (i % 26))}` });
      ctx.response.statusCode = 400;
      await plugin.onRequest?.(ctx);
      await plugin.onResponse?.(ctx);
    }

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    const counters = runtime.channels.default.sampling.counters;
    expect(counters.totalRequests).toBe(100);
    expect(counters.sampledResponses + counters.droppedByErrorRate).toBe(100);
    expect(counters.sampledResponses).toBeGreaterThan(0);
    expect(counters.droppedByErrorRate).toBeGreaterThan(0);
    expect(counters.droppedBySuccessRate).toBe(0);

    await plugin.onDestroy?.();
  });

  it('resets sampling counters on re-init', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({ preset: 'service', sampling: { successRate: 1.0 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const before = plugin.getRuntimeState?.() as RuntimeState;
    expect(before.channels.default.sampling.counters.totalRequests).toBe(1);

    // Re-init with different sampling
    await plugin.onInit?.({ preset: 'service', sampling: { successRate: 0.5 } });

    const after = plugin.getRuntimeState?.() as RuntimeState;
    expect(after.channels.default.sampling.counters.totalRequests).toBe(0);
    expect(after.channels.default.sampling.policy.successRate).toBe(0.5);

    await plugin.onDestroy?.();
  });

  it('exposes audit channel sampling state when audit is enabled', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({
      preset: 'service',
      sampling: { successRate: 1.0 },
      audit: {
        enabled: true,
        sampling: { successRate: 0.3 },
      },
    });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.channels.audit.sampling).toBeDefined();
    expect(runtime.channels.audit.sampling.policy.successRate).toBe(0.3);

    await plugin.onDestroy?.();
  });

  /* ── Event Inspector Integration ── */

  it('exposes inspector stats in runtime state with defaults', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service' });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.inspector).toBeDefined();
    expect(runtime.inspector.enabled).toBe(true);
    expect(runtime.inspector.bufferSize).toBe(200);
    expect(runtime.inspector.currentCount).toBe(0);
    expect(runtime.inspector.totalCaptured).toBe(0);

    await plugin.onDestroy?.();
  });

  it('captures events in the inspector buffer on request/response', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.inspector.currentCount).toBeGreaterThanOrEqual(1);
    expect(runtime.inspector.totalCaptured).toBeGreaterThanOrEqual(1);

    await plugin.onDestroy?.();
  });

  it('inspector-query returns captured events', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const result = await plugin.controlRuntime?.('inspector-query', {}) as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.events.length).toBeGreaterThanOrEqual(1);
    expect(result.stats.enabled).toBe(true);

    // Events should have shaped payload
    const evt = result.events[0];
    expect(evt.seq).toBeDefined();
    expect(evt.capturedAt).toBeDefined();
    expect(evt.channel).toBeDefined();
    expect(evt.eventType).toBeDefined();
    expect(evt.event).toBeDefined();

    await plugin.onDestroy?.();
  });

  it('inspector-query supports filtering', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx: ctx1 } = createMockContext({ method: 'GET', path: '/health' });
    await plugin.onRequest?.(ctx1);
    await plugin.onResponse?.(ctx1);

    const { ctx: ctx2 } = createMockContext({ method: 'POST', path: '/api/orders' });
    await plugin.onRequest?.(ctx2);
    await plugin.onResponse?.(ctx2);

    const result = await plugin.controlRuntime?.('inspector-query', { method: 'POST' }) as RuntimeState;
    expect(result.ok).toBe(true);
    result.events.forEach((evt: RuntimeState) => {
      expect(evt.method.toUpperCase()).toBe('POST');
    });

    await plugin.onDestroy?.();
  });

  it('inspector-query supports search across recent event payloads', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx: ordersCtx } = createMockContext({ method: 'POST', path: '/api/orders?tenant=acme' });
    await plugin.onRequest?.(ordersCtx);
    await plugin.onResponse?.(ordersCtx);

    const { ctx: healthCtx } = createMockContext({ method: 'GET', path: '/health' });
    await plugin.onRequest?.(healthCtx);
    await plugin.onResponse?.(healthCtx);

    const result = await plugin.controlRuntime?.('inspector-query', { search: 'tenant=acme' }) as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.events.length).toBeGreaterThan(0);
    result.events.forEach((evt: RuntimeState) => {
      expect(JSON.stringify(evt.event).toLowerCase()).toContain('tenant=acme');
    });

    await plugin.onDestroy?.();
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
    expect(result.policy.schemaProfile).toBe('plugcore');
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

  it('inspector-clear empties the buffer', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const before = await plugin.controlRuntime?.('inspector-query', {}) as RuntimeState;
    expect(before.stats.currentCount).toBeGreaterThan(0);

    const clearResult = await plugin.controlRuntime?.('inspector-clear') as RuntimeState;
    expect(clearResult.ok).toBe(true);
    expect(clearResult.stats.currentCount).toBe(0);

    const after = await plugin.controlRuntime?.('inspector-query', {}) as RuntimeState;
    expect(after.events).toHaveLength(0);

    await plugin.onDestroy?.();
  });

  it('inspector-query returns disabled state when inspector is off', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: false } });

    const result = await plugin.controlRuntime?.('inspector-query', {}) as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.events).toHaveLength(0);
    expect(result.stats.enabled).toBe(false);

    await plugin.onDestroy?.();
  });

  it('inspector-clear returns disabled stats when inspector is off', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: false } });

    const result = await plugin.controlRuntime?.('inspector-clear') as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.stats).toEqual({
      enabled: false,
      bufferSize: 0,
      currentCount: 0,
      totalCaptured: 0,
      oldestSeq: null,
      newestSeq: null,
    });

    await plugin.onDestroy?.();
  });

  it('inspector state resets on reconfiguration', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    // Reconfigure
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 100 } });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.inspector.currentCount).toBe(0);
    expect(runtime.inspector.bufferSize).toBe(100);

    await plugin.onDestroy?.();
  });
});
