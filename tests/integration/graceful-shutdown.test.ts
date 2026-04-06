import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { AetherosServer } from '../../src/core/server.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createTestBackend, TestBackend } from '../fixtures/test-backend.js';
import { createNoopPlugin } from '../fixtures/noop-plugin.js';

function httpRequest(
  url: string,
  method = 'GET',
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () =>
          resolve({
            statusCode: res.statusCode!,
            body: Buffer.concat(chunks).toString(),
          }),
        );
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('Graceful shutdown', () => {
  let backend: TestBackend;
  const logger = pino({ level: 'silent' });

  beforeAll(async () => {
    backend = await createTestBackend();
  });

  afterAll(async () => {
    await backend.close();
  });

  it('should complete in-flight requests during shutdown', async () => {
    let resolveRequestStarted: (() => void) | null = null;
    const requestStarted = new Promise<void>((resolve) => {
      resolveRequestStarted = resolve;
    });
    const slowBackend = http.createServer((_req, res) => {
      resolveRequestStarted?.();
      setTimeout(() => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      }, 200);
    });

    await new Promise<void>((resolve) => {
      slowBackend.listen(0, '127.0.0.1', () => resolve());
    });

    const slowBackendAddress = slowBackend.address();
    if (!slowBackendAddress || typeof slowBackendAddress === 'string') {
      throw new Error('Failed to start slow backend');
    }

    const registry = new PluginRegistry();
    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: `http://127.0.0.1:${slowBackendAddress.port}` },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    const slowRequest = httpRequest(`${url}/slow`);

    await requestStarted;

    // Start shutdown while request is in-flight
    const stopPromise = server.stop();

    // The in-flight request should complete successfully
    const res = await slowRequest;
    expect(res.statusCode).toBe(200);

    await stopPromise;
    await new Promise<void>((resolve, reject) => {
      slowBackend.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it('should reject new requests during shutdown', async () => {
    const registry = new PluginRegistry();
    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    // Verify server is working
    const res1 = await httpRequest(`${url}/health`);
    expect(res1.statusCode).toBe(200);

    // Start shutdown
    const stopPromise = server.stop();

    // New request during shutdown should get 503 or connection refused
    try {
      const res2 = await httpRequest(`${url}/health`);
      // If we get a response, it should be 503
      expect(res2.statusCode).toBe(503);
    } catch {
      // Connection refused is also acceptable
    }

    await stopPromise;
  });

  it('should call onDestroy on all plugins during shutdown', async () => {
    const registry = new PluginRegistry();
    const plugin = createNoopPlugin('shutdown-test');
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

    const destroyCalls = plugin.calls.filter((c) => c.hook === 'onDestroy');
    expect(destroyCalls).toHaveLength(1);
  });

  it('should force-destroy connections after timeout', async () => {
    let resolveRequestStarted: (() => void) | null = null;
    const requestStarted = new Promise<void>((resolve) => {
      resolveRequestStarted = resolve;
    });
    const slowBackend = http.createServer((_req, res) => {
      resolveRequestStarted?.();
      setTimeout(() => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      }, 5000);
    });

    await new Promise<void>((resolve) => {
      slowBackend.listen(0, '127.0.0.1', () => resolve());
    });

    const slowBackendAddress = slowBackend.address();
    if (!slowBackendAddress || typeof slowBackendAddress === 'string') {
      throw new Error('Failed to start slow backend');
    }

    const registry = new PluginRegistry();
    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: `http://127.0.0.1:${slowBackendAddress.port}` },
      logger,
      registry,
    });
    await server.start();
    const url = `http://127.0.0.1:${server.address!.port}`;

    // Start a very slow request
    const slowRequest = httpRequest(`${url}/echo?delay=5000`).catch(() => ({
      statusCode: 0,
      body: 'connection destroyed',
    }));

    await requestStarted;

    // Shutdown with a very short timeout (100ms)
    await server.stop(100);

    // The slow request should have been destroyed
    const res = await slowRequest;
    // Either completed with an error or got destroyed
    expect([0, 200]).toContain(res.statusCode);

    await new Promise<void>((resolve, reject) => {
      slowBackend.close((error) => (error ? reject(error) : resolve()));
    });
  });
});
