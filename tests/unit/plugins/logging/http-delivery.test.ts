import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpDeliveryManager, normalizeDeliveryConfig, resolveHttpOutputs } from '../../../../src/plugins/logging/http-delivery.js';
import type { LoggingVendorProfileEvent } from '../../../../src/plugins/logging/vendor-profiles.js';

interface HttpDeliverySinkAccess {
  queue: unknown[];
  queuedBytes: number;
  flushPromise: Promise<boolean> | null;
  close(options?: { flushTimeoutMs?: number }): Promise<void>;
  persistOrDrop(entries: unknown[], reason: string): Promise<void>;
  flush(): Promise<{ ok: boolean; changed: boolean; action: string }>;
  requestFlush(): Promise<boolean> | null;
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

function isHttpDeliverySinkAccess(value: unknown): value is HttpDeliverySinkAccess {
  return isObject(value)
    && Array.isArray(Reflect.get(value, 'queue'))
    && typeof Reflect.get(value, 'queuedBytes') === 'number'
    && (
      Reflect.get(value, 'flushPromise') === null
      || Reflect.get(value, 'flushPromise') instanceof Promise
    )
    && typeof Reflect.get(value, 'close') === 'function'
    && typeof Reflect.get(value, 'persistOrDrop') === 'function'
    && typeof Reflect.get(value, 'flush') === 'function'
    && typeof Reflect.get(value, 'requestFlush') === 'function';
}

function readHttpSink<TEvent>(manager: HttpDeliveryManager<TEvent>): HttpDeliverySinkAccess {
  const sinks = Reflect.get(manager, 'sinks');
  if (!Array.isArray(sinks) || sinks.length === 0 || !isHttpDeliverySinkAccess(sinks[0])) {
    throw new Error('Expected HttpDeliveryManager to expose at least one sink for this test');
  }

  return sinks[0];
}

function setHttpManagerInternals(
  manager: HttpDeliveryManager<LoggingVendorProfileEvent>,
  sinks: CloseOnlySink[],
  dispatchers: DispatcherAccess[],
): void {
  Reflect.set(manager, 'sinks', sinks);
  Reflect.set(manager, 'dispatchers', dispatchers);
}

describe('logging HTTP delivery manager', () => {
  const fetchMock = vi.fn();
  const tempDirs: string[] = [];

  function createTempDir(): string {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-http-spillover-'));
    tempDirs.push(directory);
    return directory;
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.DD_API_KEY;
    delete process.env.HEADER_TOKEN;
    delete process.env.SPLUNK_HEC_TOKEN;
    for (const directory of tempDirs.splice(0)) {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('normalizes delivery defaults', () => {
    const delivery = normalizeDeliveryConfig(undefined);

    expect(delivery.queue.maxItems).toBe(5000);
    expect(delivery.batch.maxItems).toBe(200);
    expect(delivery.shutdownFlushTimeoutMs).toBe(5_000);
    expect(delivery.retry.maxAttempts).toBe(5);
    expect(delivery.retry.maxFailures).toBe(10);
    expect(delivery.retry.statusCodes).toContain(503);
  });

  it('uses the configured shutdown flush timeout for HTTP sink close', async () => {
    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
        },
      ],
      {
        shutdownFlushTimeoutMs: 10,
      },
    );
    const sink = readHttpSink(manager);
    let resolveFlush!: (value: boolean) => void;

    sink.queue = [{
      event: { msg: 'pending' },
      payload: { msg: 'pending' },
      encoded: '{"msg":"pending"}',
      bytes: 17,
      enqueuedAt: Date.now(),
    }];
    sink.queuedBytes = 17;
    sink.flushPromise = new Promise<boolean>((resolve) => {
      resolveFlush = resolve;
    });

    const persistSpy = vi.spyOn(sink, 'persistOrDrop').mockResolvedValue(undefined);

    await sink.close({ flushTimeoutMs: 10 });
    resolveFlush(false);

    expect(persistSpy).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ bytes: 17 })]),
      'delivery shutdown flush timed out',
    );
  });

  it('forces flush actions to await the active flush promise returned by requestFlush', async () => {
    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
        },
      ],
      undefined,
    );
    const sink = readHttpSink(manager);
    const activeFlush = Promise.resolve(false);

    sink.queue = [{
      event: { msg: 'pending' },
      payload: { msg: 'pending' },
      encoded: '{"msg":"pending"}',
      bytes: 17,
      enqueuedAt: Date.now(),
    }];
    sink.queuedBytes = 17;
    sink.flushPromise = activeFlush;

    const requestFlushSpy = vi.spyOn(sink, 'requestFlush').mockImplementation(() => {
      sink.flushPromise = null;
      return activeFlush;
    });

    const result = await sink.flush();

    expect(requestFlushSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual(expect.objectContaining({
      ok: false,
      changed: false,
      action: 'flush',
    }));
  });

  it('continues dispatcher cleanup after a sink close fails', async () => {
    const firstSinkClose = vi.fn().mockRejectedValue(new Error('first sink close failed'));
    const secondSinkClose = vi.fn().mockResolvedValue(undefined);
    const firstDispatcherClose = vi.fn().mockResolvedValue(undefined);
    const secondDispatcherClose = vi.fn().mockResolvedValue(undefined);
    const manager = new HttpDeliveryManager<LoggingVendorProfileEvent>(undefined, undefined);
    setHttpManagerInternals(manager, [
      { close: firstSinkClose },
      { close: secondSinkClose },
    ], [
      { close: firstDispatcherClose, destroy: vi.fn().mockResolvedValue(undefined) },
      { close: secondDispatcherClose, destroy: vi.fn().mockResolvedValue(undefined) },
    ]);

    await expect(manager.close()).rejects.toThrow('Failed to clean up one or more HTTP delivery resources');
    expect(firstSinkClose).toHaveBeenCalledTimes(1);
    expect(secondSinkClose).toHaveBeenCalledTimes(1);
    expect(firstDispatcherClose).toHaveBeenCalledTimes(1);
    expect(secondDispatcherClose).toHaveBeenCalledTimes(1);
  });

  it('resolves Datadog outputs from env-backed api keys', () => {
    process.env.DD_API_KEY = 'test-key';

    const outputs = resolveHttpOutputs([
      {
        profile: 'datadog',
        datadog: {
          apiKeyEnv: 'DD_API_KEY',
          source: 'aetheros-tests',
          tags: ['team:platform'],
        },
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      id: 'datadog-1',
      profile: 'datadog',
      url: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
      headers: expect.objectContaining({
        'dd-api-key': 'test-key',
      }),
    }));
  });

  it('rejects Datadog site values outside the documented intake site list', () => {
    process.env.DD_API_KEY = 'test-key';

    expect(() => resolveHttpOutputs([
      {
        profile: 'datadog',
        datadog: {
          apiKeyEnv: 'DD_API_KEY',
          site: 'datadoghq.com@169.254.169.254',
        },
      },
    ])).toThrow('logging.outputs.http[0].datadog.site must be one of');
  });

  it('rejects HTTP delivery URLs with embedded credentials', () => {
    expect(() => resolveHttpOutputs([
      {
        id: 'generic-main',
        url: 'https://user:pass@logs.example.com/intake',
      },
    ])).toThrow('logging.outputs.http[0].url must not include username/password credentials in the URL');
  });

  it('rejects internal HTTP delivery URLs by default', () => {
    expect(() => resolveHttpOutputs([
      {
        id: 'generic-main',
        url: 'http://127.0.0.1:8088/intake',
      },
    ])).toThrow('logging.outputs.http[0].allowInternalTargets is true');
  });

  it('allows internal HTTP delivery URLs when opted in', () => {
    const outputs = resolveHttpOutputs([
      {
        id: 'generic-main',
        url: 'http://127.0.0.1:8088/intake',
        allowInternalTargets: true,
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      id: 'generic-main',
      url: 'http://127.0.0.1:8088/intake',
    }));
  });

  it('resolves reusable auth headers and exposes auth runtime metadata', () => {
    process.env.HEADER_TOKEN = 'header-secret';

    const outputs = resolveHttpOutputs([
      {
        id: 'generic-main',
        url: 'https://logs.example.com/intake',
        auth: {
          type: 'header',
          header: 'x-api-key',
          valueEnv: 'HEADER_TOKEN',
        },
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      id: 'generic-main',
      headers: expect.objectContaining({
        'x-api-key': 'header-secret',
      }),
      auth: expect.objectContaining({
        type: 'header',
        header: 'x-api-key',
        sources: {
          value: 'env:HEADER_TOKEN',
        },
      }),
    }));
  });

  it('redacts auth secrets from HTTP delivery failures before surfacing runtime state', async () => {
    fetchMock.mockResolvedValue(new Response('authorization Bearer raw-secret rejected', { status: 401 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'generic-main',
          url: 'https://logs.example.com/intake',
          auth: {
            type: 'bearer',
            token: 'raw-secret',
          },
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

    await manager.enqueue({ msg: 'hello' });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    await vi.waitFor(() => {
      expect(manager.getRuntimeState().destinations[0]?.lastError).toBe(
        'HTTP 401: authorization [REDACTED] rejected',
      );
    });

    const runtime = manager.getRuntimeState().destinations[0];
    expect(runtime).toEqual(expect.objectContaining({
      id: 'generic-main',
      lastError: 'HTTP 401: authorization [REDACTED] rejected',
    }));
    expect(JSON.stringify(runtime)).not.toContain('raw-secret');

    await manager.close();
  });

  it('redacts configured custom auth headers from exposed HTTP runtime state', () => {
    const manager = new HttpDeliveryManager(
      [
        {
          id: 'generic-main',
          url: 'https://logs.example.com/intake',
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

  it('resolves Elastic outputs with data-stream defaults', () => {
    const outputs = resolveHttpOutputs([
      {
        profile: 'elastic',
        url: 'https://logs.example.com/_bulk',
        profileConfig: {
          dataStream: {
            dataset: 'aetheros.http',
            namespace: 'production',
          },
          pipeline: 'aetheros-http',
        },
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      id: 'elastic-1',
      profile: 'elastic',
      format: 'ndjson',
      profileConfig: {
        action: 'create',
        index: 'logs-aetheros.http-production',
        pipeline: 'aetheros-http',
        dataStream: {
          type: 'logs',
          dataset: 'aetheros.http',
          namespace: 'production',
        },
      },
    }));
  });

  it('trims env-backed auth variable names before lookup', () => {
    process.env.HEADER_TOKEN = 'header-secret';

    const outputs = resolveHttpOutputs([
      {
        id: 'generic-main',
        url: 'https://logs.example.com/intake',
        auth: {
          type: 'header',
          header: 'x-api-key',
          valueEnv: '  HEADER_TOKEN  ',
        },
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      headers: expect.objectContaining({
        'x-api-key': 'header-secret',
      }),
      auth: expect.objectContaining({
        sources: {
          value: 'env:HEADER_TOKEN',
        },
      }),
    }));
  });

  it('surfaces degraded secret posture for missing auth env refs without throwing', () => {
    delete process.env.MISSING_HTTP_TOKEN;

    const outputs = resolveHttpOutputs([
      {
        id: 'generic-main',
        url: 'https://logs.example.com/intake',
        auth: {
          type: 'bearer',
          tokenEnv: 'MISSING_HTTP_TOKEN',
        },
      },
    ]);

    expect(outputs[0]).toEqual(expect.objectContaining({
      id: 'generic-main',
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
                source: 'env:MISSING_HTTP_TOKEN',
                status: 'missing',
              }),
            ]),
          }),
        ]),
      }),
    }));
  });

  it('exposes resolved template/default metadata in HTTP runtime state', () => {
    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          template: 'genericShared',
          __resolvedFrom: {
            template: 'genericShared',
            defaultsApplied: true,
          },
          url: 'https://logs.example.com/intake',
          timeoutMs: 4321,
          headers: {
            authorization: 'Bearer raw-secret',
            'x-safe-header': 'visible',
          },
          profileConfig: {
            dataset: 'edge',
          },
        },
      ],
      undefined,
    );

    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      template: 'genericShared',
      defaultsApplied: true,
      resolvedConfig: {
        format: 'json-array',
        compression: 'none',
        timeoutMs: 4321,
        headers: {
          authorization: '[REDACTED]',
          'x-safe-header': 'visible',
        },
        profileConfig: {
          dataset: 'edge',
        },
      },
    }));
  });

  it('propagates TLS dispatcher options and exposes TLS runtime metadata', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await manager.enqueue({ msg: 'hello over tls' });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit & { dispatcher?: unknown }];
    expect(options.dispatcher).toBeDefined();
    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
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

  it('keeps degraded destinations queued and fails runtime actions until secret refs are fixed', async () => {
    delete process.env.MISSING_HTTP_TOKEN;

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
          auth: {
            type: 'bearer',
            tokenEnv: 'MISSING_HTTP_TOKEN',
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

    await manager.enqueue({ msg: 'secret posture holds delivery' });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'degraded',
      queueSize: 1,
      secretPosture: expect.objectContaining({
        ready: false,
        summary: expect.stringContaining('issue'),
      }),
    }));

    const testResult = await manager.control('test', { destinationId: 'remote-main' });
    expect(testResult.destinations[0]).toMatchObject({
      ok: false,
      changed: false,
      runtime: expect.objectContaining({
        health: 'degraded',
      }),
    });

    const flushResult = await manager.control('flush', { destinationId: 'remote-main' });
    expect(flushResult.destinations[0]).toMatchObject({
      ok: false,
      changed: false,
      runtime: expect.objectContaining({
        queueSize: 1,
      }),
    });

    await manager.close();
  });

  it('drops oldest events when the queue is full and overflow policy is drop-oldest', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const manager = new HttpDeliveryManager(
      [
        {
          url: 'https://logs.example.com/intake',
        },
      ],
      {
        queue: {
          maxItems: 1,
          overflow: 'drop-oldest',
        },
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    );

    await manager.enqueue({ msg: 'first' });
    await manager.enqueue({ msg: 'second' });

    const runtime = manager.getRuntimeState().destinations[0];
    expect(runtime.queueSize).toBe(1);
    expect(runtime.acceptedEvents).toBe(2);
    expect(runtime.droppedEvents).toBe(1);

    await manager.close();
  });

  it('spills the newest HTTP event when drop-oldest still cannot fit it in memory', async () => {
    const spilloverPath = createTempDir();
    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
        },
      ],
      {
        queue: {
          maxItems: 1,
          maxBytes: 64,
          overflow: 'drop-oldest',
        },
        batch: {
          maxItems: 1,
          maxBytes: 1024,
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

    await manager.control('pause', { destinationId: 'remote-main' });
    await manager.enqueue({ msg: 'a' });
    await manager.enqueue({ msg: 'event that is too large for the in-memory queue budget' });

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      acceptedEvents: 2,
      droppedEvents: 0,
      queueSize: 1,
      spillover: expect.objectContaining({
        storedItems: 1,
        spooledEvents: 1,
      }),
    }));

    await manager.close();
  });

  it('counts spillover capacity rejections as dropped events and visible spillover rejects', async () => {
    const spilloverPath = createTempDir();
    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
        },
      ],
      {
        queue: {
          maxItems: 1,
          overflow: 'drop-oldest',
        },
        batch: {
          maxItems: 1,
          flushIntervalMs: 60_000,
        },
        spillover: {
          enabled: true,
          path: spilloverPath,
          maxItems: 1,
          maxBytes: 1_000_000,
        },
      },
    );

    await manager.control('pause', { destinationId: 'remote-main' });
    await manager.enqueue({ msg: 'first' });
    await manager.enqueue({ msg: 'second' });
    await manager.enqueue({ msg: 'third' });

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      acceptedEvents: 3,
      droppedEvents: 1,
      queueSize: 1,
      lastError: expect.stringContaining('delivery queue overflow'),
      spillover: expect.objectContaining({
        storedItems: 1,
        spooledEvents: 1,
        rejectedEvents: 1,
        lastError: expect.stringContaining('Spillover capacity exceeded'),
      }),
    }));

    await manager.close();
  });

  it('waits up to blockTimeoutMs before failing open when overflow policy is block', async () => {
    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await manager.control('pause', { destinationId: 'remote-main' });
    await manager.enqueue({ msg: 'first' });

    let settled = false;
    const secondEnqueue = manager.enqueue({ msg: 'second' }).then(() => {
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

  it('retries retryable failures and eventually reports success', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 202 }));

    const manager = new HttpDeliveryManager(
      [
        {
          url: 'https://logs.example.com/intake',
        },
      ],
      {
        batch: {
          maxItems: 1,
          flushIntervalMs: 60_000,
        },
        retry: {
          maxAttempts: 2,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    );

    await manager.enqueue({ msg: 'hello', eventType: 'http.response' });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    const runtime = manager.getRuntimeState().destinations[0];
    expect(runtime.sentEvents).toBe(1);
    expect(runtime.retriedBatches).toBe(1);
    expect(runtime.health).toBe('healthy');

    await manager.close();
  });

  it('stops HTTP retries after a destination is paused and restores the interrupted batch', async () => {
    fetchMock.mockResolvedValue(new Response('busy', { status: 503 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await manager.enqueue({ msg: 'pause-during-retry' });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const pause = await manager.control('pause', { destinationId: 'remote-main' });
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

  it('serializes Datadog-compatible payloads and headers', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const manager = new HttpDeliveryManager(
      [
        {
          profile: 'datadog',
          url: 'https://logs.example.com/api/v2/logs',
          datadog: {
            apiKey: 'dd-test-key',
            source: 'aetheros',
            tags: ['env:test', 'team:platform'],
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

    await manager.enqueue({
      msg: 'response sent',
      serviceName: 'orders-api',
      hostname: 'host-1',
      environment: 'test',
      eventType: 'http.response',
      statusCode: 200,
    });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(options.headers).toEqual(expect.objectContaining({
      'dd-api-key': 'dd-test-key',
      'content-type': 'application/json',
    }));

    const payload = JSON.parse(options.body as string);
    expect(payload).toHaveLength(1);
    expect(payload[0]).toEqual(expect.objectContaining({
      message: 'response sent',
      service: 'orders-api',
      hostname: 'host-1',
      ddsource: 'aetheros',
      ddtags: expect.stringContaining('team:platform'),
    }));

    await manager.close();
  });

  it('serializes Splunk HEC payloads with reusable auth headers', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));

    const manager = new HttpDeliveryManager<LoggingVendorProfileEvent>(
      [
        {
          profile: 'splunk-hec',
          url: 'https://logs.example.com/services/collector/event',
          auth: {
            type: 'header',
            header: 'authorization',
            scheme: 'Splunk',
            value: 'splunk-token',
          },
          profileConfig: {
            sourcetype: 'aetheros:json',
            index: 'gateway',
            fields: {
              team: 'platform',
            },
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

    await manager.enqueue({
      shaped: {
        '@timestamp': '2026-03-24T10:00:00.000Z',
        message: 'response sent',
        statusCode: 200,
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

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(options.headers).toEqual(expect.objectContaining({
      authorization: 'Splunk splunk-token',
      'content-type': 'application/x-ndjson',
    }));

    const [payload] = String(options.body).trim().split('\n').map((line) => JSON.parse(line));
    expect(payload).toEqual(expect.objectContaining({
      source: 'aetheros',
      sourcetype: 'aetheros:json',
      index: 'gateway',
      host: 'host-1',
      fields: expect.objectContaining({
        service: 'orders-api',
        environment: 'production',
        team: 'platform',
      }),
      event: expect.objectContaining({
        message: 'response sent',
      }),
    }));

    await manager.close();
  });

  it('serializes Elastic bulk payloads with partner defaults and nested fields', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));

    const manager = new HttpDeliveryManager<LoggingVendorProfileEvent>(
      [
        {
          profile: 'elastic',
          url: 'https://logs.example.com/_bulk',
          profileConfig: {
            dataStream: {
              dataset: 'aetheros.http',
              namespace: 'production',
            },
            pipeline: 'aetheros-http',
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

    await manager.enqueue({
      shaped: {
        '@timestamp': '2026-03-24T10:00:00.000Z',
        message: 'response sent',
        'labels.channel': 'http',
        statusCode: 200,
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
        traceId: '0000000000000000000000000000000a',
        spanId: '000000000000000b',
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

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(options.headers).toEqual(expect.objectContaining({
      'content-type': 'application/x-ndjson',
    }));

    const [action, document] = String(options.body).trim().split('\n').map((line) => JSON.parse(line));
    expect(action).toEqual({
      create: {
        _index: 'logs-aetheros.http-production',
        pipeline: 'aetheros-http',
      },
    });
    expect(document).toEqual(expect.objectContaining({
      '@timestamp': '2026-03-24T10:00:00.000Z',
      message: 'response sent',
      labels: {
        channel: 'http',
      },
      log: {
        level: 'info',
      },
      service: expect.objectContaining({
        name: 'orders-api',
        version: '2.3.4',
        environment: 'production',
      }),
      host: {
        name: 'host-1',
      },
      trace: {
        id: '0000000000000000000000000000000a',
      },
      span: {
        id: '000000000000000b',
      },
      data_stream: {
        type: 'logs',
        dataset: 'aetheros.http',
        namespace: 'production',
      },
      event: {
        dataset: 'aetheros.http',
      },
    }));

    await manager.close();
  });

  it('serializes Loki payloads, injects the tenant header, and groups streams', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    const firstTimestamp = (BigInt(Date.parse('2026-03-24T10:00:00.000Z')) * 1_000_000n).toString(10);
    const secondTimestamp = (BigInt(Date.parse('2026-03-24T10:00:01.000Z')) * 1_000_000n).toString(10);

    const manager = new HttpDeliveryManager<LoggingVendorProfileEvent>(
      [
        {
          id: 'loki-main',
          profile: 'loki',
          url: 'https://logs.example.com/loki/api/v1/push',
          profileConfig: {
            tenantId: 'team-platform',
            labels: {
              team: 'platform',
            },
            labelFields: {
              'tenant.id': 'tenant',
            },
          },
        },
      ],
      {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    );

    const canonical = {
      eventType: 'http.response' as const,
      channel: 'http' as const,
      outcome: 'success' as const,
      message: 'response sent',
      level: 'info' as const,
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
    };

    await manager.enqueue({
      shaped: {
        '@timestamp': '2026-03-24T10:00:00.000Z',
        message: 'response sent',
        'tenant.id': 'tenant-42',
      },
      canonical,
    });
    await manager.enqueue({
      shaped: {
        '@timestamp': '2026-03-24T10:00:01.000Z',
        message: 'response sent again',
        'tenant.id': 'tenant-42',
      },
      canonical: {
        ...canonical,
        timestamp: '2026-03-24T10:00:01.000Z',
        requestId: 'req-124',
        correlationId: 'corr-124',
        message: 'response sent again',
      },
    });

    const flush = await manager.control('flush', { destinationId: 'loki-main' });
    expect(flush.destinations[0].ok).toBe(true);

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
            firstTimestamp,
            expect.any(String),
          ],
          [
            secondTimestamp,
            expect.any(String),
          ],
        ],
      }),
    ]);

    const firstLine = JSON.parse(payload.streams[0].values[0][1]);
    expect(firstLine).toEqual(expect.objectContaining({
      '@timestamp': '2026-03-24T10:00:00.000Z',
      message: 'response sent',
      'tenant.id': 'tenant-42',
    }));

    await manager.close();
  });

  it('derives Datadog correlation and service metadata from canonical events', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const manager = new HttpDeliveryManager<LoggingVendorProfileEvent>(
      [
        {
          profile: 'datadog',
          url: 'https://logs.example.com/api/v2/logs',
          datadog: {
            apiKey: 'dd-test-key',
            source: 'aetheros',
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

    await manager.enqueue({
      shaped: {
        '@timestamp': '2026-03-24T10:00:00.000Z',
        message: 'response sent',
        'event.outcome': 'success',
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
        traceId: '0000000000000000000000000000000a',
        spanId: '000000000000000b',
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

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(options.body as string);
    expect(payload[0]).toEqual(expect.objectContaining({
      message: 'response sent',
      service: 'orders-api',
      hostname: 'host-1',
      env: 'production',
      version: '2.3.4',
      'dd.trace_id': '10',
      'dd.span_id': '11',
      'event.outcome': 'success',
    }));

    await manager.close();
  });

  it('supports pause, resume, flush, and diagnostic controls with richer runtime state', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
        },
      ],
      {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    );

    const pause = await manager.control('pause', { destinationId: 'remote-main' });
    expect(pause.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      ok: true,
      changed: true,
      runtime: expect.objectContaining({
        paused: true,
        health: 'paused',
      }),
    }));

    await manager.enqueue({ msg: 'queued-while-paused' });

    const pausedRuntime = manager.getRuntimeState().destinations[0];
    expect(pausedRuntime.queueSize).toBe(1);
    expect(pausedRuntime.oldestQueuedAt).toBeDefined();
    expect(pausedRuntime.oldestQueuedAgeMs).toBeGreaterThanOrEqual(0);

    const diagnostic = await manager.control('test', { destinationId: 'remote-main' });
    expect(diagnostic.destinations[0].ok).toBe(true);
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, diagnosticOptions] = fetchMock.mock.calls[0] as [string, RequestInit];
    const diagnosticPayload = JSON.parse(diagnosticOptions.body as string);
    expect(diagnosticPayload[0]).toEqual(expect.objectContaining({
      eventType: 'aetheros.delivery.test',
      serviceVersion: '1.0.0',
      diagnostic: expect.objectContaining({
        destinationId: 'remote-main',
      }),
    }));

    const resume = await manager.control('resume', { destinationId: 'remote-main' });
    expect(resume.destinations[0]).toEqual(expect.objectContaining({
      ok: true,
      runtime: expect.objectContaining({
        paused: false,
      }),
    }));

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    await manager.enqueue({ msg: 'flush-me' });
    const flush = await manager.control('flush', { destinationId: 'remote-main' });
    expect(flush.destinations[0].ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    await manager.close();
  });

  it('applies global HTTP delivery controls only to non-rule-only destinations', async () => {
    const manager = new HttpDeliveryManager(
      [
        {
          id: 'visible',
          url: 'https://logs.example.com/intake',
        },
        {
          id: 'hidden',
          url: 'https://logs.example.com/intake',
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

  it('reports failed HTTP flush controls when delivery does not drain', async () => {
    fetchMock.mockResolvedValue(new Response('collector down', { status: 503 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await manager.enqueue({ msg: 'needs-flush' });

    const flush = await manager.control('flush', { destinationId: 'remote-main' });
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

  it('tracks consecutive failures and resets health after a successful delivery', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }))
      .mockResolvedValueOnce(new Response('{}', { status: 202 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await manager.enqueue({ msg: 'first-failure' });

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'degraded',
      consecutiveFailures: 1,
      failedBatches: 1,
    }));

    await manager.enqueue({ msg: 'recovered' });

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      health: 'healthy',
      consecutiveFailures: 0,
      sentEvents: 1,
    }));

    await manager.close();
  });

  it('opens the HTTP delivery circuit breaker after repeated failures and resumes once reset', async () => {
    const spilloverPath = createTempDir();
    fetchMock.mockResolvedValue(new Response('collector down', { status: 503 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await manager.enqueue({ msg: 'trip-breaker' });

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

    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 202 }));

    const resume = await manager.control('resume', { destinationId: 'remote-main' });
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

  it('does not duplicate HTTP spillover entries when replay fails terminally', async () => {
    const spilloverPath = createTempDir();
    fetchMock.mockResolvedValue(new Response('collector down', { status: 503 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await manager.enqueue({ msg: 'needs-replay' });

    await expect.poll(() => manager.getRuntimeState().destinations[0].spillover.storedItems).toBe(1);

    const replay = await manager.control('replay', { destinationId: 'remote-main' });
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

  it('spools failed HTTP batches to disk and replays them on demand', async () => {
    const spilloverPath = createTempDir();
    fetchMock
      .mockResolvedValueOnce(new Response('collector down', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 202 }));

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await manager.enqueue({ msg: 'needs-replay' });

    await expect.poll(() => manager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      failedBatches: 1,
      sentEvents: 0,
      droppedEvents: 0,
      spillover: expect.objectContaining({
        enabled: true,
        storedItems: 1,
        spooledEvents: 1,
      }),
    }));

    const replay = await manager.control('replay', { destinationId: 'remote-main' });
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

  it('skips empty HTTP replay sends when spillover recovery removes corrupt files', async () => {
    const spilloverPath = createTempDir();
    const corruptDir = path.join(spilloverPath, 'default', 'http', 'remote-main');
    fs.mkdirSync(corruptDir, { recursive: true });
    fs.writeFileSync(path.join(corruptDir, '0000000000000-000001-1.json'), '{not json', 'utf8');

    const manager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    const replay = await manager.control('replay', { destinationId: 'remote-main' });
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

  it('recovers existing spillover files after restart and supports purging them', async () => {
    const spilloverPath = createTempDir();
    fetchMock.mockResolvedValueOnce(new Response('collector down', { status: 503 }));

    const firstManager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    await firstManager.enqueue({ msg: 'persist-me' });

    await expect.poll(() => firstManager.getRuntimeState().destinations[0].spillover.storedItems).toBe(1);
    await firstManager.close();

    fetchMock.mockReset();

    const recoveredManager = new HttpDeliveryManager(
      [
        {
          id: 'remote-main',
          url: 'https://logs.example.com/intake',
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

    expect(recoveredManager.getRuntimeState().destinations[0]).toEqual(expect.objectContaining({
      spillover: expect.objectContaining({
        storedItems: 1,
        recoveredItems: 1,
      }),
    }));

    const purge = await recoveredManager.control('purge', { destinationId: 'remote-main' });
    expect(purge.destinations[0]).toEqual(expect.objectContaining({
      ok: true,
      action: 'purge',
      runtime: expect.objectContaining({
        spillover: expect.objectContaining({
          storedItems: 0,
          purgedEvents: 1,
        }),
      }),
    }));

    await recoveredManager.close();
  });
});
