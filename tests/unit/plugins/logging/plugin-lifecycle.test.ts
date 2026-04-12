import pino from 'pino';
import { describe, expect, it, vi } from 'vitest';
import type { PlugContext, PlugRequest, PlugResponse } from '../../../../src/core/context.js';
import { closeChannelRuntime } from '../../../../src/plugins/logging/channel-runtime.js';
import {
  buildLoggingPluginRuntimeState,
  createLoggingPluginState,
  initializeLoggingPluginState,
  resetLoggingPluginState,
  resolveEffectiveLoggingPolicy,
} from '../../../../src/plugins/logging/plugin-lifecycle.js';

function createMockContext(): PlugContext {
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
    request,
    response,
    state: new Map(),
    targetUrl: 'http://localhost:8080',
    skipProxy: false,
    error: null,
    logger: pino({ enabled: false }),
    timing: {
      pluginDurations: new Map(),
      pluginErrors: new Set(),
      proxyDuration: 0,
      totalDuration: 0,
      requestBytes: 0,
      responseBytes: 0,
    },
    raw: {
      req: {} as PlugContext['raw']['req'],
      res: {} as PlugContext['raw']['res'],
    },
  };
}

describe('logging plugin lifecycle helpers', () => {
  it('rejects request-scoped overrides that would change runtime topology', async () => {
    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {});

    try {
      const ctx = createMockContext();
      ctx.state.set('_pluginConfig.logging', {
        outputs: {
          stdout: {
            format: 'pretty',
          },
        },
      });

      expect(() => resolveEffectiveLoggingPolicy(state, ctx)).toThrow(
        'Request-scoped logging overrides cannot change runtime-compiled outputs or delivery settings',
      );
    } finally {
      await resetLoggingPluginState(state);
    }
  });

  it('reuses the request policy that body-handling already resolved earlier in the request', async () => {
    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {
      preset: 'service',
    });

    try {
      const ctx = createMockContext();
      const cachedPolicy = {
        ...state.policy,
        capture: {
          ...state.policy.capture,
          response: {
            ...state.policy.capture.response,
            enabled: false,
          },
        },
      };

      ctx.state.set('_pluginConfig.logging', {
        capture: {
          response: { enabled: false },
        },
      });
      ctx.state.set('_pluginPolicy.logging', cachedPolicy);

      const effective = resolveEffectiveLoggingPolicy(state, ctx);
      expect(effective).toBe(cachedPolicy);
    } finally {
      await resetLoggingPluginState(state);
    }
  });

  it('applies request-scoped audit enable overrides without mutating the base policy', async () => {
    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {
      audit: {
        enabled: false,
      },
    });

    try {
      const ctx = createMockContext();
      ctx.state.set('_logging.audit.enabled', true);

      const effective = resolveEffectiveLoggingPolicy(state, ctx);
      expect(effective.audit.enabled).toBe(true);
      expect(state.policy.audit.enabled).toBe(false);
    } finally {
      await resetLoggingPluginState(state);
    }
  });

  it('reports disabled inspector stats in runtime snapshots when inspector is off', async () => {
    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {
      inspector: {
        enabled: false,
      },
    });

    try {
      expect(buildLoggingPluginRuntimeState(state).inspector).toEqual({
        enabled: false,
        bufferSize: 0,
        currentCount: 0,
        totalCaptured: 0,
        oldestSeq: null,
        newestSeq: null,
      });
    } finally {
      await resetLoggingPluginState(state);
    }
  });

  it('awaits logger flush and still closes sibling outputs when one close fails', async () => {
    let flushed = false;
    const logger = pino({ enabled: false });
    vi.spyOn(logger, 'flush').mockImplementation((callback?: (error?: Error) => void) => {
      setTimeout(() => {
        flushed = true;
        callback?.();
      }, 5);
      return logger;
    });
    const httpClose = vi.fn(async () => {
      if (!flushed) {
        throw new Error('flush not awaited');
      }

      throw new Error('http close failed');
    });
    const otlpClose = vi.fn(async () => {
      if (!flushed) {
        throw new Error('flush not awaited');
      }
    });
    const sinkClose = vi.fn(async () => {
      if (!flushed) {
        throw new Error('flush not awaited');
      }
    });

    let failure: AggregateError | null = null;
    try {
      await closeChannelRuntime({
        logger,
        httpDeliveryManager: { close: httpClose },
        otlpDeliveryManager: { close: otlpClose },
        sinks: [{
          instance: {
            close: sinkClose,
          },
        }],
      });
    } catch (error) {
      if (error instanceof AggregateError) {
        failure = error;
      } else {
        throw error;
      }
    }

    expect(failure).toBeInstanceOf(AggregateError);
    expect(Array.from(failure!.errors, (error) => error instanceof Error ? error.message : String(error))).toContain('http close failed');
    expect(Array.from(failure!.errors, (error) => error instanceof Error ? error.message : String(error))).not.toContain('flush not awaited');
    expect(logger.flush).toHaveBeenCalledTimes(1);
    expect(httpClose).toHaveBeenCalledTimes(1);
    expect(otlpClose).toHaveBeenCalledTimes(1);
    expect(sinkClose).toHaveBeenCalledTimes(1);
  });

  it('uses the configured shutdown flush timeout only during plugin teardown', async () => {
    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
      delivery: {
        shutdownFlushTimeoutMs: 10,
      },
    });

    try {
      const closeSpy = vi.spyOn(
        state.defaultRuntime.httpDeliveryManager as object as {
          close(options?: { flushTimeoutMs?: number }): Promise<void>;
        },
        'close',
      ).mockResolvedValue(undefined);

      await resetLoggingPluginState(state);

      expect(closeSpy).toHaveBeenCalledWith({ flushTimeoutMs: 10 });
    } finally {
      await resetLoggingPluginState(state);
    }
  });
});
