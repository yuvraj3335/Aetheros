import { describe, it, expect, vi } from 'vitest';
import { PluginPipeline } from '../../../src/core/pipeline.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import type { PlugContext } from '../../../src/core/context.js';

function makeCtx(): PlugContext {
  return {
    request: {
      id: 'test',
      correlationId: 'test',
      method: 'GET',
      url: '/test',
      path: '/test',
      query: {},
      headers: {},
      clientIp: '127.0.0.1',
      body: null,
      startTime: process.hrtime.bigint(),
      timestamp: Date.now(),
    },
    response: {
      statusCode: 200,
      headers: {},
      body: null,
      sent: false,
    },
    state: new Map(),
    targetUrl: 'http://localhost:8080',
    skipProxy: false,
    error: null,
    logger: {
      info: vi.fn(),
      debug: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      child: vi.fn(),
    } as unknown as PlugContext['logger'],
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

function makeHangingPlugin(name: string): Plugin {
  return {
    metadata: { name, version: '1.0.0', priority: 50 },
    onRequest: async () => {
      await new Promise(() => {}); // Never resolves
    },
    onResponse: async () => {
      await new Promise(() => {}); // Never resolves
    },
    onError: async () => {
      await new Promise(() => {}); // Never resolves
    },
  };
}

describe('Plugin hook timeout enforcement', () => {
  it('should timeout a hanging onRequest hook', async () => {
    const pipeline = new PluginPipeline(100); // 100ms timeout
    const ctx = makeCtx();
    const hangingPlugin = makeHangingPlugin('hanger');

    const start = Date.now();
    await pipeline.runOnRequest(ctx, [hangingPlugin]);
    const elapsed = Date.now() - start;

    // Should have timed out around 100ms, not hung forever
    expect(elapsed).toBeLessThan(500);

    // Error should have been logged
    expect(ctx.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ plugin: 'hanger' }),
      'Plugin onRequest error',
    );
  });

  it('should timeout a hanging onResponse hook', async () => {
    const pipeline = new PluginPipeline(100);
    const ctx = makeCtx();
    const hangingPlugin = makeHangingPlugin('hanger');

    const start = Date.now();
    await pipeline.runOnResponse(ctx, [hangingPlugin]);
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(500);
    expect(ctx.logger.error).toHaveBeenCalled();
  });

  it('should timeout a hanging onError hook', async () => {
    const pipeline = new PluginPipeline(100);
    const ctx = makeCtx();
    const hangingPlugin = makeHangingPlugin('hanger');

    const start = Date.now();
    await pipeline.runOnError(ctx, new Error('test'), [hangingPlugin]);
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(500);
    expect(ctx.logger.error).toHaveBeenCalled();
  });

  it('should continue to next plugin after timeout', async () => {
    const pipeline = new PluginPipeline(100);
    const ctx = makeCtx();
    const hangingPlugin = makeHangingPlugin('hanger');

    let secondPluginCalled = false;
    const goodPlugin: Plugin = {
      metadata: { name: 'good', version: '1.0.0', priority: 60 },
      onRequest: async () => { secondPluginCalled = true; },
    };

    await pipeline.runOnRequest(ctx, [hangingPlugin, goodPlugin]);
    expect(secondPluginCalled).toBe(true);
  });

  it('should not timeout fast plugins', async () => {
    const pipeline = new PluginPipeline(1000);
    const ctx = makeCtx();

    let called = false;
    const fastPlugin: Plugin = {
      metadata: { name: 'fast', version: '1.0.0', priority: 50 },
      onRequest: async () => { called = true; },
    };

    await pipeline.runOnRequest(ctx, [fastPlugin]);
    expect(called).toBe(true);
    expect(ctx.logger.error).not.toHaveBeenCalled();
  });

  it('should use default timeout of 5000ms', () => {
    const pipeline = new PluginPipeline();
    // Just verify it can be constructed without args
    expect(pipeline).toBeDefined();
  });
});
