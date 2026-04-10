import { beforeEach, describe, expect, it } from 'vitest';
import { createLoggingPlugin } from '../../../../src/plugins/logging.plugin.js';
import {
  createMockContext,
  resetLoggingPluginTestState,
  type RuntimeState,
} from './plugin-test-helpers.js';

describe('logging plugin sampling and inspector runtime', () => {
  beforeEach(() => {
    resetLoggingPluginTestState();
  });

  it('exposes effective sampling policy and counters in runtime state', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({
      preset: 'service',
      sampling: {
        successRate: 0.5,
        errorRate: 1.0,
        slowRequests: { thresholdMs: 3000, rate: 0.8 },
      },
    });

    const runtimeBefore = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtimeBefore.channels.default.sampling).toBeDefined();
    expect(runtimeBefore.channels.default.sampling.policy).toEqual({
      successRate: 0.5,
      errorRate: 1.0,
      slowRequests: { thresholdMs: 3000, rate: 0.8, level: 'warn' },
    });
    expect(runtimeBefore.channels.default.sampling.counters).toEqual({
      totalRequests: 0,
      sampledResponses: 0,
      droppedBySuccessRate: 0,
      droppedByErrorRate: 0,
      droppedBySlowRate: 0,
    });

    for (let i = 0; i < 100; i++) {
      const { ctx } = createMockContext({ id: `request-uuid-${i}-${String.fromCharCode(65 + (i % 26))}` });
      await plugin.onRequest?.(ctx);
      await plugin.onResponse?.(ctx);
    }

    const runtimeAfter = plugin.getRuntimeState?.() as RuntimeState;
    const counters = runtimeAfter.channels.default.sampling.counters;
    expect(counters.totalRequests).toBe(100);
    expect(counters.sampledResponses + counters.droppedBySuccessRate).toBe(100);
    expect(counters.sampledResponses).toBeGreaterThan(0);
    expect(counters.droppedBySuccessRate).toBeGreaterThan(0);
    expect(counters.droppedByErrorRate).toBe(0);
    expect(counters.droppedBySlowRate).toBe(0);

    await plugin.onDestroy?.();
  });

  it('tracks error sampling counters separately', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({
      preset: 'service',
      sampling: {
        successRate: 1.0,
        errorRate: 0.5,
      },
    });

    for (let i = 0; i < 100; i++) {
      const { ctx } = createMockContext({ id: `error-request-uuid-${i}-${String.fromCharCode(65 + (i % 26))}` });
      ctx.response.statusCode = 400;
      await plugin.onRequest?.(ctx);
      await plugin.onResponse?.(ctx);
    }

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    const counters = runtime.channels.default.sampling.counters;
    expect(counters.totalRequests).toBe(100);
    expect(counters.sampledResponses + counters.droppedByErrorRate).toBe(100);
    expect(counters.sampledResponses).toBeGreaterThan(0);
    expect(counters.droppedByErrorRate).toBeGreaterThan(0);
    expect(counters.droppedBySuccessRate).toBe(0);

    await plugin.onDestroy?.();
  });

  it('captures slow 5xx responses when the error rate is higher than the slow rate', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({
      preset: 'service',
      sampling: {
        successRate: 1.0,
        errorRate: 1.0,
        slowRequests: {
          thresholdMs: 0,
          rate: 0,
          level: 'warn',
        },
      },
    });

    const { ctx, logger } = createMockContext({ id: 'slow-500-request' });
    ctx.response.statusCode = 500;

    await plugin.onResponse?.(ctx);

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.channels.default.sampling.counters).toEqual(expect.objectContaining({
      totalRequests: 1,
      sampledResponses: 1,
      droppedByErrorRate: 0,
      droppedBySlowRate: 0,
    }));
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'http.response',
      statusCode: 500,
      slow: true,
    }));

    await plugin.onDestroy?.();
  });

  it('resets sampling counters on re-init', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({ preset: 'service', sampling: { successRate: 1.0 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const before = plugin.getRuntimeState?.() as RuntimeState;
    expect(before.channels.default.sampling.counters.totalRequests).toBe(1);

    await plugin.onInit?.({ preset: 'service', sampling: { successRate: 0.5 } });

    const after = plugin.getRuntimeState?.() as RuntimeState;
    expect(after.channels.default.sampling.counters.totalRequests).toBe(0);
    expect(after.channels.default.sampling.policy.successRate).toBe(0.5);

    await plugin.onDestroy?.();
  });

  it('exposes audit channel sampling state when audit is enabled', async () => {
    const plugin = createLoggingPlugin();

    await plugin.onInit?.({
      preset: 'service',
      sampling: { successRate: 1.0 },
      audit: {
        enabled: true,
        sampling: { successRate: 0.3 },
      },
    });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.channels.audit.sampling).toBeDefined();
    expect(runtime.channels.audit.sampling.policy.successRate).toBe(0.3);

    await plugin.onDestroy?.();
  });

  it('exposes inspector stats in runtime state with defaults', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service' });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.inspector).toBeDefined();
    expect(runtime.inspector.enabled).toBe(true);
    expect(runtime.inspector.bufferSize).toBe(200);
    expect(runtime.inspector.currentCount).toBe(0);
    expect(runtime.inspector.totalCaptured).toBe(0);

    await plugin.onDestroy?.();
  });

  it('captures events in the inspector buffer on request/response', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.inspector.currentCount).toBeGreaterThanOrEqual(1);
    expect(runtime.inspector.totalCaptured).toBeGreaterThanOrEqual(1);

    await plugin.onDestroy?.();
  });

  it('inspector-query returns captured events', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const result = await plugin.controlRuntime?.('inspector-query', {}) as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.events.length).toBeGreaterThanOrEqual(1);
    expect(result.stats.enabled).toBe(true);

    const evt = result.events[0];
    expect(evt.seq).toBeDefined();
    expect(evt.capturedAt).toBeDefined();
    expect(evt.channel).toBeDefined();
    expect(evt.eventType).toBeDefined();
    expect(evt.event).toBeDefined();

    await plugin.onDestroy?.();
  });

  it('inspector-query supports filtering', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx: ctx1 } = createMockContext({ method: 'GET', path: '/health' });
    await plugin.onRequest?.(ctx1);
    await plugin.onResponse?.(ctx1);

    const { ctx: ctx2 } = createMockContext({ method: 'POST', path: '/api/orders' });
    await plugin.onRequest?.(ctx2);
    await plugin.onResponse?.(ctx2);

    const result = await plugin.controlRuntime?.('inspector-query', { method: 'POST' }) as RuntimeState;
    expect(result.ok).toBe(true);
    result.events.forEach((evt: RuntimeState) => {
      expect(evt.method.toUpperCase()).toBe('POST');
    });

    await plugin.onDestroy?.();
  });

  it('inspector-query supports search across recent event payloads', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx: ordersCtx } = createMockContext({ method: 'POST', path: '/api/orders?tenant=acme' });
    await plugin.onRequest?.(ordersCtx);
    await plugin.onResponse?.(ordersCtx);

    const { ctx: healthCtx } = createMockContext({ method: 'GET', path: '/health' });
    await plugin.onRequest?.(healthCtx);
    await plugin.onResponse?.(healthCtx);

    const result = await plugin.controlRuntime?.('inspector-query', { search: 'tenant=acme' }) as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.events.length).toBeGreaterThan(0);
    result.events.forEach((evt: RuntimeState) => {
      expect(JSON.stringify(evt.event).toLowerCase()).toContain('tenant=acme');
    });

    await plugin.onDestroy?.();
  });

  it('inspector-clear empties the buffer', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    const before = await plugin.controlRuntime?.('inspector-query', {}) as RuntimeState;
    expect(before.stats.currentCount).toBeGreaterThan(0);

    const clearResult = await plugin.controlRuntime?.('inspector-clear') as RuntimeState;
    expect(clearResult.ok).toBe(true);
    expect(clearResult.stats.currentCount).toBe(0);

    const after = await plugin.controlRuntime?.('inspector-query', {}) as RuntimeState;
    expect(after.events).toHaveLength(0);

    await plugin.onDestroy?.();
  });

  it('inspector-query returns disabled state when inspector is off', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: false } });

    const result = await plugin.controlRuntime?.('inspector-query', {}) as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.events).toHaveLength(0);
    expect(result.stats.enabled).toBe(false);

    await plugin.onDestroy?.();
  });

  it('inspector-clear returns disabled stats when inspector is off', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: false } });

    const result = await plugin.controlRuntime?.('inspector-clear') as RuntimeState;
    expect(result.ok).toBe(true);
    expect(result.stats).toEqual({
      enabled: false,
      bufferSize: 0,
      currentCount: 0,
      totalCaptured: 0,
      oldestSeq: null,
      newestSeq: null,
    });

    await plugin.onDestroy?.();
  });

  it('inspector state resets on reconfiguration', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 50 } });

    const { ctx } = createMockContext();
    await plugin.onRequest?.(ctx);
    await plugin.onResponse?.(ctx);

    await plugin.onInit?.({ preset: 'service', inspector: { enabled: true, bufferSize: 100 } });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime.inspector.currentCount).toBe(0);
    expect(runtime.inspector.bufferSize).toBe(100);

    await plugin.onDestroy?.();
  });
});
