import type http from 'node:http';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import type { PlugContext } from '../../../src/core/context.js';
import { readRequestBody, resolveRequestBodyBufferPlan } from '../../../src/core/body-handling.js';
import { createLoggingPlugin } from '../../../src/plugins/logging.plugin.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';

function createBufferedRequest(): PassThrough & http.IncomingMessage {
  const req = new PassThrough() as PassThrough & http.IncomingMessage;
  Object.defineProperty(req, 'complete', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: false,
  });
  return req;
}

function createBodyPlanContext(
  headers: Record<string, string>,
  loggingConfig: Record<string, unknown>,
  selectedRule?: Record<string, unknown>,
): PlugContext {
  const state = new Map<string, unknown>();
  state.set('_pluginConfig.logging', loggingConfig);
  if (selectedRule) {
    state.set('_pluginRule.logging', selectedRule);
  }

  return {
    request: {
      id: 'request-id',
      correlationId: 'request-id',
      method: 'POST',
      url: '/echo',
      path: '/echo',
      query: {},
      headers,
      clientIp: '127.0.0.1',
      body: null,
      startTime: 0n,
      timestamp: Date.now(),
    },
    response: {
      statusCode: 200,
      headers: {},
      body: null,
      sent: false,
    },
    state,
    targetUrl: undefined,
    skipProxy: false,
    error: null,
    logger: { child: () => ({}) } as never,
    timing: {
      pluginDurations: new Map(),
      pluginErrors: new Set(),
      proxyDuration: 0,
      totalDuration: 0,
      requestBytes: 0,
      responseBytes: 0,
    },
    raw: {} as never,
  };
}

function createLoggingState() {
  const registry = new PluginRegistry();
  registry.register(createLoggingPlugin());

  const plugins: Plugin[] = [
    {
      metadata: {
        name: 'logging',
        version: '1.0.0',
        priority: 90,
      },
    },
  ];

  return {
    registry,
    plugins,
  };
}

describe('readRequestBody', () => {
  it('drains already-ended request bodies without installing dangling listeners', async () => {
    const req = createBufferedRequest();
    req.end('ready-body');
    await new Promise<void>((resolve) => setImmediate(resolve));
    req.complete = true;

    const body = await readRequestBody(req, 64);

    expect(body?.toString()).toBe('ready-body');
    expect(req.listenerCount('data')).toBe(0);
    expect(req.listenerCount('end')).toBe(0);
    expect(req.listenerCount('error')).toBe(0);
    expect(req.listenerCount('close')).toBe(0);
  });

  it('removes request listeners after buffering an active request stream', async () => {
    const req = createBufferedRequest();
    const bodyPromise = readRequestBody(req, 64);

    req.write('hello');
    req.end('-world');
    req.complete = true;

    const body = await bodyPromise;

    expect(body?.toString()).toBe('hello-world');
    expect(req.listenerCount('data')).toBe(0);
    expect(req.listenerCount('end')).toBe(0);
    expect(req.listenerCount('error')).toBe(0);
    expect(req.listenerCount('close')).toBe(0);
  });
});

describe('resolveRequestBodyBufferPlan', () => {
  it('forces audit request capture when a matched rule targets the audit channel', () => {
    const { registry, plugins } = createLoggingState();
    const ctx = createBodyPlanContext(
      {
        'content-type': 'application/json',
        'content-length': '32',
      },
      {
        capture: {
          request: { enabled: false, body: false },
        },
        audit: {
          include: { request: true },
          capture: {
            request: { enabled: true, body: true },
          },
        },
      },
      {
        delivery: {
          outputs: [
            {
              channel: 'audit',
              transport: 'http',
              destinationId: 'route-audit',
            },
          ],
        },
      },
    );

    expect(resolveRequestBodyBufferPlan(ctx, plugins, new Map(), { registry })).toEqual({
      shouldBuffer: true,
    });
  });

  it('ignores excluded capture policies when calculating the effective request-body limit', () => {
    const { registry, plugins } = createLoggingState();
    const ctx = createBodyPlanContext(
      {
        'content-type': 'application/json',
        'content-length': '2048',
      },
      {
        capture: {
          request: { enabled: true, body: true },
          body: {
            maxSize: 1024,
            excludeContentTypes: [],
          },
        },
        audit: {
          enabled: true,
          include: { request: true },
          capture: {
            request: { enabled: true, body: true },
            body: {
              maxSize: 4096,
              excludeContentTypes: ['application/json'],
            },
          },
        },
      },
    );

    expect(resolveRequestBodyBufferPlan(ctx, plugins, new Map(), { registry })).toEqual({
      shouldBuffer: false,
      omittedReason: {
        kind: 'too-large',
        bytes: 2048,
        maxBytes: 1024,
        source: 'capture-limit',
      },
    });
  });
});
