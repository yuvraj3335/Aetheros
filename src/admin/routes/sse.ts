import type { FastifyInstance } from 'fastify';
import type { OperatorUiSseEventEnvelope, OperatorUiSseEventMap } from '../../shared/api-types.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { SseService } from '../services/sse.js';

const STREAM_HEADERS = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  connection: 'keep-alive',
  'x-accel-buffering': 'no',
} as const;

interface SseRouteOptions {
  registerLongLivedConnection?: (close: () => void) => () => void;
}

export function registerSseRoutes(
  app: FastifyInstance,
  sseService: SseService,
  options: SseRouteOptions = {},
): void {
  app.get('/sse', {
    schema: getAdminRouteSchema('getOperatorUiSse'),
  }, async (request, reply) => {
    reply.hijack();
    reply.raw.writeHead(200, STREAM_HEADERS);
    reply.raw.flushHeaders?.();

    const session = sseService.createSession();
    let closed = false;
    let pumping = false;
    let updateTimer: NodeJS.Timeout | null = null;
    let keepAliveTimer: NodeJS.Timeout | null = null;
    let unregisterLongLivedConnection: (() => void) | null = null;

    const writeEvent = (event: OperatorUiSseEventEnvelope): void => {
      if (closed) {
        return;
      }

      if (event.event === 'ready') {
        const ready = event.data as OperatorUiSseEventMap['ready'];
        reply.raw.write(`retry: ${ready.retryMs}\n`);
      }
      reply.raw.write(`event: ${event.event}\n`);
      reply.raw.write(`data: ${JSON.stringify(event.data)}\n\n`);
    };

    const pump = async (): Promise<void> => {
      if (closed || pumping) {
        return;
      }

      pumping = true;
      try {
        const events = await session.poll();
        for (const event of events) {
          writeEvent(event);
        }
      } finally {
        pumping = false;
      }
    };

    const close = (): void => {
      if (closed) {
        return;
      }

      closed = true;
      if (updateTimer) clearInterval(updateTimer);
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      if (unregisterLongLivedConnection) {
        unregisterLongLivedConnection();
        unregisterLongLivedConnection = null;
      }
      session.close();
      try {
        reply.raw.end();
      } catch {
        // Ignore double-close races from socket teardown.
      }
    };

    unregisterLongLivedConnection = options.registerLongLivedConnection?.(close) ?? null;
    request.raw.on('close', close);
    writeEvent(session.getReadyEvent());
    await pump();

    updateTimer = setInterval(() => {
      void pump();
    }, 1000);
    keepAliveTimer = setInterval(() => {
      if (!closed) {
        reply.raw.write(': keep-alive\n\n');
      }
    }, 15000);
  });
}
