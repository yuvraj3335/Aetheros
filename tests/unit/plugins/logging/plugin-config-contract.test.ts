import { beforeEach, describe, expect, it, vi } from 'vitest';
import pino from 'pino';
import {
  createLoggingPlugin,
  mergeLoggingConfig,
  normalizeConfig,
  registerLoggingVendorProfile,
  shouldBufferRequestBody,
  unregisterLoggingVendorProfile,
  validateLoggingConfig,
} from '../../../../src/plugins/logging.plugin.js';
import {
  createMockContext,
  resetLoggingPluginTestState,
  type RuntimeState,
} from './plugin-test-helpers.js';

describe('logging plugin config contract', () => {
  beforeEach(() => {
    resetLoggingPluginTestState();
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

  it('rejects non-finite sampling and body-capture numeric values', () => {
    expect(() => validateLoggingConfig({
      sampling: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        successRate: Number.NaN as any,
      },
    })).toThrow('sampling.successRate must be between 0 and 1');

    expect(() => validateLoggingConfig({
      capture: {
        body: {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          maxSize: Number.NaN as any,
        },
      },
    })).toThrow('capture.body.maxSize must be an integer >= 0');
  });

  it('rejects invalid inspector buffer sizes with a config error instead of crashing runtime init', async () => {
    expect(() => validateLoggingConfig({
      inspector: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        bufferSize: 12.5 as any,
      },
    })).toThrow('inspector.bufferSize must be an integer >= 1');

    const plugin = createLoggingPlugin();
    await expect(plugin.onInit?.({
      inspector: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        bufferSize: 12.5 as any,
      },
    })).rejects.toThrow('inspector.bufferSize must be an integer >= 1');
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
        shutdownFlushTimeoutMs: 7_500,
        retry: { maxAttempts: 7, maxFailures: 11 },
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
    expect(policy.delivery.shutdownFlushTimeoutMs).toBe(7_500);
    expect(policy.delivery.retry.maxAttempts).toBe(7);
    expect(policy.delivery.retry.maxFailures).toBe(11);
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
                source: 'aetheros',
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
        source: 'aetheros',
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

    unregisterLoggingVendorProfile('partner-http');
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
});
