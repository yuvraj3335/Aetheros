import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { AetherosServer } from '../../src/core/server.js';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createTestBackend, TestBackend } from '../fixtures/test-backend.js';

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
      reqHeaders['content-type'] = 'application/json';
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

function closeServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

function streamingHttpRequestWithLifecycle(
  url: string,
): Promise<{
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  body: string;
  aborted: boolean;
  errorMessage?: string;
}> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const timeout = setTimeout(() => {
      reject(new Error('Timed out waiting for streamed response lifecycle'));
    }, 2000);
    timeout.unref();

    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method: 'GET',
    }, (res) => {
      const chunks: Buffer[] = [];
      let settled = false;

      const finish = (result: {
        statusCode: number;
        headers: http.IncomingHttpHeaders;
        body: string;
        aborted: boolean;
        errorMessage?: string;
      }) => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timeout);
        resolve(result);
      };

      res.on('data', (chunk) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      res.on('end', () => {
        finish({
          statusCode: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks).toString(),
          aborted: false,
        });
      });
      res.on('aborted', () => {
        finish({
          statusCode: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks).toString(),
          aborted: true,
          errorMessage: 'aborted',
        });
      });
      res.on('error', (error) => {
        finish({
          statusCode: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks).toString(),
          aborted: true,
          errorMessage: error.message,
        });
      });
    });

    req.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    req.end();
  });
}

