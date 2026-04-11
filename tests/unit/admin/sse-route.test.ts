import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminServer } from '../../../src/admin/server.js';
import type { AetherosConfig, RuleConfig } from '../../../src/config/schema.js';
import { resolveSseRouteSettings } from '../../../src/admin/routes/sse.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';
import type { CapturedEvent } from '../../../src/plugins/logging/event-inspector.js';
import type { RuleMatchStats } from '../../../src/rules/engine.js';

function createBaseConfig(): AetherosConfig {
  return {
    server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [
      {
        id: 'rule-1',
        plugin: 'logging',
        match: { path: '/orders' },
      },
    ],
  };
}

function createDeliveryHealth(status: 'healthy' | 'degraded') {
  return {
    overallHealth: status,
    pressure: status === 'healthy' ? 'nominal' : 'elevated',
    channels: {
      default: {
        enabled: true,
        overallHealth: status,
        pressure: status === 'healthy' ? 'nominal' : 'elevated',
        pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' },
        totalDestinations: 1,
        activeDestinations: status === 'healthy' ? 1 : 0,
        pausedDestinations: 0,
        retryingDestinations: status === 'healthy' ? 0 : 1,
        degradedDestinations: status === 'healthy' ? 0 : 1,
        saturatedDestinations: 0,
        queuedDestinations: 1,
        totalQueueSize: status === 'healthy' ? 2 : 12,
        totalQueuedBytes: status === 'healthy' ? 512 : 4096,
        totalSpooledItems: 0,
        totalSpooledBytes: 0,
        acceptedEvents: 24,
        sentEvents: status === 'healthy' ? 22 : 18,
        droppedEvents: status === 'healthy' ? 0 : 2,
        filteredEvents: 0,
        maxQueueUtilizationPct: status === 'healthy' ? 8 : 62,
        transports: {
          http: {
            configured: true,
            overallHealth: status,
            pressure: status === 'healthy' ? 'nominal' : 'elevated',
            pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' },
            destinationCount: 1,
            activeDestinations: status === 'healthy' ? 1 : 0,
            pausedDestinations: 0,
            retryingDestinations: status === 'healthy' ? 0 : 1,
            degradedDestinations: status === 'healthy' ? 0 : 1,
            saturatedDestinations: 0,
            queuedDestinations: 1,
            totalQueueSize: status === 'healthy' ? 2 : 12,
            totalQueuedBytes: status === 'healthy' ? 512 : 4096,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 24,
            sentEvents: status === 'healthy' ? 22 : 18,
            droppedEvents: status === 'healthy' ? 0 : 2,
            filteredEvents: 0,
            maxQueueUtilizationPct: status === 'healthy' ? 8 : 62,
            destinations: [{
              id: 'primary-http',
              transport: 'http',
              health: status,
              pressure: status === 'healthy' ? 'nominal' : 'elevated',
              queueSize: status === 'healthy' ? 2 : 12,
              queuedBytes: status === 'healthy' ? 512 : 4096,
              queueUtilizationPct: status === 'healthy' ? 8 : 62,
              spilloverEnabled: false,
              spooledItems: 0,
              spooledBytes: 0,
              spilloverUtilizationPct: 0,
              acceptedEvents: 24,
              sentEvents: status === 'healthy' ? 22 : 18,
              droppedEvents: status === 'healthy' ? 0 : 2,
              filteredEvents: 0,
              consecutiveFailures: status === 'healthy' ? 0 : 3,
            }],
          },
          otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
          sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
        },
      },
      audit: {
        enabled: false,
        overallHealth: 'disabled',
        pressure: 'idle',
        pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' },
        totalDestinations: 0,
        activeDestinations: 0,
        pausedDestinations: 0,
        retryingDestinations: 0,
        degradedDestinations: 0,
        saturatedDestinations: 0,
        queuedDestinations: 0,
        totalQueueSize: 0,
        totalQueuedBytes: 0,
        totalSpooledItems: 0,
        totalSpooledBytes: 0,
        acceptedEvents: 0,
        sentEvents: 0,
        droppedEvents: 0,
        filteredEvents: 0,
        maxQueueUtilizationPct: 0,
        transports: {
          http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
          otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
          sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
        },
      },
    },
  };
}

function createStats(events: CapturedEvent[]) {
  return {
    enabled: true,
    bufferSize: 200,
    currentCount: events.length,
    totalCaptured: events.length,
    oldestSeq: events.length ? events[events.length - 1].seq : null,
    newestSeq: events.length ? events[0].seq : null,
  };
}

function createRuntimeState(status: 'healthy' | 'degraded', events: CapturedEvent[]) {
  return {
    deliveryHealth: createDeliveryHealth(status),
    channels: {
      default: {
        sampling: {
          policy: { successRate: 1, errorRate: 1, slowRequests: { thresholdMs: 5000, rate: 1, level: 'warn' } },
          counters: { totalRequests: 10, sampledResponses: 10, droppedBySuccessRate: 0, droppedByErrorRate: 0, droppedBySlowRate: 0 },
        },
      },
      audit: {},
    },
    spilloverOperations: {
      summary: {
        totalSpooledItems: 0,
        totalSpooledBytes: 0,
        replayableDestinations: 0,
        blockedDestinations: 0,
      },
      destinations: [],
    },
    inspector: createStats(events),
  };
}

