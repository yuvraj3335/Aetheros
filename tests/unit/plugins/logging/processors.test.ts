import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import pino, { type Logger } from 'pino';
import type { PlugContext, PlugRequest, PlugResponse } from '../../../../src/core/context.js';
import type { CanonicalLogEvent } from '../../../../src/plugins/logging.plugin.js';
import { createMasker } from '../../../../src/plugins/logging/masking.js';
import {
  compileLoggingProcessors,
  describeLoggingProcessors,
  listLoggingProcessorTypes,
  registerLoggingProcessor,
  resetLoggingProcessorRegistry,
  unregisterLoggingProcessor,
} from '../../../../src/plugins/logging/processors.js';

function createMockLogger(): Logger {
  const logger: Logger = pino({ enabled: false });
  vi.spyOn(logger, 'info').mockImplementation(() => undefined);
  vi.spyOn(logger, 'debug').mockImplementation(() => undefined);
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
  vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  vi.spyOn(logger, 'flush').mockImplementation((callback?: (error?: Error) => void) => {
    callback?.();
  });
  Reflect.set(logger, 'child', vi.fn(() => logger));
  return logger;
}

function createMockContext(): PlugContext {
  const request: PlugRequest = {
    id: 'req-123',
    correlationId: 'corr-123',
    traceId: '0000000000000000000000000000000a',
    spanId: '000000000000000b',
    method: 'POST',
    url: '/orders?token=secret',
    path: '/orders',
    query: { token: 'secret' },
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer super-secret',
      'x-tenant-id': 'tenant-42',
    },
    clientIp: '127.0.0.1',
    body: Buffer.from('{"ok":true}'),
    startTime: process.hrtime.bigint(),
    timestamp: Date.now(),
  };

  const response: PlugResponse = {
    statusCode: 200,
    headers: {},
    body: null,
    sent: false,
  };

  return {
    request,
    response,
    state: new Map(),
    targetUrl: 'http://localhost:8787',
    skipProxy: false,
    error: null,
    logger: createMockLogger(),
    timing: {
      pluginDurations: new Map(),
      pluginErrors: new Set(),
      proxyDuration: 0,
      totalDuration: 0,
      requestBytes: 0,
      responseBytes: 0,
    },
    raw: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      req: {} as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      res: {} as any,
    },
  };
}

function createBaseEvent(eventType: CanonicalLogEvent['eventType'] = 'http.response'): CanonicalLogEvent {
  return {
    eventType,
    channel: 'http',
    outcome: 'success',
    message: 'response sent',
    level: 'info',
    timestamp: new Date().toISOString(),
    requestId: 'req-123',
    correlationId: 'corr-123',
    traceId: '0000000000000000000000000000000a',
    spanId: '000000000000000b',
    method: 'POST',
    path: '/orders',
    url: '/orders?token=secret',
    clientIp: '127.0.0.1',
    service: {
      serviceName: 'orders-api',
      serviceVersion: '2.3.4',
      environment: 'production',
      hostname: 'host-1',
    },
  };
}

