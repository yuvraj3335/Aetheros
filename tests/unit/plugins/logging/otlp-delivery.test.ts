import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OtlpDeliveryManager, resolveOtlpOutputs } from '../../../../src/plugins/logging/otlp-delivery.js';
import { normalizeDeliveryConfig } from '../../../../src/plugins/logging/http-delivery.js';
import {
  estimatePreparedOtlpExportEntryBytes,
  prepareOtlpExportEntry,
} from '../../../../src/plugins/logging/otlp-serialization.js';
import type { CanonicalLogEvent } from '../../../../src/plugins/logging.plugin.js';

interface OtlpDeliverySinkAccess {
  queue: unknown[];
  queuedBytes: number;
  flushPromise: Promise<boolean> | null;
  close(options?: { flushTimeoutMs?: number }): Promise<void>;
  persistOrDrop(entries: unknown[], reason: string): Promise<void>;
}

interface CloseOnlySink {
  close(): Promise<void>;
}

interface DispatcherAccess {
  close(): Promise<void>;
  destroy(): Promise<void>;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isOtlpDeliverySinkAccess(value: unknown): value is OtlpDeliverySinkAccess {
  return isObject(value)
    && Array.isArray(Reflect.get(value, 'queue'))
    && typeof Reflect.get(value, 'queuedBytes') === 'number'
    && (
      Reflect.get(value, 'flushPromise') === null
      || Reflect.get(value, 'flushPromise') instanceof Promise
    )
    && typeof Reflect.get(value, 'close') === 'function'
    && typeof Reflect.get(value, 'persistOrDrop') === 'function';
}

function readOtlpSink(manager: OtlpDeliveryManager): OtlpDeliverySinkAccess {
  const sinks = Reflect.get(manager, 'sinks');
  if (!Array.isArray(sinks) || sinks.length === 0 || !isOtlpDeliverySinkAccess(sinks[0])) {
    throw new Error('Expected OtlpDeliveryManager to expose at least one sink for this test');
  }

  return sinks[0];
}

function setOtlpManagerInternals(
  manager: OtlpDeliveryManager,
  sinks: CloseOnlySink[],
  dispatchers: DispatcherAccess[],
): void {
  Reflect.set(manager, 'sinks', sinks);
  Reflect.set(manager, 'dispatchers', dispatchers);
}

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
  const tempDirs: string[] = [];