function createEvent(seq: number, path: string): CapturedEvent {
  return {
    seq,
    capturedAt: new Date(Date.UTC(2026, 2, 29, 12, 0, seq)).toISOString(),
    channel: 'http',
    eventType: 'http.response',
    level: 'info',
    method: 'GET',
    path,
    statusCode: 200,
    durationMs: 32,
    event: { path, seq },
  };
}

function createStreamingPlugin(
  runtimeStateRef: { current: ReturnType<typeof createRuntimeState> },
  eventsRef: { current: CapturedEvent[] },
): Plugin {
  return {
    metadata: {
      name: 'logging',
      version: '1.0.0',
      description: 'logging plugin',
      priority: 90,
    },
    onInit: vi.fn().mockResolvedValue(undefined),
    onDestroy: vi.fn().mockResolvedValue(undefined),
    getRuntimeState: vi.fn(() => runtimeStateRef.current),
    controlRuntime: vi.fn(async (action, payload) => {
      if (action !== 'inspector-query') {
        return { ok: true };
      }

      const query = (payload ?? {}) as { since?: number; limit?: number };
      const since = typeof query.since === 'number' ? query.since : null;
      const limit = typeof query.limit === 'number' ? query.limit : 500;
      const filtered = eventsRef.current.filter((event) => since == null || event.seq > since).slice(0, limit);

      return {
        ok: true,
        events: filtered,
        stats: createStats(eventsRef.current),
      };
    }),
  };
}

async function readSseEvents(
  response: Response,
  options: {
    predicate: (events: Array<{ event: string; data: unknown }>) => boolean;
    timeoutMs?: number;
  },
): Promise<Array<{ event: string; data: unknown }>> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Expected an SSE response body');
  }

  const decoder = new TextDecoder();
  const events: Array<{ event: string; data: unknown }> = [];
  let buffer = '';
  const deadline = Date.now() + (options.timeoutMs ?? 8000);

  while (Date.now() < deadline) {
    const next = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        const timeout = setTimeout(() => {
          clearTimeout(timeout);
          reject(new Error('Timed out waiting for SSE events'));
        }, Math.max(1, deadline - Date.now()));
      }),
    ]);

    if (next.done) {
      break;
    }

    buffer += decoder.decode(next.value, { stream: true });
    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const rawEvent = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const parsed = parseSseFrame(rawEvent);
      if (parsed) {
        events.push(parsed);
      }
      if (options.predicate(events)) {
        await reader.cancel();
        return events;
      }
      boundary = buffer.indexOf('\n\n');
    }
  }

  await reader.cancel();
  return events;
}

function parseSseFrame(frame: string): { event: string; data: unknown } | null {
  const lines = frame.split('\n');
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(':') || line.startsWith('retry:')) {
      continue;
    }
    if (line.startsWith('event:')) {
      eventName = line.slice('event:'.length).trim();
      continue;
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trim());
    }
  }

  if (!dataLines.length) {
    return null;
  }

  return {
    event: eventName,
    data: JSON.parse(dataLines.join('\n')),
  };
}

