import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OtlpDeliveryManager, resolveOtlpOutputs } from '../../../../src/plugins/logging/otlp-delivery.js';
import type { CanonicalLogEvent } from '../../../../src/plugins/logging.plugin.js';

function createEvent(overrides: Partial<CanonicalLogEvent> = {}): CanonicalLogEvent {
  return {
    eventType: 'http.response',
    channel: 'http',
    outcome: 'success',
    message: 'response sent',
    level: 'info',
    timestamp: '2026-03-22T08:00:00.000Z',
    requestId: 'req-123',
    correlationId: 'corr-123',
    traceId: '0123456789abcdef0123456789abcdef',
    spanId: '0123456789abcdef',
    method: 'GET',
    path: '/orders',
    url: '/orders?page=1',
    clientIp: '127.0.0.1',
    userAgent: 'vitest',
    statusCode: 200,
    durationMs: 12.5,
    service: {
      serviceName: 'orders-api',
      serviceVersion: '1.2.3',
      environment: 'test',
      hostname: 'host-1',
    },
    ...overrides,
  };
}

describe('logging OTLP delivery manager', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves OTLP outputs with defaults', () => {
    const outputs = resolveOtlpOutputs([
      {
        url: 'http://collector:4318/v1/logs',
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      id: 'otlp-1',
      protocol: 'http/json',
      url: 'http://collector:4318/v1/logs',
      scopeName: 'plugcore.logging',
      scopeVersion: '4.0.0',
    }));
  });

  it('serializes canonical events into OTLP HTTP JSON payloads', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));

    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'http://collector:4318/v1/logs',
          resourceAttributes: {
            'service.namespace': 'platform',
          },
        },
      ],
      {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
      },
    );

    await manager.enqueue(createEvent());

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(options.headers).toEqual(expect.objectContaining({
      'content-type': 'application/json',
    }));

    const payload = JSON.parse(options.body as string);
    expect(payload.resourceLogs).toHaveLength(1);
    expect(payload.resourceLogs[0].resource.attributes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: 'service.name',
        value: { stringValue: 'orders-api' },
      }),
      expect.objectContaining({
        key: 'service.namespace',
        value: { stringValue: 'platform' },
      }),
    ]));
    expect(payload.resourceLogs[0].scopeLogs[0].logRecords[0]).toEqual(expect.objectContaining({
      severityText: 'INFO',
      traceId: '0123456789abcdef0123456789abcdef',
      spanId: '0123456789abcdef',
      body: { stringValue: 'response sent' },
    }));

    await manager.close();
  });

  it('retries retryable OTLP failures and reports runtime health', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));

    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'http://collector:4318/v1/logs',
        },
      ],
      {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 2,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    );

    await manager.enqueue(createEvent());

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'otel-main',
      sentEvents: 1,
      retriedBatches: 1,
      health: 'healthy',
    }));

    await manager.close();
  });

  it('supports pause, resume, flush, and diagnostic controls with richer runtime state', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));

    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'http://collector:4318/v1/logs',
        },
      ],
      {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    );

    const pause = await manager.control('pause', { destinationId: 'otel-main' });
    expect(pause.destinations[0]).toEqual(expect.objectContaining({
      id: 'otel-main',
      ok: true,
      changed: true,
      runtime: expect.objectContaining({
        paused: true,
        health: 'paused',
      }),
    }));

    await manager.enqueue(createEvent());

    const pausedRuntime = manager.getRuntimeState().destinations[0];
    expect(pausedRuntime.queueSize).toBe(1);
    expect(pausedRuntime.oldestQueuedAt).toBeDefined();
    expect(pausedRuntime.oldestQueuedAgeMs).toBeGreaterThanOrEqual(0);

    const diagnostic = await manager.control('test', { destinationId: 'otel-main' });
    expect(diagnostic.destinations[0].ok).toBe(true);
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, diagnosticOptions] = fetchMock.mock.calls[0] as [string, RequestInit];
    const diagnosticPayload = JSON.parse(diagnosticOptions.body as string);
    const diagnosticRecord = diagnosticPayload.resourceLogs[0].scopeLogs[0].logRecords[0];
    expect(diagnosticRecord.attributes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: 'plugcore.enrichments',
        value: expect.objectContaining({
          kvlistValue: expect.objectContaining({
            values: expect.arrayContaining([
              expect.objectContaining({
                key: 'plugcore.delivery.test',
                value: { boolValue: true },
              }),
            ]),
          }),
        }),
      }),
    ]));

    const resume = await manager.control('resume', { destinationId: 'otel-main' });
    expect(resume.destinations[0].runtime).toEqual(expect.objectContaining({
      paused: false,
    }));

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    await manager.enqueue(createEvent({ requestId: 'req-456', correlationId: 'corr-456' }));
    const flush = await manager.control('flush', { destinationId: 'otel-main' });
    expect(flush.destinations[0].ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    await manager.close();
  });

  it('tracks consecutive failures and resets OTLP health after a successful delivery', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('downstream error', { status: 500 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));

    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'http://collector:4318/v1/logs',
        },
      ],
      {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    );

    await manager.enqueue(createEvent({ requestId: 'req-fail', correlationId: 'corr-fail' }));

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'degraded',
      consecutiveFailures: 1,
      failedBatches: 1,
    }));

    await manager.enqueue(createEvent({ requestId: 'req-success', correlationId: 'corr-success' }));

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'healthy',
      consecutiveFailures: 0,
      sentEvents: 1,
    }));

    await manager.close();
  });
});
