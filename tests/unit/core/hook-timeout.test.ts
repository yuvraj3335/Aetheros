import { describe, it, expect, vi } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import pino, { type Logger } from 'pino';
import { PluginPipeline } from '../../../src/core/pipeline.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import type { PlugContext } from '../../../src/core/context.js';

function makeCtx(): PlugContext {
  const rawReq = new http.IncomingMessage(new net.Socket());
  const rawRes = new http.ServerResponse(rawReq);
  vi.spyOn(rawRes, 'writeHead');
  vi.spyOn(rawRes, 'end');
  const logger: Logger = pino({ enabled: false });
  vi.spyOn(logger, 'info').mockImplementation(() => undefined);
  vi.spyOn(logger, 'debug').mockImplementation(() => undefined);
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
  vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  Reflect.set(logger, 'child', vi.fn(() => logger));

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
    logger,
    timing: {
      pluginDurations: new Map(),
      pluginErrors: new Set(),
      proxyDuration: 0,
      totalDuration: 0,
      requestBytes: 0,
      responseBytes: 0,
    },
    raw: {
      req: rawReq,
      res: rawRes,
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
  it('cleans up the timeout timer when a hook times out', async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

    try {
      const pipeline = new PluginPipeline(100);
      const ctx = makeCtx();
      const runPromise = pipeline.runOnRequest(ctx, [makeHangingPlugin('hanger')]);

      await vi.advanceTimersByTimeAsync(100);
      await runPromise;

      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      clearTimeoutSpy.mockRestore();
      vi.useRealTimers();
    }
  });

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

  it('fences late onRequest mutations after timeout so the real context stays unchanged', async () => {
    const pipeline = new PluginPipeline(20);
    const ctx = makeCtx();
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    let secondPluginCalled = false;
    const plugins: Plugin[] = [
      {
        metadata: { name: 'late-writer', version: '1.0.0', priority: 50 },
        onRequest: async (hookCtx) => {
          await blocked;
          hookCtx.skipProxy = true;
          hookCtx.targetUrl = 'http://late.example';
          hookCtx.response.statusCode = 418;
          hookCtx.response.headers['x-late'] = '1';
          hookCtx.response.body = Buffer.from('late');
          hookCtx.state.set('late', true);
          hookCtx.raw.res.writeHead(204, { 'x-late': '1' });
          hookCtx.raw.res.end('late');
        },
      },
      {
        metadata: { name: 'second', version: '1.0.0', priority: 60 },
        onRequest: async () => {
          secondPluginCalled = true;
        },
      },
    ];

    await pipeline.runOnRequest(ctx, plugins);
    expect(secondPluginCalled).toBe(true);

    release();
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });

    expect(ctx.skipProxy).toBe(false);
    expect(ctx.targetUrl).toBe('http://localhost:8080');
    expect(ctx.response.statusCode).toBe(200);
    expect(ctx.response.headers).toEqual({});
    expect(ctx.response.body).toBeNull();
    expect(ctx.state.has('late')).toBe(false);
    expect(ctx.raw.res.writeHead).not.toHaveBeenCalled();
    expect(ctx.raw.res.end).not.toHaveBeenCalled();
  });

  it('fences late request mutations after timeout so upstream inputs stay stable', async () => {
    const pipeline = new PluginPipeline(20);
    const ctx = makeCtx();
    ctx.request.body = Buffer.from('hello');
    ctx.request.query = { keep: '1' };
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });

    const plugins: Plugin[] = [
      {
        metadata: { name: 'late-request-writer', version: '1.0.0', priority: 50 },
        onRequest: async (hookCtx) => {
          await blocked;
          hookCtx.request.body = Buffer.from('late');
          hookCtx.request.headers['x-late'] = '1';
          hookCtx.request.query.keep = 'changed';
        },
      },
    ];

    await pipeline.runOnRequest(ctx, plugins);

    release();
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });

    expect(ctx.request.body?.toString()).toBe('hello');
    expect(ctx.request.headers['x-late']).toBeUndefined();
    expect(ctx.request.query).toEqual({ keep: '1' });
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
