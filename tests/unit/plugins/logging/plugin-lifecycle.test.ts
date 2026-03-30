import { describe, expect, it } from 'vitest';
import type { PlugContext, PlugRequest, PlugResponse } from '../../../../src/core/context.js';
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
    logger: {
      info() {},
      debug() {},
      warn() {},
      error() {},
      child() {
        return this;
      },
      flush() {},
    } as PlugContext['logger'],
    timing: {
      pluginDurations: new Map(),
      proxyDuration: 0,
      totalDuration: 0,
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
});
