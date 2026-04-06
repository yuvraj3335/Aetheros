import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { AdminServer } from '../../src/admin/server.js';
import type { AetherosConfig } from '../../src/config/schema.js';
import type { CapturedEvent } from '../../src/plugins/logging/event-inspector.js';
import type { Plugin } from '../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../src/plugins/registry.js';

const logger = pino({ level: 'silent' });

function createBaseConfig(): AetherosConfig {
  return {
    server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [],
  };
}

function createEvent(seq: number): CapturedEvent {
  return {
    seq,
    capturedAt: new Date(Date.UTC(2026, 2, 31, 12, 0, seq)).toISOString(),
    channel: 'http',
    eventType: 'http.response',
    level: 'info',
    method: 'GET',
    path: `/orders/${seq}`,
    statusCode: 200,
    durationMs: 25,
    event: { seq },
  };
}

function createStreamingPlugin(eventsRef: { current: CapturedEvent[] }): Plugin {
  return {
    metadata: {
      name: 'logging',
      version: '1.0.0',
      description: 'logging plugin',
      priority: 90,
    },
    onInit: async () => undefined,
    onDestroy: async () => undefined,
    getRuntimeState: () => ({
      deliveryHealth: {
        overallHealth: 'healthy',
        pressure: 'nominal',
        channels: {
          default: {
            enabled: true,
            overallHealth: 'healthy',
            pressure: 'nominal',
            pressurePolicy: {
              overflow: 'drop-newest',
              requestPathBehavior: 'never-block',
              queueFullBehavior: 'drop-newest',
            },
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
              http: {
                configured: false,
                overallHealth: 'unconfigured',
                pressure: 'idle',
                pressurePolicy: {
                  overflow: 'drop-newest',
                  requestPathBehavior: 'never-block',
                  queueFullBehavior: 'drop-newest',
                },
                destinationCount: 0,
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
                destinations: [],
              },
              otlp: {
                configured: false,
                overallHealth: 'unconfigured',
                pressure: 'idle',
                pressurePolicy: {
                  overflow: 'drop-newest',
                  requestPathBehavior: 'never-block',
                  queueFullBehavior: 'drop-newest',
                },
                destinationCount: 0,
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
                destinations: [],
              },
              sinks: {
                configured: false,
                overallHealth: 'unconfigured',
                pressure: 'idle',
                pressurePolicy: {
                  overflow: 'drop-newest',
                  requestPathBehavior: 'never-block',
                  queueFullBehavior: 'drop-newest',
                },
                destinationCount: 0,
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
                destinations: [],
              },
            },
          },
          audit: {
            enabled: false,
            overallHealth: 'disabled',
            pressure: 'idle',
            pressurePolicy: {
              overflow: 'drop-newest',
              requestPathBehavior: 'never-block',
              queueFullBehavior: 'drop-newest',
            },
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
              http: {
                configured: false,
                overallHealth: 'unconfigured',
                pressure: 'idle',
                pressurePolicy: {
                  overflow: 'drop-newest',
                  requestPathBehavior: 'never-block',
                  queueFullBehavior: 'drop-newest',
                },
                destinationCount: 0,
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
                destinations: [],
              },
              otlp: {
                configured: false,
                overallHealth: 'unconfigured',
                pressure: 'idle',
                pressurePolicy: {
                  overflow: 'drop-newest',
                  requestPathBehavior: 'never-block',
                  queueFullBehavior: 'drop-newest',
                },
                destinationCount: 0,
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
                destinations: [],
              },
              sinks: {
                configured: false,
                overallHealth: 'unconfigured',
                pressure: 'idle',
                pressurePolicy: {
                  overflow: 'drop-newest',
                  requestPathBehavior: 'never-block',
                  queueFullBehavior: 'drop-newest',
                },
                destinationCount: 0,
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
                destinations: [],
              },
            },
          },
        },
      },
      channels: {
        default: {
          sampling: {
            policy: {
              successRate: 1,
              errorRate: 1,
              slowRequests: {
                thresholdMs: 5000,
                rate: 1,
                level: 'warn',
              },
            },
            counters: {
              totalRequests: 1,
              sampledResponses: 1,
              droppedBySuccessRate: 0,
              droppedByErrorRate: 0,
              droppedBySlowRate: 0,
            },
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
      inspector: {
        enabled: true,
        bufferSize: 200,
        currentCount: eventsRef.current.length,
        totalCaptured: eventsRef.current.length,
        oldestSeq: eventsRef.current.at(-1)?.seq ?? null,
        newestSeq: eventsRef.current[0]?.seq ?? null,
      },
    }),
    controlRuntime: async (action, payload) => {
      if (action !== 'inspector-query') {
        return { ok: true };
      }

      const query = (payload ?? {}) as { since?: number; limit?: number };
      const since = typeof query.since === 'number' ? query.since : null;
      const limit = typeof query.limit === 'number' ? query.limit : 500;
      const events = eventsRef.current
        .filter((event) => since == null || event.seq > since)
        .slice(0, limit);

      return {
        ok: true,
        events,
        stats: {
          enabled: true,
          bufferSize: 200,
          currentCount: eventsRef.current.length,
          totalCaptured: eventsRef.current.length,
          oldestSeq: eventsRef.current.at(-1)?.seq ?? null,
          newestSeq: eventsRef.current[0]?.seq ?? null,
        },
      };
    },
  };
}

function readSseChunk(response: Response): Promise<ReadableStreamReadResult<Uint8Array>> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Expected SSE response body');
  }

  return Promise.race([
    reader.read(),
    new Promise<never>((_, reject) => {
      const timeout = setTimeout(() => {
        clearTimeout(timeout);
        reject(new Error('Timed out waiting for SSE data'));
      }, 2000);
    }),
  ]);
}