  function createTempDir(): string {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-otlp-spillover-'));
    tempDirs.push(directory);
    return directory;
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.OTLP_BEARER_TOKEN;
    for (const directory of tempDirs.splice(0)) {
      fs.rmSync(directory, { recursive: true, force: true });
    }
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
      scopeName: 'aetheros.logging',
      scopeVersion: '4.0.0',
    }));
  });

  it('inherits the default shutdown flush timeout from the shared delivery config', () => {
    expect(normalizeDeliveryConfig(undefined).shutdownFlushTimeoutMs).toBe(5_000);
  });

  it('uses the configured shutdown flush timeout for OTLP sink close', async () => {
    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'http://collector:4318/v1/logs',
        },
      ],
      {
        shutdownFlushTimeoutMs: 10,
      },
      {
        channel: 'default',
        transport: 'otlp',
      },
    );
    const sink = readOtlpSink(manager);
    let resolveFlush!: (value: boolean) => void;

    const event = createEvent({ requestId: 'pending-shutdown', correlationId: 'pending-shutdown' });
    sink.queue = [{
      event,
      prepared: prepareOtlpExportEntry(resolveOtlpOutputs([{ url: 'http://collector:4318/v1/logs' }])[0], event),
      bytes: 128,
      enqueuedAt: Date.now(),
    }];
    sink.queuedBytes = 128;
    sink.flushPromise = new Promise<boolean>((resolve) => {
      resolveFlush = resolve;
    });

    const persistSpy = vi.spyOn(sink, 'persistOrDrop').mockResolvedValue(undefined);

    await sink.close({ flushTimeoutMs: 10 });
    resolveFlush(false);

    expect(persistSpy).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ bytes: 128 })]),
      'delivery shutdown flush timed out',
    );
  });

  it('continues dispatcher cleanup after a sink close fails', async () => {
    const firstSinkClose = vi.fn().mockRejectedValue(new Error('first sink close failed'));
    const secondSinkClose = vi.fn().mockResolvedValue(undefined);
    const firstDispatcherClose = vi.fn().mockResolvedValue(undefined);
    const secondDispatcherClose = vi.fn().mockResolvedValue(undefined);
    const manager = new OtlpDeliveryManager(undefined, undefined, {
      channel: 'default',
      transport: 'otlp',
    });
    setOtlpManagerInternals(manager, [
      { close: firstSinkClose },
      { close: secondSinkClose },
    ], [
      { close: firstDispatcherClose, destroy: vi.fn().mockResolvedValue(undefined) },
      { close: secondDispatcherClose, destroy: vi.fn().mockResolvedValue(undefined) },
    ]);

    await expect(manager.close()).rejects.toThrow('Failed to clean up one or more OTLP delivery resources');
    expect(firstSinkClose).toHaveBeenCalledTimes(1);
    expect(secondSinkClose).toHaveBeenCalledTimes(1);
    expect(firstDispatcherClose).toHaveBeenCalledTimes(1);
    expect(secondDispatcherClose).toHaveBeenCalledTimes(1);
  });

  it('rejects OTLP delivery URLs with embedded credentials', () => {
    expect(() => resolveOtlpOutputs([
      {
        url: 'https://user:pass@collector.example.com/v1/logs',
      },
    ])).toThrow('logging.outputs.otlp[0].url must not include username/password credentials in the URL');
  });

  it('rejects internal OTLP delivery URLs by default', () => {
    expect(() => resolveOtlpOutputs([
      {
        url: 'http://127.0.0.1:4318/v1/logs',
      },
    ])).toThrow('logging.outputs.otlp[0].allowInternalTargets is true');
  });

  it('allows internal OTLP delivery URLs when opted in', () => {
    const outputs = resolveOtlpOutputs([
      {
        url: 'http://127.0.0.1:4318/v1/logs',
        allowInternalTargets: true,
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      url: 'http://127.0.0.1:4318/v1/logs',
    }));
  });

  it('resolves OTLP auth headers from env-backed bearer tokens', () => {
    process.env.OTLP_BEARER_TOKEN = 'otel-secret';

    const outputs = resolveOtlpOutputs([
      {
        url: 'https://collector.example.com/v1/logs',
        auth: {
          type: 'bearer',
          tokenEnv: 'OTLP_BEARER_TOKEN',
        },
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      headers: expect.objectContaining({
        authorization: 'Bearer otel-secret',
      }),
      auth: expect.objectContaining({
        type: 'bearer',
        header: 'authorization',
        sources: {
          token: 'env:OTLP_BEARER_TOKEN',
        },
      }),
    }));
  });

  it('redacts auth secrets from OTLP diagnostic errors before surfacing runtime state', async () => {
    fetchMock.mockRejectedValue(new Error('invalid authorization header "Bearer raw-secret"'));

    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'https://collector.example.com/v1/logs',
          auth: {
            type: 'bearer',
            token: 'raw-secret',
          },
        },
      ],
      undefined,
    );

    const result = await manager.control('test', { destinationId: 'otel-main' });

    expect(result.destinations[0]).toEqual(expect.objectContaining({
      ok: false,
      message: 'Diagnostic failed: invalid authorization header "[REDACTED]"',
      runtime: expect.objectContaining({
        lastTestError: 'invalid authorization header "[REDACTED]"',
      }),
    }));
    expect(JSON.stringify(result.destinations[0])).not.toContain('raw-secret');

    await manager.close();
  });

  it('redacts configured custom auth headers from exposed OTLP runtime state', () => {
    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'https://collector.example.com/v1/logs',
          auth: {
            type: 'header',
            header: 'x-tenant-auth',
            value: 'opaque-secret',
          },
        },
      ],
      undefined,
    );

    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      resolvedConfig: expect.objectContaining({
        headers: expect.objectContaining({
          'x-tenant-auth': '[REDACTED]',
        }),
      }),
    }));
  });

  it('surfaces degraded secret posture for missing OTLP auth env refs without throwing', () => {
    delete process.env.MISSING_OTLP_TOKEN;

    const outputs = resolveOtlpOutputs([
      {
        url: 'https://collector.example.com/v1/logs',
        auth: {
          type: 'bearer',
          tokenEnv: 'MISSING_OTLP_TOKEN',
        },
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      auth: undefined,
      secretPosture: expect.objectContaining({
        status: 'degraded',
        ready: false,
        issueCount: 1,
        components: expect.arrayContaining([
          expect.objectContaining({
            component: 'auth',
            references: expect.arrayContaining([
              expect.objectContaining({
                source: 'env:MISSING_OTLP_TOKEN',
                status: 'missing',
              }),
            ]),
          }),
        ]),
      }),
    }));
  });

  it('exposes resolved template/default metadata in OTLP runtime state', () => {
    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          template: 'collectorShared',
          __resolvedFrom: {
            template: 'collectorShared',
            defaultsApplied: true,
          },
          url: 'http://collector:4318/v1/logs',
          timeoutMs: 4321,
          headers: {
            authorization: 'Bearer raw-secret',
            'x-tenant': 'platform',
          },
          resourceAttributes: {
            'service.namespace': 'platform',
          },
        },
      ],
      undefined,
    );

    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'otel-main',
      template: 'collectorShared',
      defaultsApplied: true,
      resolvedConfig: {
        compression: 'none',
        timeoutMs: 4321,
        headers: {
          authorization: '[REDACTED]',
          'x-tenant': 'platform',
        },
        resourceAttributes: {
          'service.namespace': 'platform',
        },
        scopeName: 'aetheros.logging',
        scopeVersion: '4.0.0',
      },
    }));
  });

  it('propagates TLS dispatcher options and exposes OTLP TLS runtime metadata', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));

    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'https://collector.example.com/v1/logs',
          tls: {
            verify: false,
            serverName: 'collector.internal',
            ca: 'CA DATA',
          },
        },
      ],
      {
        batch: {
          maxItems: 1,
          flushIntervalMs: 60_000,
        },
      },
    );

    await manager.enqueue(createEvent());

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit & { dispatcher?: unknown }];
    expect(options.dispatcher).toBeDefined();
    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'otel-main',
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

    await manager.close();
  });

  it('keeps degraded OTLP destinations queued and fails runtime actions until secret refs are fixed', async () => {
    delete process.env.MISSING_OTLP_TOKEN;

    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'https://collector.example.com/v1/logs',
          auth: {
            type: 'bearer',
            tokenEnv: 'MISSING_OTLP_TOKEN',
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

    expect(fetchMock).not.toHaveBeenCalled();
    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'degraded',
      queueSize: 1,
      secretPosture: expect.objectContaining({
        ready: false,
      }),
    }));

    const testResult = await manager.control('test', { destinationId: 'otel-main' });
    expect(testResult.destinations[0]).toMatchObject({
      ok: false,
      changed: false,
      runtime: expect.objectContaining({
        health: 'degraded',
      }),
    });

    await manager.close();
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
          flushIntervalMs: 60_000,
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

  it('snapshots canonical OTLP events at enqueue time before flush', async () => {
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

    const event = createEvent({ message: 'before flush' });
    await manager.enqueue(event);

    event.message = 'after enqueue';
    event.service.serviceName = 'mutated-service';

    const flush = await manager.control('flush', { destinationId: 'otel-main' });
    expect(flush.destinations[0].ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(options.body as string);
    const [resourceLog] = payload.resourceLogs;
    const [logRecord] = resourceLog.scopeLogs[0].logRecords;

    expect(logRecord.body).toEqual({ stringValue: 'before flush' });
    expect(resourceLog.resource.attributes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: 'service.name',
        value: { stringValue: 'orders-api' },
      }),
    ]));

    await manager.close();
  });

  it('tracks queued OTLP bytes from prepared entry sizing before flush', async () => {
    const outputConfig = {
      id: 'otel-main',
      url: 'http://collector:4318/v1/logs',
      resourceAttributes: {
        'service.namespace': 'platform',
      },
    } as const;
    const manager = new OtlpDeliveryManager(
      [outputConfig],
      {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    );

    await manager.control('pause', { destinationId: 'otel-main' });

    const event = createEvent({
      message: 'queued "payload"\nwith unicode ✓',
      requestHeaders: {
        'x-quoted': '"value"',
      },
    });
    const resolvedOutput = resolveOtlpOutputs([outputConfig])[0];
    const expectedQueuedBytes = estimatePreparedOtlpExportEntryBytes(
      prepareOtlpExportEntry(resolvedOutput, event),
    );

    await manager.enqueue(event);

    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      queueSize: 1,
      queuedBytes: expectedQueuedBytes,
    }));

    await manager.close();
  });

  it('stringifies BigInt OTLP enrichments without failing enqueue', async () => {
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
          maxItems: 1,
          flushIntervalMs: 60_000,
        },
      },
    );

    await expect(manager.enqueue(createEvent({
      enrichments: {
        orderId: 123n,
      },
    }))).resolves.toBeUndefined();

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(options.body as string);
    const [logRecord] = payload.resourceLogs[0].scopeLogs[0].logRecords;

    expect(logRecord.attributes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: 'aetheros.enrichments',
        value: expect.objectContaining({
          kvlistValue: expect.objectContaining({
            values: expect.arrayContaining([
              expect.objectContaining({
                key: 'orderId',
                value: { stringValue: '123' },
              }),
            ]),
          }),
        }),
      }),
    ]));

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

  it('stops OTLP retries after a destination is paused and restores the interrupted batch', async () => {
    fetchMock.mockResolvedValue(new Response('busy', { status: 503 }));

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
          flushIntervalMs: 60_000,
        },
        retry: {
          maxAttempts: 5,
          initialDelayMs: 20,
          maxDelayMs: 20,
        },
      },
    );

    await manager.enqueue(createEvent({ requestId: 'pause-during-retry', correlationId: 'pause-during-retry' }));

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const pause = await manager.control('pause', { destinationId: 'otel-main' });
    expect(pause.destinations[0]).toEqual(expect.objectContaining({
      ok: true,
      changed: true,
      runtime: expect.objectContaining({
        paused: true,
      }),
    }));

    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'paused',
      queueSize: 1,
      sentEvents: 0,
      failedBatches: 0,
      retriedBatches: 1,
    }));

    await manager.close();
  });

  it('waits up to blockTimeoutMs before failing open when OTLP overflow policy is block', async () => {
    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'http://collector:4318/v1/logs',
        },
      ],
      {
        queue: {
          maxItems: 1,
          overflow: 'block',
          blockTimeoutMs: 20,
        },
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    );

    await manager.control('pause', { destinationId: 'otel-main' });
    await manager.enqueue(createEvent());

    let settled = false;
    const secondEnqueue = manager.enqueue(createEvent({
      requestId: 'req-456',
      correlationId: 'corr-456',
    })).then(() => {
      settled = true;
    });

    await Promise.resolve();
    expect(settled).toBe(false);
    await secondEnqueue;
    expect(settled).toBe(true);
    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      queueSize: 1,
      droppedEvents: 1,
    }));

    await manager.close();
  });

  it('spills the newest OTLP event when drop-oldest still cannot fit it in memory', async () => {
    const spilloverPath = createTempDir();
    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'otel-main',
          url: 'http://collector:4318/v1/logs',
        },
      ],
      {
        queue: {
          maxItems: 1,
          maxBytes: 1000,
          overflow: 'drop-oldest',
        },
        batch: {
          maxItems: 1,
          maxBytes: 16384,
          flushIntervalMs: 60_000,
        },
        spillover: {
          enabled: true,
          path: spilloverPath,
          maxItems: 10,
          maxBytes: 1_000_000,
        },
      },
    );

    await manager.control('pause', { destinationId: 'otel-main' });
    await manager.enqueue(createEvent({ requestId: 'req-first', correlationId: 'corr-first' }));
    await manager.enqueue(createEvent({
      requestId: 'req-large',
      correlationId: 'corr-large',
      message: 'event that is too large for the in-memory queue budget',
      enrichments: {
        details: 'x'.repeat(5000),
      },
    }));

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      acceptedEvents: 2,
      droppedEvents: 0,
      queueSize: 0,
      spillover: expect.objectContaining({
        storedItems: 2,
        spooledEvents: 2,
      }),
    }));

    await manager.close();
  });

  it('filters non-matching events with routing selectors before enqueueing OTLP batches', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));

    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'audit-errors',
          url: 'http://collector:4318/v1/logs',
          routing: {
            channels: ['audit'],
            events: ['http.error'],
            outcomes: ['failure'],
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
    expect(fetchMock).not.toHaveBeenCalled();
    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'audit-errors',
      filteredEvents: 1,
      sentEvents: 0,
      routing: expect.objectContaining({
        channels: ['audit'],
        events: ['http.error'],
        outcomes: ['failure'],
      }),
    }));

    await manager.enqueue(createEvent({
      eventType: 'http.error',
      channel: 'audit',
      outcome: 'failure',
      level: 'error',
      message: 'request error',
      statusCode: 500,
    }));

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      filteredEvents: 1,
      sentEvents: 1,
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
    expect(diagnosticPayload.resourceLogs[0].resource.attributes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: 'service.version',
        value: { stringValue: '1.0.0' },
      }),
    ]));
    const diagnosticRecord = diagnosticPayload.resourceLogs[0].scopeLogs[0].logRecords[0];
    expect(diagnosticRecord.attributes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: 'aetheros.enrichments',
        value: expect.objectContaining({
          kvlistValue: expect.objectContaining({
            values: expect.arrayContaining([
              expect.objectContaining({
                key: 'aetheros.delivery.test',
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

  it('reports failed OTLP flush controls when delivery does not drain', async () => {
    fetchMock.mockResolvedValue(new Response('collector down', { status: 503 }));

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
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    );

    await manager.enqueue(createEvent());

    const flush = await manager.control('flush', { destinationId: 'otel-main' });
    expect(flush.destinations[0]).toEqual(expect.objectContaining({
      ok: false,
      changed: false,
      runtime: expect.objectContaining({
        failedBatches: 1,
        sentEvents: 0,
      }),
    }));

    await manager.close();
  });

  it('applies global OTLP delivery controls only to non-rule-only destinations', async () => {
    const manager = new OtlpDeliveryManager(
      [
        {
          id: 'visible',
          url: 'http://collector:4318/v1/logs',
        },
        {
          id: 'hidden',
          url: 'http://collector:4318/v1/logs',
          __ruleOnly: true,
        },
      ],
      undefined,
    );

    const pause = await manager.control('pause');
    expect(pause.destinations.map((destination) => destination.id)).toEqual(['visible']);
    expect(manager.getRuntimeState().destinations.map((destination) => destination.id)).toEqual(['visible']);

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

  it('opens the OTLP delivery circuit breaker after repeated failures and resumes once reset', async () => {
    const spilloverPath = createTempDir();
    fetchMock.mockResolvedValue(new Response('collector down', { status: 503 }));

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
          maxFailures: 3,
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
    );

    await manager.enqueue(createEvent({ requestId: 'req-trip', correlationId: 'corr-trip' }));

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'degraded',
      circuitBreakerOpen: true,
      consecutiveFailures: 3,
      failedBatches: 3,
      spillover: expect.objectContaining({
        storedItems: 1,
      }),
    }));

    const callsWhenOpen = fetchMock.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(fetchMock).toHaveBeenCalledTimes(callsWhenOpen);

    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));

    const resume = await manager.control('resume', { destinationId: 'otel-main' });
    expect(resume.destinations[0]).toEqual(expect.objectContaining({
      ok: true,
      changed: true,
      runtime: expect.objectContaining({
        circuitBreakerOpen: false,
      }),
    }));

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'healthy',
      circuitBreakerOpen: false,
      consecutiveFailures: 0,
      sentEvents: 1,
      spillover: expect.objectContaining({
        storedItems: 0,
        replayedEvents: 1,
      }),
    }));

    await manager.close();
  });

  it('does not duplicate OTLP spillover entries when replay fails terminally', async () => {
    const spilloverPath = createTempDir();
    fetchMock.mockResolvedValue(new Response('collector down', { status: 503 }));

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
    );

    await manager.enqueue(createEvent({ requestId: 'req-spill', correlationId: 'corr-spill' }));

    await expect.poll(() => manager.getRuntimeState().destinations[0].spillover.storedItems).toBe(1);

    const replay = await manager.control('replay', { destinationId: 'otel-main' });
    expect(replay.destinations[0]).toEqual(expect.objectContaining({
      ok: false,
      changed: false,
      action: 'replay',
      runtime: expect.objectContaining({
        failedBatches: 2,
        spillover: expect.objectContaining({
          storedItems: 1,
          spooledEvents: 1,
        }),
      }),
    }));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await manager.close();
  });

  it('skips empty OTLP replay sends when spillover recovery removes corrupt files', async () => {
    const spilloverPath = createTempDir();
    const corruptDir = path.join(spilloverPath, 'default', 'otlp', 'otel-main');
    fs.mkdirSync(corruptDir, { recursive: true });
    fs.writeFileSync(path.join(corruptDir, '0000000000000-000001-1.json'), '{not json', 'utf8');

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
          flushIntervalMs: 60_000,
        },
        spillover: {
          enabled: true,
          path: spilloverPath,
          maxItems: 10,
          maxBytes: 1_000_000,
        },
      },
    );

    const replay = await manager.control('replay', { destinationId: 'otel-main' });
    expect(replay.destinations[0]).toEqual(expect.objectContaining({
      ok: true,
      action: 'replay',
      runtime: expect.objectContaining({
        spillover: expect.objectContaining({
          storedItems: 0,
          purgedEvents: 1,
        }),
      }),
    }));
    expect(fetchMock).not.toHaveBeenCalled();

    await manager.close();
  });

  it('spools failed OTLP batches to disk and replays them on demand', async () => {
    const spilloverPath = createTempDir();
    fetchMock
      .mockResolvedValueOnce(new Response('collector down', { status: 503 }))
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
    );

    await manager.enqueue(createEvent({ requestId: 'req-spill', correlationId: 'corr-spill' }));

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      failedBatches: 1,
      droppedEvents: 0,
      spillover: expect.objectContaining({
        enabled: true,
        storedItems: 1,
        spooledEvents: 1,
      }),
    }));

    const replay = await manager.control('replay', { destinationId: 'otel-main' });
    expect(replay.destinations[0]).toEqual(expect.objectContaining({
      ok: true,
      action: 'replay',
      runtime: expect.objectContaining({
        sentEvents: 1,
        spillover: expect.objectContaining({
          storedItems: 0,
          replayedEvents: 1,
        }),
      }),
    }));

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    await manager.close();
  });
});
