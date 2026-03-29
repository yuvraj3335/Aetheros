import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { PlugCoreServer } from '../../src/core/server.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createTestBackend, TestBackend } from '../fixtures/test-backend.js';
import { createNoopPlugin } from '../fixtures/noop-plugin.js';

function httpRequest(
  url: string,
  method = 'GET',
  headers?: Record<string, string>,
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () =>
          resolve({
            statusCode: res.statusCode!,
            headers: res.headers,
            body: Buffer.concat(chunks).toString(),
          }),
        );
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('Error handling hardening', () => {
  let backend: TestBackend;
  const logger = pino({ level: 'silent' });

  beforeAll(async () => {
    backend = await createTestBackend();
  });

  afterAll(async () => {
    await backend.close();
  });

  it('should return 502 on backend connection reset', async () => {
    const registry = new PluginRegistry();
    const server = new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/error/connection-reset`);
    expect(res.statusCode).toBe(502);
    const body = JSON.parse(res.body);
    expect(body.error).toBe('Bad Gateway');

    await server.stop();
  });

  it('should return 502 when backend is unreachable', async () => {
    const registry = new PluginRegistry();
    // Point to a port that nothing is listening on
    const server = new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: 'http://127.0.0.1:1' },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/anything`);
    expect(res.statusCode).toBe(502);

    await server.stop();
  });

  it('should survive a throwing onRequest plugin and still proxy', async () => {
    const registry = new PluginRegistry();

    // A plugin that throws on every request
    const throwingPlugin = createNoopPlugin('thrower', 5, {
      onRequest: async () => {
        throw new Error('Plugin exploded');
      },
    });
    registry.register(throwingPlugin);

    const server = new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    // The request should still be proxied (pipeline catches plugin errors)
    const res = await httpRequest(`${url}/health`);
    expect(res.statusCode).toBe(200);

    await server.stop();
  });

  it('should survive a throwing onResponse plugin', async () => {
    const registry = new PluginRegistry();

    const throwingPlugin = createNoopPlugin('thrower', 5, {
      onResponse: async () => {
        throw new Error('Response plugin exploded');
      },
    });
    registry.register(throwingPlugin);

    const server = new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/health`);
    expect(res.statusCode).toBe(200);

    await server.stop();
  });

  it('should call onError hooks when proxy fails', async () => {
    const registry = new PluginRegistry();

    const plugin = createNoopPlugin('observer');
    registry.register(plugin);

    const server = new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${url}/error/connection-reset`);

    const errorCalls = plugin.calls.filter((c) => c.hook === 'onError');
    expect(errorCalls.length).toBeGreaterThanOrEqual(1);

    await server.stop();
  });

  it('should include x-request-id header on error responses', async () => {
    const registry = new PluginRegistry();
    const server = new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: 'http://127.0.0.1:1' },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const res = await httpRequest(`${url}/health`);
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.statusCode).toBe(502);

    await server.stop();
  });

  it('should reject malformed rules during programmatic construction and updates', async () => {
    expect(() => new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry: new PluginRegistry(),
      rules: [
        {
          plugin: 'logging',
          match: { path: '/broken[' },
        },
      ],
    })).toThrow('Invalid rules');

    const server = new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry: new PluginRegistry(),
    });

    expect(() => server.updateRules([
      {
        plugin: 'logging',
        match: { clientIp: 'not-a-cidr' },
      },
    ])).toThrow('Invalid rules');
  });
});
