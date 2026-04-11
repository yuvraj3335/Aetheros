import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import http from 'node:http';
import pino, { type Logger } from 'pino';
import { AetherosServer } from '../../src/core/server.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createTestBackend, TestBackend } from '../fixtures/test-backend.js';
import { createNoopPlugin } from '../fixtures/noop-plugin.js';
import type { Plugin } from '../../src/plugins/plugin.interface.js';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';

function httpRequest(
  url: string,
  method = 'GET',
  body?: string,
  headers?: Record<string, string>,
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const reqHeaders: Record<string, string> = { ...headers };
    if (body) {
      if (!Object.keys(reqHeaders).some((header) => header.toLowerCase() === 'content-type')) {
        reqHeaders['content-type'] = 'application/json';
      }
      reqHeaders['content-length'] = Buffer.byteLength(body).toString();
    }
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method,
      headers: reqHeaders,
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        statusCode: res.statusCode!,
        headers: res.headers,
        body: Buffer.concat(chunks).toString(),
      }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

describe('Plugin pipeline integration', () => {
  let backend: TestBackend;
  const logger = pino({ level: 'silent' });

  beforeAll(async () => {
    backend = await createTestBackend();
  });

  afterAll(async () => {
    await backend.close();
  });

  it('should run a plugin that adds a response header', async () => {
    const registry = new PluginRegistry();
    const headerPlugin: Plugin = {
      metadata: { name: 'add-header', version: '1.0.0', priority: 50 },
      async onResponse(ctx) {
        ctx.response.headers['x-plugin-added'] = 'hello-from-plugin';
      },
    };
    registry.register(headerPlugin);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/health`);
    await server.stop();

    expect(res.statusCode).toBe(200);
    expect(res.headers['x-plugin-added']).toBe('hello-from-plugin');
  });

  it('should run NoopPlugin and record all hook calls', async () => {
    const registry = new PluginRegistry();
    const noop = createNoopPlugin('noop', 50);
    registry.register(noop);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${url}/health`);
    await server.stop();

    const hookNames = noop.calls.map((c) => c.hook);
    expect(hookNames).toContain('onRequest');
    expect(hookNames).toContain('onResponse');
  });

  it('should inject registry config into request context for plugins that read per-request config', async () => {
    const registry = new PluginRegistry();

    const configAwarePlugin: Plugin = {
      metadata: { name: 'config-aware', version: '1.0.0', priority: 45 },
      async onResponse(ctx) {
        const config = ctx.state.get('_pluginConfig.config-aware') as Record<string, unknown> | undefined;
        if (typeof config?.headerValue === 'string') {
          ctx.response.headers['x-config-aware'] = config.headerValue;
        }
      },
    };
    registry.register(configAwarePlugin);
    await registry.updateConfig('config-aware', { headerValue: 'from-registry' });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/health`);
    await server.stop();

    expect(res.headers['x-config-aware']).toBe('from-registry');
  });

  it('should expose a buffered request body to plugins and still forward it upstream', async () => {
    const registry = new PluginRegistry();

    const bodyObserver: Plugin = {
      metadata: { name: 'body-observer', version: '1.0.0', priority: 20 },
      async onRequest(ctx) {
        ctx.state.set('observedBody', ctx.request.body?.toString('utf-8') ?? null);
      },
      async onResponse(ctx) {
        const observedBody = ctx.state.get('observedBody');
        if (typeof observedBody === 'string') {
          ctx.response.headers['x-observed-body'] = observedBody;
        }
      },
    };
    registry.register(bodyObserver);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      bufferRequestBody: true,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const payload = '{"key":"value"}';
    const res = await httpRequest(`${url}/echo`, 'POST', payload);
    await server.stop();

    expect(res.headers['x-observed-body']).toBe(payload);
    expect(JSON.parse(res.body).body).toBe(payload);
  });

  it('should auto-buffer request bodies when logging body capture is enabled', async () => {
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'dev',
      outputs: {
        stdout: { format: 'json' },
      },
      capture: {
        request: { enabled: true, body: true },
      },
    });

    const requestLogger = {
      info: vi.fn(),
      debug: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      child: vi.fn(),
    };
    requestLogger.child.mockReturnValue(requestLogger);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger: requestLogger as unknown as Logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const payload = '{"message":"captured"}';
    const res = await httpRequest(`${url}/echo`, 'POST', payload);
    await server.stop();

    expect(res.statusCode).toBe(200);
    expect(requestLogger.debug).toHaveBeenCalledWith(expect.objectContaining({
      msg: 'incoming request',
      requestBody: payload,
    }));
  });

  it('should skip logging-only request buffering when content-length exceeds the capture limit', async () => {
    const registry = new PluginRegistry();
    const observer: Plugin = {
      metadata: { name: 'body-observer', version: '1.0.0', priority: 10 },
      async onRequest(ctx) {
        ctx.state.set('observedBodyLength', ctx.request.body?.length ?? null);
      },
      async onResponse(ctx) {
        const observed = ctx.state.get('observedBodyLength');
        ctx.response.headers['x-observed-body-length'] = observed === null ? 'null' : String(observed);
      },
    };
    registry.register(observer);
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { format: 'json' },
      },
      capture: {
        request: { enabled: true, body: true },
        body: { maxSize: 8 },
      },
    });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const payload = JSON.stringify({ value: 'x'.repeat(64) });
    const res = await httpRequest(`${url}/echo`, 'POST', payload);
    await server.stop();

    expect(res.statusCode).toBe(200);
    expect(res.headers['x-observed-body-length']).toBe('null');
    expect(JSON.parse(res.body).body).toBe(payload);
  });

  it('should skip logging-only request buffering for excluded content types', async () => {
    const registry = new PluginRegistry();
    const observer: Plugin = {
      metadata: { name: 'body-observer', version: '1.0.0', priority: 10 },
      async onRequest(ctx) {
        ctx.state.set('observedBodyLength', ctx.request.body?.length ?? null);
      },
      async onResponse(ctx) {
        const observed = ctx.state.get('observedBodyLength');
        ctx.response.headers['x-observed-body-length'] = observed === null ? 'null' : String(observed);
      },
    };
    registry.register(observer);
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { format: 'json' },
      },
      capture: {
        request: { enabled: true, body: true },
      },
    });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const payload = 'raw-binary-payload';
    const res = await httpRequest(`${url}/echo`, 'POST', payload, {
      'content-type': 'application/octet-stream',
    });
    await server.stop();

    expect(res.statusCode).toBe(200);
    expect(res.headers['x-observed-body-length']).toBe('null');
    expect(JSON.parse(res.body).body).toBe(payload);
  });

  it('should ignore spoofed X-Forwarded-For headers when trustProxy is disabled', async () => {
    const registry = new PluginRegistry();

    const ipReporter: Plugin = {
      metadata: { name: 'ip-reporter', version: '1.0.0', priority: 20 },
      async onResponse(ctx) {
        ctx.response.headers['x-client-ip'] = ctx.request.clientIp;
      },
    };
    registry.register(ipReporter);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      trustProxy: false,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/health`, 'GET', undefined, {
      'x-forwarded-for': '203.0.113.9',
    });
    await server.stop();

    expect(res.headers['x-client-ip']).not.toBe('203.0.113.9');
  });

  it('should trust X-Forwarded-For when trustProxy is enabled', async () => {
    const registry = new PluginRegistry();

    const ipReporter: Plugin = {
      metadata: { name: 'ip-reporter', version: '1.0.0', priority: 20 },
      async onResponse(ctx) {
        ctx.response.headers['x-client-ip'] = ctx.request.clientIp;
      },
    };
    registry.register(ipReporter);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      trustProxy: true,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/health`, 'GET', undefined, {
      'x-forwarded-for': '203.0.113.9, 198.51.100.1',
    });
    await server.stop();

    expect(res.headers['x-client-ip']).toBe('203.0.113.9');
  });

  it('should fall back to the socket IP and rewrite malformed X-Forwarded-For when trustProxy is enabled', async () => {
    const registry = new PluginRegistry();

    const ipReporter: Plugin = {
      metadata: { name: 'ip-reporter', version: '1.0.0', priority: 20 },
      async onResponse(ctx) {
        ctx.response.headers['x-client-ip'] = ctx.request.clientIp;
      },
    };
    registry.register(ipReporter);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      trustProxy: true,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/echo`, 'GET', undefined, {
      'x-forwarded-for': 'not-an-ip, 198.51.100.1',
    });
    await server.stop();

    const echoed = JSON.parse(res.body) as { headers?: Record<string, string | string[]> };
    const forwardedFor = echoed.headers?.['x-forwarded-for'];
    const forwardedValue = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;

    expect(res.headers['x-client-ip']).toBeTypeOf('string');
    expect(res.headers['x-client-ip']).not.toBe('not-an-ip');
    expect(forwardedValue).toBe(res.headers['x-client-ip']);
  });

  it('should call plugin onInit hooks during server startup', async () => {
    const registry = new PluginRegistry();
    let initCalls = 0;
    let initConfig: Record<string, unknown> | null = null;

    const plugin: Plugin = {
      metadata: { name: 'init-observer', version: '1.0.0', priority: 40 },
      async onInit(config) {
        initCalls += 1;
        initConfig = config;
      },
    };

    registry.register(plugin);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });

    await server.start();
    await server.stop();

    expect(initCalls).toBe(1);
    expect(initConfig).toEqual({});
  });

  it('should run plugins in priority order (onRequest) and reverse (onResponse)', async () => {
    const order: string[] = [];
    const registry = new PluginRegistry();

    const pluginA: Plugin = {
      metadata: { name: 'a', version: '1.0.0', priority: 10 },
      async onRequest() { order.push('a:request'); },
      async onResponse() { order.push('a:response'); },
    };
    const pluginB: Plugin = {
      metadata: { name: 'b', version: '1.0.0', priority: 20 },
      async onRequest() { order.push('b:request'); },
      async onResponse() { order.push('b:response'); },
    };
    const pluginC: Plugin = {
      metadata: { name: 'c', version: '1.0.0', priority: 30 },
      async onRequest() { order.push('c:request'); },
      async onResponse() { order.push('c:response'); },
    };

    registry.register(pluginA);
    registry.register(pluginB);
    registry.register(pluginC);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${url}/health`);
    await server.stop();

    expect(order).toEqual([
      'a:request', 'b:request', 'c:request',
      'c:response', 'b:response', 'a:response',
    ]);
  });

  it('should skip proxy when a plugin short-circuits with skipProxy + response', async () => {
    const registry = new PluginRegistry();

    const responderPlugin: Plugin = {
      metadata: { name: 'responder', version: '1.0.0', priority: 10 },
      async onRequest(ctx) {
        ctx.skipProxy = true;
        ctx.response.statusCode = 200;
        ctx.response.headers['content-type'] = 'application/json';
        ctx.response.body = Buffer.from(JSON.stringify({ intercepted: true }));
      },
    };
    registry.register(responderPlugin);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/anything`);
    await server.stop();

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.intercepted).toBe(true);
  });

  it('should short-circuit pipeline when plugin sets response.sent', async () => {
    const registry = new PluginRegistry();
    let secondPluginCalled = false;

    const blockPlugin: Plugin = {
      metadata: { name: 'block', version: '1.0.0', priority: 10 },
      async onRequest(ctx) {
        ctx.response.sent = true;
        ctx.skipProxy = true;
        const { res } = ctx.raw;
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'Forbidden' }));
      },
    };
    const secondPlugin: Plugin = {
      metadata: { name: 'second', version: '1.0.0', priority: 20 },
      async onRequest() { secondPluginCalled = true; },
    };

    registry.register(blockPlugin);
    registry.register(secondPlugin);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/anything`);
    await server.stop();

    expect(res.statusCode).toBe(403);
    expect(JSON.parse(res.body).error).toBe('Forbidden');
    expect(secondPluginCalled).toBe(false);
  });

  it('should call onError hooks when proxy fails', async () => {
    const registry = new PluginRegistry();
    let errorCaught: Error | null = null;

    const errorPlugin: Plugin = {
      metadata: { name: 'error-handler', version: '1.0.0', priority: 10 },
      async onError(ctx, error) {
        errorCaught = error;
      },
    };
    registry.register(errorPlugin);

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: 'http://127.0.0.1:1' },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/anything`);
    await server.stop();

    expect(res.statusCode).toBe(502);
    expect(errorCaught).not.toBeNull();
    expect(errorCaught!.message).toMatch(/ECONNREFUSED/);
  });

  it('should only run enabled plugins', async () => {
    const order: string[] = [];
    const registry = new PluginRegistry();

    const enabled: Plugin = {
      metadata: { name: 'enabled', version: '1.0.0', priority: 10 },
      async onRequest() { order.push('enabled'); },
    };
    const disabled: Plugin = {
      metadata: { name: 'disabled', version: '1.0.0', priority: 20 },
      async onRequest() { order.push('disabled'); },
    };

    registry.register(enabled);
    registry.register(disabled);
    registry.disable('disabled');

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${url}/health`);
    await server.stop();

    expect(order).toEqual(['enabled']);
  });
});