function waitForStop(stopPromise: Promise<void>, timeoutMs: number): Promise<void> {
  return Promise.race([
    stopPromise,
    new Promise<never>((_, reject) => {
      const timeout = setTimeout(() => {
        clearTimeout(timeout);
        reject(new Error(`Admin stop did not resolve within ${timeoutMs}ms`));
      }, timeoutMs);
    }),
  ]);
}

function httpKeepAliveRequest(baseUrl: string, agent: http.Agent): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = new URL('/health', baseUrl);
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: 'GET',
      agent,
    }, (res) => {
      res.resume();
      res.on('end', () => {
        resolve(res.statusCode ?? 0);
      });
    });

    req.on('error', reject);
    req.end();
  });
}

describe('AdminServer shutdown', () => {
  let admin: AdminServer | null = null;

  afterEach(async () => {
    await admin?.stop().catch(() => undefined);
    admin = null;
  });

  it('closes open SSE streams during shutdown instead of hanging indefinitely', async () => {
    const eventsRef = { current: [createEvent(1)] };
    const registry = new PluginRegistry();
    registry.register(createStreamingPlugin(eventsRef));
    await registry.updateConfig('logging', { preset: 'service' });

    admin = new AdminServer({
      host: '127.0.0.1',
      port: 0,
      logger,
      registry,
      config: {
        ...createBaseConfig(),
        admin: { port: 0, enabled: true },
      },
    });
    await admin.start();

    const baseUrl = `http://127.0.0.1:${admin.address?.port}`;
    const response = await fetch(`${baseUrl}/sse`);
    expect(response.ok).toBe(true);
    expect(response.headers.get('content-type')).toContain('text/event-stream');

    const firstChunk = await readSseChunk(response);
    expect(firstChunk.done).toBe(false);

    await waitForStop(admin.stop(100), 1000);
  });

  it('sweeps idle keep-alive admin connections during shutdown', async () => {
    const eventsRef = { current: [createEvent(1)] };
    const registry = new PluginRegistry();
    registry.register(createStreamingPlugin(eventsRef));
    await registry.updateConfig('logging', { preset: 'service' });

    admin = new AdminServer({
      host: '127.0.0.1',
      port: 0,
      logger,
      registry,
      config: {
        ...createBaseConfig(),
        admin: { port: 0, enabled: true },
      },
    });
    await admin.start();

    const baseUrl = `http://127.0.0.1:${admin.address?.port}`;
    const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

    try {
      const statusCode = await httpKeepAliveRequest(baseUrl, agent);
      expect(statusCode).toBe(200);
      expect(Object.keys(agent.freeSockets).length).toBeGreaterThan(0);

      await waitForStop(admin.stop(100), 1000);
    } finally {
      agent.destroy();
    }
  });
});
