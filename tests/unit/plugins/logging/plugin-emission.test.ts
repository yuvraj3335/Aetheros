import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createLoggingPlugin,
  listLoggingProcessorTypes,
  registerLoggingProcessor,
  setAuditEnabled,
  setAuditFields,
  setLogFields,
  unregisterLoggingProcessor,
  validateLoggingConfig,
} from '../../../../src/plugins/logging.plugin.js';
import {
  createMockContext,
  resetLoggingPluginTestState,
  type RuntimeState,
} from './plugin-test-helpers.js';

describe('logging plugin emission', () => {
  beforeEach(() => {
    resetLoggingPluginTestState();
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

    await plugin.onDestroy?.();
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

    await plugin.onDestroy?.();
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

    await plugin.onDestroy?.();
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

    await plugin.onDestroy?.();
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

    await plugin.onDestroy?.();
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

    await plugin.onDestroy?.();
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

    await plugin.onDestroy?.();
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
});