describe('Admin SSE route', () => {
  let registry: PluginRegistry;
  let admin: AdminServer;
  let eventsRef: { current: CapturedEvent[] };
  let runtimeStateRef: { current: ReturnType<typeof createRuntimeState> };
  let rulesRef: { current: RuleConfig[] };
  let ruleStatsRef: { current: RuleMatchStats[] };

  beforeEach(async () => {
    registry = new PluginRegistry();
    eventsRef = { current: [createEvent(1, '/orders')] };
    runtimeStateRef = { current: createRuntimeState('healthy', eventsRef.current) };
    rulesRef = { current: [...createBaseConfig().rules] };
    ruleStatsRef = { current: [{ id: 'rule-1', plugin: 'logging', enabled: true, totalMatches: 1, lastMatchAt: Date.now() }] };

    registry.register(createStreamingPlugin(runtimeStateRef, eventsRef));
    await registry.updateConfig('logging', { preset: 'service' });

    admin = new AdminServer({
      host: '127.0.0.1',
      port: 0,
      registry,
      config: createBaseConfig(),
      rulesGetter: () => rulesRef.current,
      ruleStatsGetter: () => ruleStatsRef.current,
    });

    await admin.start();
  });

  afterEach(async () => {
    await admin.stop().catch(() => undefined);
  });

  it('uses the default 30 minute idle timeout and applies config overrides', () => {
    expect(resolveSseRouteSettings(undefined)).toEqual({
      idleTimeoutMs: 30 * 60 * 1000,
      maxConnections: 50,
    });

    expect(resolveSseRouteSettings({
      port: 9090,
      enabled: true,
      http: {
        sse: {
          idleTimeoutMs: 2_500,
        },
      },
    })).toEqual({
      idleTimeoutMs: 2_500,
      maxConnections: 50,
    });
  });

  it('streams typed realtime events and emits deltas after runtime changes', async () => {
    const baseUrl = `http://127.0.0.1:${admin.address?.port}`;
    const response = await fetch(`${baseUrl}/sse`);

    expect(response.ok).toBe(true);
    expect(response.headers.get('content-type')).toContain('text/event-stream');

    const initialEvents = await readSseEvents(response, {
      predicate: (events) => {
        const names = events.map((event) => event.event);
        return ['ready', 'health', 'delivery-health', 'metrics-snapshot', 'rules-stats', 'events']
          .every((name) => names.includes(name));
      },
    });

    expect(initialEvents.find((event) => event.event === 'ready')?.data).toMatchObject({
      retryMs: 1500,
      fallbackPollMs: 15000,
    });
    expect(initialEvents.find((event) => event.event === 'events')?.data).toMatchObject({
      snapshot: true,
      recent: {
        events: [expect.objectContaining({ seq: 1, path: '/orders' })],
      },
    });

    eventsRef.current = [createEvent(2, '/checkout'), ...eventsRef.current];
    runtimeStateRef.current = createRuntimeState('degraded', eventsRef.current);
    ruleStatsRef.current = [{ id: 'rule-1', plugin: 'logging', enabled: true, totalMatches: 3, lastMatchAt: Date.now() }];

    const deltaResponse = await fetch(`${baseUrl}/sse`);
    const deltaEvents = await readSseEvents(deltaResponse, {
      predicate: (events) => {
        const names = events.map((event) => event.event);
        return names.includes('health-transitions') && names.includes('events') && names.includes('rules-stats');
      },
    });

    expect(deltaEvents.find((event) => event.event === 'events')?.data).toMatchObject({
      snapshot: true,
      recent: {
        events: expect.arrayContaining([expect.objectContaining({ seq: 2, path: '/checkout' })]),
      },
    });
    expect(deltaEvents.find((event) => event.event === 'delivery-health')?.data).toMatchObject({
      plugin: {
        runtime: {
          deliveryHealth: {
            overallHealth: 'degraded',
          },
        },
      },
    });
    expect(deltaEvents.find((event) => event.event === 'rules-stats')?.data).toMatchObject({
      rules: [expect.objectContaining({ stats: expect.objectContaining({ totalMatches: 3 }) })],
    });
    expect(deltaEvents.find((event) => event.event === 'health-transitions')?.data).toMatchObject({
      transitions: [expect.objectContaining({ to: 'degraded', destinationId: 'primary-http' })],
    });
  }, 15000);

  it('closes idle SSE sessions after the configured timeout', async () => {
    await admin.stop();
    admin = new AdminServer({
      host: '127.0.0.1',
      port: 0,
      registry,
      config: {
        ...createBaseConfig(),
        admin: {
          ...createBaseConfig().admin,
          http: {
            sse: {
              idleTimeoutMs: 75,
            },
          },
        },
      },
      rulesGetter: () => rulesRef.current,
      ruleStatsGetter: () => ruleStatsRef.current,
    });
    await admin.start();

    const baseUrl = `http://127.0.0.1:${admin.address?.port}`;
    const response = await fetch(`${baseUrl}/sse`);

    await expect(Promise.race([
      response.text(),
      new Promise<string>((_, reject) => {
        const timeout = setTimeout(() => {
          clearTimeout(timeout);
          reject(new Error('Timed out waiting for the SSE stream to close'));
        }, 1500);
      }),
    ])).resolves.toContain('event: ready');
  }, 5000);

  it('caps concurrent SSE sessions at 50 connections', async () => {
    const baseUrl = `http://127.0.0.1:${admin.address?.port}`;
    const responses: Response[] = [];

    try {
      for (let index = 0; index < 50; index += 1) {
        responses.push(await fetch(`${baseUrl}/sse`));
      }

      expect(responses.every((response) => response.ok)).toBe(true);

      const overflowResponse = await fetch(`${baseUrl}/sse`);
      const overflowBody = await Promise.race([
        overflowResponse.text(),
        new Promise<string>((_, reject) => {
          const timeout = setTimeout(() => {
            clearTimeout(timeout);
            reject(new Error('Timed out waiting for the capped SSE stream to close'));
          }, 1500);
        }),
      ]);

      expect(overflowResponse.ok).toBe(true);
      expect(overflowBody).toContain('retry: 5000');
      expect(overflowBody).not.toContain('event: ready');
    } finally {
      await Promise.all(responses.map(async (response) => {
        try {
          await response.body?.cancel();
        } catch {
          // Ignore teardown races while closing the test streams.
        }
      }));
    }
  }, 10000);
});