describe('logging processors', () => {
  beforeEach(() => {
    resetLoggingProcessorRegistry();
  });

  afterEach(() => {
    resetLoggingProcessorRegistry();
  });

  it('enriches request headers and respects redaction policy', async () => {
    const [processor] = compileLoggingProcessors([
      {
        id: 'header-copy',
        type: 'header-enricher',
        config: {
          mappings: [
            { from: 'x-tenant-id', to: 'tenant.id' },
            { from: 'authorization', to: 'security.authorization' },
          ],
        },
      },
    ]);

    const result = await processor.process({
      event: createBaseEvent(),
      ctx: createMockContext(),
      channel: 'http',
      masker: null,
      redactionHeaders: ['authorization'],
      redactionQueryParams: [],
    });

    expect(result?.enrichments).toEqual({
      'tenant.id': 'tenant-42',
      'security.authorization': '[REDACTED]',
    });
  });

  it('enriches state values and applies masking when configured', async () => {
    const [processor] = compileLoggingProcessors([
      {
        type: 'state-enricher',
        config: {
          mappings: [
            { from: '_identity.subject', to: 'user.id' },
            { from: '_identity.profile', to: 'user.profile' },
          ],
        },
      },
    ]);
    const ctx = createMockContext();
    ctx.state.set('_identity.subject', 'user@example.com');
    ctx.state.set('_identity.profile', { email: 'user@example.com', role: 'admin' });
    const masker = createMasker({
      enabled: true,
      builtinPatterns: ['email'],
    });

    const result = await processor.process({
      event: createBaseEvent(),
      ctx,
      channel: 'http',
      masker,
      redactionHeaders: [],
      redactionQueryParams: [],
    });

    expect(result?.enrichments).toEqual({
      'user.id': '[MASKED]',
      'user.profile': {
        email: '[MASKED]',
        role: 'admin',
      },
    });
  });

  it('maps canonical fields into enrichment fields with defaults', async () => {
    const [processor] = compileLoggingProcessors([
      {
        type: 'field-map',
        config: {
          mappings: [
            { from: 'service.serviceName', to: 'service.name' },
            { from: 'statusCode', to: 'status.code', default: 200 },
          ],
        },
      },
    ]);

    const result = await processor.process({
      event: createBaseEvent(),
      ctx: createMockContext(),
      channel: 'http',
      masker: null,
      redactionHeaders: [],
      redactionQueryParams: [],
    });

    expect(result?.enrichments).toEqual({
      'service.name': 'orders-api',
      'status.code': 200,
    });
  });

  it('adds Datadog correlation fields and unified service tags', async () => {
    const [processor] = compileLoggingProcessors([
      {
        type: 'datadog-log-correlation',
      },
    ]);

    const result = await processor.process({
      event: createBaseEvent(),
      ctx: createMockContext(),
      channel: 'http',
      masker: null,
      redactionHeaders: [],
      redactionQueryParams: [],
    });

    expect(result?.enrichments).toEqual(expect.objectContaining({
      trace_id: '0000000000000000000000000000000a',
      span_id: '000000000000000b',
      'dd.trace_id': '10',
      'dd.span_id': '11',
      service: 'orders-api',
      env: 'production',
      version: '2.3.4',
    }));
  });

  it('supports custom processor registration and runtime description', async () => {
    registerLoggingProcessor({
      type: 'team-tag',
      create(config) {
        const field = typeof config.field === 'string' ? config.field : 'team.tag';
        const prefix = typeof config.prefix === 'string' ? config.prefix : 'ops';

        return {
          process: ({ event }) => {
            event.enrichments ??= {};
            event.enrichments[field] = `${prefix}:${event.requestId}`;
            return event;
          },
        };
      },
    });

    const processors = compileLoggingProcessors([
      {
        id: 'ops-tag',
        type: 'team-tag',
        channels: ['http'],
        events: ['http.response'],
        config: {
          field: 'team.tag',
          prefix: 'platform',
        },
      },
    ]);

    const result = await processors[0].process({
      event: createBaseEvent(),
      ctx: createMockContext(),
      channel: 'http',
      masker: null,
      redactionHeaders: [],
      redactionQueryParams: [],
    });

    expect(result?.enrichments).toEqual({
      'team.tag': 'platform:req-123',
    });
    expect(describeLoggingProcessors(processors)).toEqual([
      {
        id: 'ops-tag',
        type: 'team-tag',
        channels: ['http'],
        events: ['http.response'],
      },
    ]);
    expect(listLoggingProcessorTypes().custom).toContain('team-tag');

    unregisterLoggingProcessor('team-tag');
    expect(listLoggingProcessorTypes().custom).not.toContain('team-tag');
  });

  it('enriches query params with transforms and respects query redaction', async () => {
    const [processor] = compileLoggingProcessors([
      {
        type: 'query-enricher',
        config: {
          mappings: [
            {
              from: 'tenant',
              to: 'tenant.id',
              transforms: ['trim', 'lowercase'],
            },
            {
              from: 'attempt',
              to: 'request.attempt',
              transforms: ['number'],
            },
            {
              from: 'token',
              to: 'security.token',
            },
          ],
        },
      },
    ]);

    const ctx = createMockContext();
    ctx.request.query = {
      tenant: '  Acme-Co  ',
      attempt: '3',
      token: 'very-secret',
    };

    const result = await processor.process({
      event: createBaseEvent(),
      ctx,
      channel: 'http',
      masker: null,
      redactionHeaders: [],
      redactionQueryParams: ['token'],
    });

    expect(result?.enrichments).toEqual({
      'tenant.id': 'acme-co',
      'request.attempt': 3,
      'security.token': '[REDACTED]',
    });
  });

  it('looks up query params case-insensitively before applying redaction rules', async () => {
    const [processor] = compileLoggingProcessors([
      {
        type: 'query-enricher',
        config: {
          mappings: [
            { from: 'tenant', to: 'tenant.id', transforms: ['lowercase'] },
            { from: 'token', to: 'security.token' },
          ],
        },
      },
    ]);

    const ctx = createMockContext();
    ctx.request.query = {
      TENANT: 'ACME',
      Token: 'case-sensitive-secret',
    };

    const result = await processor.process({
      event: createBaseEvent(),
      ctx,
      channel: 'http',
      masker: null,
      redactionHeaders: [],
      redactionQueryParams: ['TOKEN'],
    });

    expect(result?.enrichments).toEqual({
      'tenant.id': 'acme',
      'security.token': '[REDACTED]',
    });
  });

  it('enriches request metadata and applies boolean defaults and state transforms', async () => {
    const [requestProcessor, stateProcessor] = compileLoggingProcessors([
      {
        type: 'request-enricher',
        config: {
          mappings: [
            { from: 'path', to: 'route.path' },
            { from: 'userAgent', to: 'client.user_agent' },
          ],
        },
      },
      {
        type: 'state-enricher',
        config: {
          mappings: [
            {
              from: '_tenant.flags.beta',
              to: 'tenant.beta',
              transforms: ['boolean'],
            },
            {
              from: '_tenant.meta.priority',
              to: 'tenant.priority',
              transforms: ['number'],
            },
            {
              from: '_tenant.region',
              to: 'tenant.region',
              default: 'unknown',
              transforms: ['uppercase'],
            },
          ],
        },
      },
    ]);

    const ctx = createMockContext();
    ctx.state.set('_tenant', {
      flags: { beta: 'yes' },
      meta: { priority: '7' },
    });

    const requestResult = await requestProcessor.process({
      event: {
        ...createBaseEvent(),
        userAgent: 'Aetheros-Test',
      },
      ctx,
      channel: 'http',
      masker: null,
      redactionHeaders: [],
      redactionQueryParams: [],
    });
    const stateResult = await stateProcessor.process({
      event: requestResult!,
      ctx,
      channel: 'http',
      masker: null,
      redactionHeaders: [],
      redactionQueryParams: [],
    });

    expect(stateResult?.enrichments).toEqual({
      'route.path': '/orders',
      'client.user_agent': 'Aetheros-Test',
      'tenant.beta': true,
      'tenant.priority': 7,
      'tenant.region': 'UNKNOWN',
    });
    expect(listLoggingProcessorTypes().builtIn).toEqual(expect.arrayContaining([
      'query-enricher',
      'request-enricher',
    ]));
  });
});
