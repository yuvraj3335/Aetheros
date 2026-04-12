import { describe, it, expect } from 'vitest';
import { PluginPipeline } from '../../../src/core/pipeline.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import type { PlugContext } from '../../../src/core/context.js';
import pino from 'pino';

function createMockContext(overrides: Partial<PlugContext> = {}): PlugContext {
  return {
    request: {
      id: 'test-id',
      correlationId: 'test-id',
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
    logger: pino({ level: 'silent' }),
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
    ...overrides,
  };
}

function createMockPlugin(name: string, priority: number, hooks: Partial<Plugin> = {}): Plugin {
  return {
    metadata: { name, version: '1.0.0', priority },
    ...hooks,
  };
}

describe('PluginPipeline', () => {
  const pipeline = new PluginPipeline();

  describe('runOnRequest', () => {
    it('should run onRequest hooks in plugin order (priority order)', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('first', 10, {
          onRequest: async () => { order.push('first'); },
        }),
        createMockPlugin('second', 20, {
          onRequest: async () => { order.push('second'); },
        }),
        createMockPlugin('third', 30, {
          onRequest: async () => { order.push('third'); },
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnRequest(ctx, plugins);

      expect(order).toEqual(['first', 'second', 'third']);
    });

    it('should stop running when ctx.response.sent is true', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('first', 10, {
          onRequest: async (ctx) => {
            order.push('first');
            ctx.response.sent = true;
          },
        }),
        createMockPlugin('second', 20, {
          onRequest: async () => { order.push('second'); },
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnRequest(ctx, plugins);

      expect(order).toEqual(['first']);
    });

    it('should continue running after skipProxy (only sent stops)', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('first', 10, {
          onRequest: async (ctx) => {
            order.push('first');
            ctx.skipProxy = true;
          },
        }),
        createMockPlugin('second', 20, {
          onRequest: async () => { order.push('second'); },
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnRequest(ctx, plugins);

      expect(order).toEqual(['first', 'second']);
      expect(ctx.skipProxy).toBe(true);
    });

    it('should isolate errors — a throwing plugin does not stop the pipeline', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('first', 10, {
          onRequest: async () => { order.push('first'); },
        }),
        createMockPlugin('broken', 20, {
          onRequest: async () => { throw new Error('plugin crash'); },
        }),
        createMockPlugin('third', 30, {
          onRequest: async () => { order.push('third'); },
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnRequest(ctx, plugins);

      expect(order).toEqual(['first', 'third']);
      expect(ctx.timing.pluginErrors.has('broken:onRequest')).toBe(true);
    });

    it('should skip plugins without onRequest hook', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('first', 10, {
          onRequest: async () => { order.push('first'); },
        }),
        createMockPlugin('no-hook', 20),
        createMockPlugin('third', 30, {
          onRequest: async () => { order.push('third'); },
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnRequest(ctx, plugins);

      expect(order).toEqual(['first', 'third']);
    });

    it('should record plugin durations', async () => {
      const plugins = [
        createMockPlugin('fast', 10, {
          onRequest: async () => {},
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnRequest(ctx, plugins);

      expect(ctx.timing.pluginDurations.has('fast:onRequest')).toBe(true);
      expect(ctx.timing.pluginDurations.get('fast:onRequest')).toBeGreaterThanOrEqual(0);
    });
  });

  describe('runOnResponse', () => {
    it('should run onResponse hooks in REVERSE priority order', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('first', 10, {
          onResponse: async () => { order.push('first'); },
        }),
        createMockPlugin('second', 20, {
          onResponse: async () => { order.push('second'); },
        }),
        createMockPlugin('third', 30, {
          onResponse: async () => { order.push('third'); },
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnResponse(ctx, plugins);

      expect(order).toEqual(['third', 'second', 'first']);
    });

    it('should isolate errors in onResponse hooks', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('first', 10, {
          onResponse: async () => { order.push('first'); },
        }),
        createMockPlugin('broken', 20, {
          onResponse: async () => { throw new Error('crash'); },
        }),
        createMockPlugin('third', 30, {
          onResponse: async () => { order.push('third'); },
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnResponse(ctx, plugins);

      // Reversed: third, broken (error), first
      expect(order).toEqual(['third', 'first']);
      expect(ctx.timing.pluginErrors.has('broken:onResponse')).toBe(true);
    });
  });

  describe('runOnError', () => {
    it('should run onError hooks in priority order', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('first', 10, {
          onError: async () => { order.push('first'); },
        }),
        createMockPlugin('second', 20, {
          onError: async () => { order.push('second'); },
        }),
      ];

      const ctx = createMockContext();
      const error = new Error('test error');
      await pipeline.runOnError(ctx, error, plugins);

      expect(order).toEqual(['first', 'second']);
      expect(ctx.error).toBe(error);
    });

    it('should isolate errors in onError hooks', async () => {
      const order: string[] = [];
      const plugins = [
        createMockPlugin('broken', 10, {
          onError: async () => { throw new Error('handler crash'); },
        }),
        createMockPlugin('second', 20, {
          onError: async () => { order.push('second'); },
        }),
      ];

      const ctx = createMockContext();
      await pipeline.runOnError(ctx, new Error('original'), plugins);

      expect(order).toEqual(['second']);
      expect(ctx.timing.pluginErrors.has('broken:onError')).toBe(true);
    });
  });
});
