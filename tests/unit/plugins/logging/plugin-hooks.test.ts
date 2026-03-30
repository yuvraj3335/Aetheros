import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Logger } from 'pino';
import type { PlugContext, PlugRequest, PlugResponse } from '../../../../src/core/context.js';
import {
  createLoggingPluginState,
  initializeLoggingPluginState,
  resetLoggingPluginState,
} from '../../../../src/plugins/logging/plugin-lifecycle.js';
import { runLoggingOnResponse } from '../../../../src/plugins/logging/plugin-hooks.js';
import {
  registerLoggingProcessor,
  resetLoggingProcessorRegistry,
} from '../../../../src/plugins/logging/processors.js';
import {
  registerLoggingSink,
  resetLoggingSinkRegistry,
} from '../../../../src/plugins/logging/sinks.js';

function createMockLogger(): Logger {
  const logger = {
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: vi.fn(),
    flush: vi.fn(),
  } as unknown as Logger;

  (logger.child as ReturnType<typeof vi.fn>).mockReturnValue(logger);
  return logger;
}

function createMockContext(): { ctx: PlugContext; logger: Logger } {
  const logger = createMockLogger();

  const request: PlugRequest = {
    id: 'req-123',
    correlationId: 'corr-123',
    traceId: 'trace-123',
    spanId: 'span-123',
    method: 'GET',
    url: '/orders',
    path: '/orders',
    query: {},
    headers: {},
    clientIp: '127.0.0.1',
    body: null,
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
    ctx: {
      request,
      response,
      state: new Map(),
      targetUrl: 'http://localhost:8080',
      skipProxy: false,
      error: null,
      logger,
      timing: {
        pluginDurations: new Map(),
        proxyDuration: 0,
        totalDuration: 0,
      },
      raw: {
        req: {} as PlugContext['raw']['req'],
        res: {} as PlugContext['raw']['res'],
      },
    },
    logger,
  };
}

describe('logging plugin hook helpers', () => {
  beforeEach(() => {
    resetLoggingProcessorRegistry();
    resetLoggingSinkRegistry();
  });

  it('keeps audit emission fail-open when default-channel processors throw', async () => {
    const auditEnqueue = vi.fn().mockResolvedValue(undefined);

    registerLoggingProcessor({
      type: 'broken-processor',
      create() {
        return {
          process() {
            throw new Error('processor exploded');
          },
        };
      },
    });

    registerLoggingSink({
      type: 'audit-collector',
      create() {
        return {
          enqueue: auditEnqueue,
          async control(action) {
            return { action, destinations: [] };
          },
          getRuntimeState() {
            return {
              supportedActions: ['pause', 'resume', 'flush', 'test'],
              destinations: [],
            };
          },
          async close() {},
        };
      },
    });

    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {
      outputs: {
        stdout: { enabled: true, format: 'json' },
      },
      processors: [
        {
          id: 'broken-default-processor',
          type: 'broken-processor',
        },
      ],
      audit: {
        enabled: true,
        include: {
          response: true,
        },
        processors: [],
        outputs: {
          stdout: { enabled: false },
          sinks: [
            {
              id: 'audit-collector',
              type: 'audit-collector',
            },
          ],
        },
      },
    });

    try {
      const { ctx, logger } = createMockContext();
      await expect(runLoggingOnResponse(state, ctx)).resolves.toBeUndefined();

      expect(auditEnqueue).toHaveBeenCalledWith(expect.objectContaining({
        canonical: expect.objectContaining({
          channel: 'audit',
          eventType: 'http.response',
        }),
      }), undefined);
      expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
        channel: 'default',
        hook: 'onResponse',
        err: expect.any(Error),
      }), 'Logging channel emission failed');
    } finally {
      await resetLoggingPluginState(state);
    }
  });
});
