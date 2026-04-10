import type { FastifyInstance } from 'fastify';
import type { AdminConfig } from '../../config/schema.js';
import type { OperatorUiSseEventEnvelope, OperatorUiSseEventMap } from '../../shared/api-types.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { SseService } from '../services/sse.js';

const STREAM_HEADERS = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  connection: 'keep-alive',
  'x-accel-buffering': 'no',
} as const;
const SSE_POLL_INTERVAL_MS = 1000;
const SSE_KEEP_ALIVE_MS = 15000;
const DEFAULT_SSE_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const MAX_SSE_CONNECTIONS = 50;
const SSE_CONNECTION_LIMIT_RETRY_MS = 5000;

interface SseRouteOptions {
  getAdminConfig?: () => AdminConfig | undefined;
  registerLongLivedConnection?: (close: () => void) => () => void;
}

export function resolveSseRouteSettings(adminConfig: AdminConfig | undefined): {
  idleTimeoutMs: number;
  maxConnections: number;
} {
  const configuredIdleTimeoutMs = adminConfig?.http?.sse?.idleTimeoutMs;
  const idleTimeoutMs = typeof configuredIdleTimeoutMs === 'number'
    && Number.isInteger(configuredIdleTimeoutMs)
    && configuredIdleTimeoutMs > 0
    ? configuredIdleTimeoutMs
    : DEFAULT_SSE_IDLE_TIMEOUT_MS;

  return {
    idleTimeoutMs,
    maxConnections: MAX_SSE_CONNECTIONS,
  };
}

export function registerSseRoutes(
  app: FastifyInstance,
  sseService: SseService,
  options: SseRouteOptions = {},
): void {
  let activeConnections = 0;

  app.get('/sse', {
    schema: getAdminRouteSchema('getOperatorUiSse'),
  }, async (request, reply) => {
    const { idleTimeoutMs, maxConnections } = resolveSseRouteSettings(options.getAdminConfig?.());
    if (activeConnections >= maxConnections) {
      reply.hijack();
      reply.raw.writeHead(200, STREAM_HEADERS);
      reply.raw.flushHeaders?.();
      reply.raw.write(`retry: ${SSE_CONNECTION_LIMIT_RETRY_MS}\n`);
      reply.raw.write(': connection limit reached\n\n');
      reply.raw.end();
      return;
    }

    const session = sseService.createSession();
    reply.hijack();
    reply.raw.writeHead(200, STREAM_HEADERS);
    reply.raw.flushHeaders?.();

    activeConnections += 1;
    let closed = false;
    let connectionCounted = true;
    let pumpPromise: Promise<void> | null = null;
    let pollTimer: NodeJS.Timeout | null = null;
    let keepAliveTimer: NodeJS.Timeout | null = null;
    let idleTimeoutTimer: NodeJS.Timeout | null = null;
    let unregisterLongLivedConnection: (() => void) | null = null;

    const writeEvent = (event: OperatorUiSseEventEnvelope): void => {
      if (closed) {
        return;
      }

      try {
        if (event.event === 'ready') {
          const ready = event.data as OperatorUiSseEventMap['ready'];
          reply.raw.write(`retry: ${ready.retryMs}\n`);
        }
        reply.raw.write(`event: ${event.event}\n`);
        reply.raw.write(`data: ${JSON.stringify(event.data)}\n\n`);
      } catch {
        close();
      }
    };

    const schedulePump = (delayMs: number): void => {
      if (closed || pollTimer) {
        return;
      }

      pollTimer = setTimeout(() => {
        pollTimer = null;
        void pump().catch(() => {
          close();
        });
      }, delayMs);
      pollTimer.unref?.();
    };

    const close = (): void => {
      if (closed) {
        return;
      }

      closed = true;
      request.raw.off?.('close', close);
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      if (keepAliveTimer) {
        clearInterval(keepAliveTimer);
        keepAliveTimer = null;
      }
      if (idleTimeoutTimer) {
        clearTimeout(idleTimeoutTimer);
        idleTimeoutTimer = null;
      }
      if (unregisterLongLivedConnection) {
        unregisterLongLivedConnection();
        unregisterLongLivedConnection = null;
      }
      if (connectionCounted) {
        activeConnections -= 1;
        connectionCounted = false;
      }
      session.close();
      try {
        if (!reply.raw.writableEnded) {
          reply.raw.end();
        }
      } catch {
        // Ignore double-close races from socket teardown.
      }
    };

    const pump = async (): Promise<void> => {
      if (closed) {
        return;
      }

      if (pumpPromise) {
        return pumpPromise;
      }

      pumpPromise = (async () => {
        try {
          const events = await session.poll();
          if (closed) {
            return;
          }

          for (const event of events) {
            if (closed) {
              break;
            }
            writeEvent(event);
          }
        } catch {
          close();
          return;
        } finally {
          pumpPromise = null;
          if (!closed) {
            schedulePump(SSE_POLL_INTERVAL_MS);
          }
        }
      })();

      return pumpPromise;
    };

    unregisterLongLivedConnection = options.registerLongLivedConnection?.(close) ?? null;
    request.raw.once('close', close);
    keepAliveTimer = setInterval(() => {
      if (!closed) {
        try {
          reply.raw.write(': keep-alive\n\n');
        } catch {
          close();
        }
      }
    }, SSE_KEEP_ALIVE_MS);
    keepAliveTimer.unref?.();
    idleTimeoutTimer = setTimeout(() => {
      close();
    }, idleTimeoutMs);
    idleTimeoutTimer.unref?.();
    writeEvent(session.getReadyEvent());
    if (!closed) {
      schedulePump(0);
    }
  });
}