describe('Proxy integration tests', () => {
  let backend: TestBackend;
  let server: AetherosServer;
  let serverUrl: string;
  const logger = pino({ level: 'silent' });

  beforeAll(async () => {
    backend = await createTestBackend();
    server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
    });
    await server.start();
    serverUrl = `http://127.0.0.1:${server.address!.port}`;
  });

  afterAll(async () => {
    await server.stop();
    await backend.close();
  });

  describe('HTTP method forwarding', () => {
    it('should forward GET requests', async () => {
      const res = await httpRequest(`${serverUrl}/echo`, 'GET');
      const body = JSON.parse(res.body);
      expect(body.method).toBe('GET');
    });

    it('should forward POST requests', async () => {
      const res = await httpRequest(`${serverUrl}/echo`, 'POST', '{"action":"create"}');
      const body = JSON.parse(res.body);
      expect(body.method).toBe('POST');
      expect(body.body).toBe('{"action":"create"}');
    });

    it('should forward PUT requests', async () => {
      const res = await httpRequest(`${serverUrl}/echo`, 'PUT', '{"action":"update"}');
      const body = JSON.parse(res.body);
      expect(body.method).toBe('PUT');
      expect(body.body).toBe('{"action":"update"}');
    });

    it('should forward DELETE requests', async () => {
      const res = await httpRequest(`${serverUrl}/echo`, 'DELETE');
      const body = JSON.parse(res.body);
      expect(body.method).toBe('DELETE');
    });

    it('should forward PATCH requests', async () => {
      const res = await httpRequest(`${serverUrl}/echo`, 'PATCH', '{"field":"value"}');
      const body = JSON.parse(res.body);
      expect(body.method).toBe('PATCH');
    });
  });

  describe('request header forwarding', () => {
    it('should forward custom headers to the backend', async () => {
      const res = await httpRequest(`${serverUrl}/echo`, 'GET', undefined, {
        'x-custom-header': 'hello',
        'x-another': 'world',
      });
      const body = JSON.parse(res.body);
      expect(body.headers['x-custom-header']).toBe('hello');
      expect(body.headers['x-another']).toBe('world');
    });

    it('should add X-Request-Id header to proxied request', async () => {
      const res = await httpRequest(`${serverUrl}/echo`);
      const body = JSON.parse(res.body);
      expect(body.headers['x-request-id']).toBeDefined();
      expect(body.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });
  });

  describe('response status and headers', () => {
    it('should preserve 200 status code', async () => {
      const res = await httpRequest(`${serverUrl}/echo?status=200`);
      expect(res.statusCode).toBe(200);
    });

    it('should preserve 404 status code', async () => {
      const res = await httpRequest(`${serverUrl}/echo?status=404`);
      expect(res.statusCode).toBe(404);
    });

    it('should preserve 500 status code', async () => {
      const res = await httpRequest(`${serverUrl}/echo?status=500`);
      expect(res.statusCode).toBe(500);
    });

    it('should preserve backend response headers', async () => {
      const res = await httpRequest(`${serverUrl}/custom-headers`);
      expect(res.headers['x-custom-header']).toBe('custom-value');
      expect(res.headers['x-backend']).toBe('test');
    });

    it('should add X-Request-Id to response headers', async () => {
      const res = await httpRequest(`${serverUrl}/health`);
      expect(res.headers['x-request-id']).toBeDefined();
    });

    it('should stream upstream response chunks when only logging response hooks are active', async () => {
      const streamingBackend = http.createServer((_req, res) => {
        res.writeHead(200, { 'content-type': 'text/plain' });
        res.write('first-');
        setTimeout(() => {
          res.end('second');
        }, 100);
      });

      await new Promise<void>((resolve) => {
        streamingBackend.listen(0, '127.0.0.1', () => resolve());
      });

      const address = streamingBackend.address();
      if (!address || typeof address === 'string') {
        throw new Error('Failed to start streaming backend');
      }

      const registry = new PluginRegistry();
      registry.register(createLoggingPlugin());
      await registry.updateConfig('logging', {
        preset: 'service',
        outputs: {
          stdout: { enabled: false },
        },
        capture: {
          response: {
            enabled: true,
            body: false,
          },
        },
      });

      const streamingServer = new AetherosServer({
        port: 0,
        host: '127.0.0.1',
        proxy: { target: `http://127.0.0.1:${address.port}` },
        logger,
        registry,
      });
      await streamingServer.start();

      const firstByteTiming = await new Promise<{
        statusCode: number;
        body: string;
        firstChunkDelayMs: number;
        completionDelayMs: number;
      }>((resolve, reject) => {
        const startedAt = Date.now();
        const req = http.request({
          hostname: '127.0.0.1',
          port: streamingServer.address!.port,
          path: '/stream',
          method: 'GET',
        }, (res) => {
          const chunks: Buffer[] = [];
          let firstChunkAt = 0;

          res.on('data', (chunk) => {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            if (firstChunkAt === 0) {
              firstChunkAt = Date.now();
            }
          });
          res.on('end', () => {
            const endedAt = Date.now();
            resolve({
              statusCode: res.statusCode ?? 0,
              body: Buffer.concat(chunks).toString(),
              firstChunkDelayMs: firstChunkAt - startedAt,
              completionDelayMs: endedAt - firstChunkAt,
            });
          });
        });

        req.on('error', reject);
        req.end();
      });

      await streamingServer.stop();
      await streamingBackend.close();

      expect(firstByteTiming.statusCode).toBe(200);
      expect(firstByteTiming.body).toBe('first-second');
      expect(firstByteTiming.firstChunkDelayMs).toBeLessThan(firstByteTiming.completionDelayMs);
      expect(firstByteTiming.completionDelayMs).toBeGreaterThan(20);
    });

    it('signals truncated streamed upstream responses to the client instead of hanging', async () => {
      const streamingBackend = http.createServer((req, res) => {
        res.writeHead(200, { 'content-type': 'text/plain' });
        res.write('partial-');
        setTimeout(() => {
          req.socket.destroy();
        }, 40);
      });

      await new Promise<void>((resolve) => {
        streamingBackend.listen(0, '127.0.0.1', () => resolve());
      });

      const address = streamingBackend.address();
      if (!address || typeof address === 'string') {
        throw new Error('Failed to start truncated streaming backend');
      }

      const streamingServer = new AetherosServer({
        port: 0,
        host: '127.0.0.1',
        proxy: { target: `http://127.0.0.1:${address.port}` },
        logger,
      });
      await streamingServer.start();

      try {
        const response = await streamingHttpRequestWithLifecycle(
          `http://127.0.0.1:${streamingServer.address!.port}/truncated`,
        );

        expect(response.statusCode).toBe(200);
        expect(response.body).toBe('partial-');
        expect(response.aborted).toBe(true);
        expect(response.errorMessage).toBe('aborted');
      } finally {
        await streamingServer.stop();
        await closeServer(streamingBackend);
      }
    });

    it('tears down the upstream stream promptly when the downstream client aborts', async () => {
      let resolveBackendClose: ((closedAt: number) => void) | null = null;
      const backendClosed = new Promise<number>((resolve) => {
        resolveBackendClose = resolve;
      });

      const streamingBackend = http.createServer((req, res) => {
        res.writeHead(200, { 'content-type': 'text/plain' });

        const interval = setInterval(() => {
          res.write('chunk-');
        }, 20);
        interval.unref();

        req.on('close', () => {
          clearInterval(interval);
          resolveBackendClose?.(Date.now());
        });
      });

      await new Promise<void>((resolve) => {
        streamingBackend.listen(0, '127.0.0.1', () => resolve());
      });

      const address = streamingBackend.address();
      if (!address || typeof address === 'string') {
        throw new Error('Failed to start abort-stream backend');
      }

      const streamingServer = new AetherosServer({
        port: 0,
        host: '127.0.0.1',
        proxy: { target: `http://127.0.0.1:${address.port}` },
        logger,
      });
      await streamingServer.start();

      let clientAbortAt = 0;

      try {
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error('Timed out waiting to abort the downstream client'));
          }, 2000);
          timeout.unref();

          const req = http.request({
            hostname: '127.0.0.1',
            port: streamingServer.address!.port,
            path: '/abort',
            method: 'GET',
          }, (res) => {
            res.on('data', () => {
              if (clientAbortAt !== 0) {
                return;
              }

              clientAbortAt = Date.now();
              clearTimeout(timeout);
              req.destroy();
              resolve();
            });
          });

          req.on('error', () => {
            // Destroying the request is the behavior under test.
          });
          req.end();
        });

        const closedAt = await Promise.race([
          backendClosed,
          new Promise<number>((_, reject) => {
            const timeout = setTimeout(() => {
              reject(new Error('Timed out waiting for upstream teardown after downstream abort'));
            }, 500);
            timeout.unref();
          }),
        ]);

        expect(closedAt - clientAbortAt).toBeLessThan(150);
      } finally {
        await streamingServer.stop();
        await closeServer(streamingBackend);
      }
    });
  });

  describe('request body forwarding', () => {
    it('should forward JSON body correctly', async () => {
      const payload = JSON.stringify({ users: [{ name: 'Alice' }, { name: 'Bob' }] });
      const res = await httpRequest(`${serverUrl}/echo`, 'POST', payload);
      const body = JSON.parse(res.body);
      expect(body.body).toBe(payload);
    });

    it('should handle empty body', async () => {
      const res = await httpRequest(`${serverUrl}/echo`, 'POST');
      const body = JSON.parse(res.body);
      expect(body.body).toBeNull();
    });
  });

  describe('proxy error handling', () => {
    it('should return 502 when backend is unreachable', async () => {
      const badServer = new AetherosServer({
        port: 0,
        host: '127.0.0.1',
        proxy: { target: 'http://127.0.0.1:1' },
        logger,
      });
      await badServer.start();
      const badUrl = `http://127.0.0.1:${badServer.address!.port}`;

      const res = await httpRequest(`${badUrl}/anything`);
      await badServer.stop();

      expect(res.statusCode).toBe(502);
      const body = JSON.parse(res.body);
      expect(body.error).toBe('Bad Gateway');
    });
  });

  describe('query string forwarding', () => {
    it('should forward query parameters to the backend', async () => {
      const res = await httpRequest(`${serverUrl}/echo?foo=bar&baz=qux`);
      const body = JSON.parse(res.body);
      expect(body.url).toContain('foo=bar');
      expect(body.url).toContain('baz=qux');
    });
  });

  describe('path forwarding', () => {
    it('should forward nested paths correctly', async () => {
      const res = await httpRequest(`${serverUrl}/echo/nested/deep/path`);
      const body = JSON.parse(res.body);
      expect(body.path).toBe('/echo/nested/deep/path');
    });
  });
});
