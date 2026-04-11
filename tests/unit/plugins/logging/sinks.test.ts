import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  compileLoggingSinks,
  createBufferedHttpLoggingSink,
  describeLoggingSinks,
  registerLoggingSink,
  resetLoggingSinkRegistry,
} from '../../../../src/plugins/logging/sinks.js';
import {
  registerLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
} from '../../../../src/plugins/logging/vendor-profiles.js';

describe('logging sink registry', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    resetLoggingSinkRegistry();
    resetLoggingVendorProfileRegistry();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetLoggingSinkRegistry();
    resetLoggingVendorProfileRegistry();
  });

  it('uses registered vendor profiles with the built-in buffered-http sink helper', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    registerLoggingVendorProfile({
      type: 'splunk-hec-custom',
      buildPayload({ event, config }) {
        return {
          event: event.shaped,
          sourcetype: typeof config.sourcetype === 'string' ? config.sourcetype : 'aetheros',
        };
      },
    });

    const sink = createBufferedHttpLoggingSink({
      id: 'splunk-main',
      profile: 'splunk-hec-custom',
      url: 'https://logs.example.com/services/collector/event',
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
      },
      profileConfig: {
        sourcetype: 'json',
      },
    });

    await sink.enqueue({
      shaped: {
        msg: 'response sent',
        eventType: 'http.response',
      },
    });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(options.body as string);
    expect(payload[0]).toEqual({
      event: {
        msg: 'response sent',
        eventType: 'http.response',
      },
      sourcetype: 'json',
    });
    expect(sink.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      resolvedConfig: expect.objectContaining({
        profileConfig: {
          sourcetype: 'json',
        },
      }),
    }));

    await sink.close();
  });

  it('routes buffered-http sink events by canonical selectors and exposes routing state', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const sink = createBufferedHttpLoggingSink({
      id: 'audit-errors',
      url: 'https://logs.example.com/intake',
      routing: {
        channels: ['audit'],
        events: ['http.error'],
        outcomes: ['failure'],
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
      },
    });

    await sink.enqueue({
      shaped: { msg: 'response sent', eventType: 'http.response' },
      canonical: {
        eventType: 'http.response',
        channel: 'http',
        outcome: 'success',
        message: 'response sent',
        level: 'info',
        timestamp: '2026-03-24T10:00:00.000Z',
        requestId: 'req-123',
        correlationId: 'corr-123',
        method: 'GET',
        path: '/orders',
        url: '/orders',
        clientIp: '127.0.0.1',
        statusCode: 200,
        service: {
          serviceName: 'orders-api',
          serviceVersion: '2.3.4',
          environment: 'production',
          hostname: 'host-1',
        },
      },
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(sink.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'audit-errors',
      filteredEvents: 1,
      routing: expect.objectContaining({
        channels: ['audit'],
        events: ['http.error'],
        outcomes: ['failure'],
      }),
    }));

    await sink.enqueue({
      shaped: { msg: 'request error', eventType: 'http.error' },
      canonical: {
        eventType: 'http.error',
        channel: 'audit',
        outcome: 'failure',
        message: 'request error',
        level: 'error',
        timestamp: '2026-03-24T10:00:01.000Z',
        requestId: 'req-124',
        correlationId: 'corr-124',
        method: 'GET',
        path: '/orders',
        url: '/orders',
        clientIp: '127.0.0.1',
        statusCode: 500,
        service: {
          serviceName: 'orders-api',
          serviceVersion: '2.3.4',
          environment: 'production',
          hostname: 'host-1',
        },
        error: {
          name: 'Error',
          message: 'boom',
        },
      },
    });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    await sink.close();
  });

  it('honors per-destination routing overrides for buffered-http sinks', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const sink = createBufferedHttpLoggingSink({
      id: 'audit-errors',
      url: 'https://logs.example.com/intake',
      routing: {
        events: ['http.error'],
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
      },
    });

    await sink.enqueue(
      {
        shaped: { msg: 'request error', eventType: 'http.error' },
        canonical: {
          eventType: 'http.error',
          channel: 'audit',
          outcome: 'failure',
          message: 'request error',
          level: 'error',
          timestamp: '2026-03-24T10:00:01.000Z',
          requestId: 'req-124',
          correlationId: 'corr-124',
          method: 'GET',
          path: '/orders',
          url: '/orders',
          clientIp: '127.0.0.1',
          statusCode: 500,
          service: {
            serviceName: 'orders-api',
            serviceVersion: '2.3.4',
            environment: 'production',
            hostname: 'host-1',
          },
          error: {
            name: 'Error',
            message: 'boom',
          },
        },
      },
      {
        routingByDestinationId: {
          'audit-errors': {
            channels: [],
            events: ['http.response'],
            levels: [],
            outcomes: [],
          },
        },
      },
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(sink.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'audit-errors',
      filteredEvents: 1,
    }));

    await sink.close();
  });

  it('supports the built-in Loki profile through the buffered-http sink helper', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));

    const sink = createBufferedHttpLoggingSink({
      id: 'loki-main',
      profile: 'loki',
      url: 'https://logs.example.com/loki/api/v1/push',
      profileConfig: {
        tenantId: 'team-platform',
        lineFormat: 'message',
        labels: {
          team: 'platform',
        },
        labelFields: {
          'tenant.id': 'tenant',
        },
      },
      delivery: {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    });

    await sink.enqueue({
      shaped: {
        '@timestamp': '2026-03-24T10:00:00.000Z',
        message: 'response sent',
        'tenant.id': 'tenant-42',
      },
      canonical: {
        eventType: 'http.response',
        channel: 'http',
        outcome: 'success',
        message: 'response sent',
        level: 'info',
        timestamp: '2026-03-24T10:00:00.000Z',
        requestId: 'req-123',
        correlationId: 'corr-123',
        method: 'GET',
        path: '/orders',
        url: '/orders',
        clientIp: '127.0.0.1',
        statusCode: 200,
        service: {
          serviceName: 'orders-api',
          serviceVersion: '2.3.4',
          environment: 'production',
          hostname: 'host-1',
        },
      },
    });

    const flush = await sink.control('flush', { destinationId: 'loki-main' });
    expect(flush.destinations[0]).toEqual(expect.objectContaining({
      id: 'loki-main',
      ok: true,
    }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(options.headers).toEqual(expect.objectContaining({
      'content-type': 'application/json',
      'x-scope-orgid': 'team-platform',
    }));

    const payload = JSON.parse(options.body as string);
    expect(payload.streams).toEqual([
      expect.objectContaining({
        stream: {
          channel: 'http',
          environment: 'production',
          event: 'http.response',
          level: 'info',
          service: 'orders-api',
          team: 'platform',
          tenant: 'tenant-42',
        },
        values: [
          [
            expect.any(String),
            'response sent',
          ],
        ],
      }),
    ]);

    expect(sink.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'loki-main',
      resolvedConfig: expect.objectContaining({
        profileConfig: {
          tenantId: 'team-platform',
          lineFormat: 'message',
          includeDefaultLabels: true,
          labels: {
            team: 'platform',
          },
          labelFields: {
            'tenant.id': 'tenant',
          },
        },
      }),
    }));

    await sink.close();
  });

  it('emits diagnostic events with the shared Aetheros service version', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const sink = createBufferedHttpLoggingSink({
      id: 'generic-main',
      url: 'https://logs.example.com/intake',
      delivery: {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    });

    const diagnostic = await sink.control('test', { destinationId: 'generic-main' });
    expect(diagnostic.destinations[0]).toEqual(expect.objectContaining({
      id: 'generic-main',
      ok: true,
    }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(options.body as string);
    expect(payload[0]).toEqual(expect.objectContaining({
      eventType: 'aetheros.delivery.test',
      serviceVersion: '1.0.0',
    }));

    await sink.close();
  });

  it('passes buffered-http sink TLS config through to the shared HTTP delivery manager', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const sink = createBufferedHttpLoggingSink({
      id: 'secure-sink',
      url: 'https://logs.example.com/intake',
      tls: {
        verify: false,
        serverName: 'collector.internal',
        ca: 'CA DATA',
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
      },
    });

    await sink.enqueue({
      shaped: {
        msg: 'secure sink event',
        eventType: 'http.response',
      },
    });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit & { dispatcher?: unknown }];
    expect(options.dispatcher).toBeDefined();
    expect(sink.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'secure-sink',
      tls: {
        verify: false,
        serverName: 'collector.internal',
        customCa: true,
        mtls: false,
        sources: {
          ca: 'inline',
        },
      },
    }));

    await sink.close();
  });

  it('compiles registered custom sink definitions and exposes runtime state', async () => {
    const captured: Array<Record<string, unknown>> = [];

    registerLoggingSink({
      type: 'memory-sink',
      create({ sink }) {
        return {
          async enqueue(event) {
            captured.push(event.shaped);
          },
          async control(action) {
            return {
              action,
              destinations: [{
                id: sink.id,
                action,
                ok: true,
                changed: false,
                message: 'noop',
                runtime: {
                  acceptedEvents: captured.length,
                },
              }],
            };
          },
          getRuntimeState() {
            return {
              supportedActions: ['pause', 'resume', 'flush', 'test'],
              destinations: [{
                acceptedEvents: captured.length,
              }],
            };
          },
          async close() {},
        };
      },
    });

    const sinks = compileLoggingSinks(
      [
        {
          id: 'memory-main',
          template: 'memoryShared',
          type: 'memory-sink',
          __resolvedFrom: {
            template: 'memoryShared',
            defaultsApplied: true,
          },
        },
      ],
      'default',
      undefined,
    );

    await sinks[0].instance.enqueue({
      shaped: { msg: 'custom sink event' },
    });

    expect(captured).toEqual([{ msg: 'custom sink event' }]);
    expect(describeLoggingSinks(sinks)).toEqual([
      {
        id: 'memory-main',
        type: 'memory-sink',
        profile: undefined,
        template: 'memoryShared',
        defaultsApplied: true,
        routing: {
          channels: ['http', 'audit'],
          events: ['http.request', 'http.response', 'http.error'],
          levels: ['debug', 'info', 'warn', 'error'],
          outcomes: ['received', 'success', 'failure'],
        },
        supportedActions: ['pause', 'resume', 'flush', 'test'],
        destinations: [{ acceptedEvents: 1 }],
      },
    ]);
  });
});
