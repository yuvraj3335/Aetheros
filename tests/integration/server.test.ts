import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { AetherosServer } from '../../src/core/server.js';
import { createTestBackend, TestBackend } from '../fixtures/test-backend.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import type { Plugin } from '../../src/plugins/plugin.interface.js';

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

function streamingHttpRequest(
  url: string,
  method: string,
  chunks: string[],
  headers?: Record<string, string>,
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method,
      headers,
    }, (res) => {
      const responseChunks: Buffer[] = [];
      res.on('data', (chunk) => responseChunks.push(chunk));
      res.on('end', () => resolve({
        statusCode: res.statusCode!,
        headers: res.headers,
        body: Buffer.concat(responseChunks).toString(),
      }));
    });

    req.on('error', reject);
    for (const chunk of chunks) {
      req.write(chunk);
    }
    req.end();
  });
}

describe('AetherosServer integration', () => {
  let backend: TestBackend;
  let server: AetherosServer;
  let serverUrl: string;

  beforeAll(async () => {
    backend = await createTestBackend();

    const logger = pino({ level: 'silent' });
    server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
    });
    await server.start();

    const addr = server.address!;
    serverUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await server.stop();
    await backend.close();
  });

  it('should proxy GET requests to the backend', async () => {
    const res = await httpRequest(`${serverUrl}/health`);

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.status).toBe('ok');
  });

  it('should proxy POST requests with body', async () => {
    const res = await httpRequest(`${serverUrl}/echo`, 'POST', '{"key":"value"}');

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.method).toBe('POST');
    expect(body.body).toBe('{"key":"value"}');
  });

  it('stops the pipeline and skips proxying when a plugin responds directly through raw.res', async () => {
    let backendHits = 0;
    const countingBackend = http.createServer((_req, res) => {
      backendHits += 1;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise<void>((resolve) => countingBackend.listen(0, '127.0.0.1', () => resolve()));
    const backendAddress = countingBackend.address();
    if (!backendAddress || typeof backendAddress === 'string') {
      throw new Error('Failed to start counting backend');
    }

    const registry = new PluginRegistry();
    const directResponder: Plugin = {
      metadata: { name: 'direct-responder', version: '1.0.0', priority: 10 },
      async onRequest(ctx) {
        ctx.raw.res.writeHead(401, { 'content-type': 'application/json' });
        ctx.raw.res.end(JSON.stringify({ error: 'Denied' }));
      },
    };
    registry.register(directResponder);

    const directResponseServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: `http://127.0.0.1:${backendAddress.port}` },
      logger: pino({ level: 'silent' }),
      registry,
    });
    await directResponseServer.start();

    try {
      const res = await httpRequest(`http://127.0.0.1:${directResponseServer.address!.port}/anything`);

      expect(res.statusCode).toBe(401);
      expect(JSON.parse(res.body)).toEqual({ error: 'Denied' });
      expect(backendHits).toBe(0);
    } finally {
      await directResponseServer.stop();
      await new Promise<void>((resolve, reject) => {
        countingBackend.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('reframes buffered request bodies when plugins rewrite them before proxying', async () => {
    const registry = new PluginRegistry();
    const rewritePlugin: Plugin = {
      metadata: { name: 'body-rewriter', version: '1.0.0', priority: 10 },
      async onRequest(ctx) {
        ctx.request.body = Buffer.from('rewritten');
      },
    };
    registry.register(rewritePlugin);

    const rewriteServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url, timeout: 200 },
      logger: pino({ level: 'silent' }),
      registry,
      bufferRequestBody: true,
    });
    await rewriteServer.start();
    const rewriteUrl = `http://127.0.0.1:${rewriteServer.address!.port}`;

    const res = await httpRequest(rewriteUrl + '/echo', 'POST', '{"original":"payload"}');

    await rewriteServer.stop();

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.body).toBe('rewritten');
    expect(body.headers['content-length']).toBe(String(Buffer.byteLength('rewritten')));
  });

  it('drops stale content-length headers when plugins clear a buffered request body', async () => {
    const registry = new PluginRegistry();
    const stripBodyPlugin: Plugin = {
      metadata: { name: 'body-stripper', version: '1.0.0', priority: 10 },
      async onRequest(ctx) {
        ctx.request.body = null;
      },
    };
    registry.register(stripBodyPlugin);

    const rewriteServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url, timeout: 200 },
      logger: pino({ level: 'silent' }),
      registry,
      bufferRequestBody: true,
    });
    await rewriteServer.start();
    const rewriteUrl = `http://127.0.0.1:${rewriteServer.address!.port}`;

    const res = await httpRequest(rewriteUrl + '/echo', 'POST', '{"original":"payload"}');

    await rewriteServer.stop();

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.body).toBeNull();
    expect(body.headers['content-length']).toBe('0');
  });

  it('returns 413 when buffered request bodies exceed the configured limit without a Content-Length header', async () => {
    const limitedServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger: pino({ level: 'silent' }),
      bufferRequestBody: true,
      maxRequestBodyBytes: 16,
    });
    await limitedServer.start();
    const limitedUrl = `http://127.0.0.1:${limitedServer.address!.port}`;

    const res = await streamingHttpRequest(
      `${limitedUrl}/echo`,
      'POST',
      ['{"too":"', 'large-payload"}'],
      { 'content-type': 'application/json' },
    );

    await limitedServer.stop();

    expect(res.statusCode).toBe(413);
    expect(JSON.parse(res.body)).toEqual({
      error: 'Payload Too Large',
      message: 'Buffered request body exceeded the configured limit of 16 bytes',
    });
  });

  it('returns 413 when buffered request bodies exceed the configured limit with a Content-Length header', async () => {
    const limitedServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger: pino({ level: 'silent' }),
      bufferRequestBody: true,
      maxRequestBodyBytes: 16,
    });
    await limitedServer.start();
    const limitedUrl = `http://127.0.0.1:${limitedServer.address!.port}`;

    const res = await httpRequest(
      `${limitedUrl}/echo`,
      'POST',
      '{"too":"large-payload"}',
    );

    await limitedServer.stop();

    expect(res.statusCode).toBe(413);
    expect(JSON.parse(res.body)).toEqual({
      error: 'Payload Too Large',
      message: 'Buffered request body exceeded the configured limit of 16 bytes',
    });
  });

  it('should forward request headers to the backend', async () => {
    const res = await httpRequest(`${serverUrl}/echo`, 'GET', undefined, {
      'x-custom': 'test-header',
    });

    const body = JSON.parse(res.body);
    expect(body.headers['x-custom']).toBe('test-header');
  });

  it('should add X-Request-Id to the response', async () => {
    const res = await httpRequest(`${serverUrl}/health`);

    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('should preserve backend response status codes', async () => {
    const res = await httpRequest(`${serverUrl}/echo?status=404`);

    expect(res.statusCode).toBe(404);
  });

  it('should preserve backend response headers', async () => {
    const res = await httpRequest(`${serverUrl}/custom-headers`);

    expect(res.headers['x-custom-header']).toBe('custom-value');
    expect(res.headers['x-backend']).toBe('test');
  });

  it('should return 502 when backend is unreachable', async () => {
    const badServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: 'http://127.0.0.1:1' },
      logger: pino({ level: 'silent' }),
    });
    await badServer.start();
    const badUrl = `http://127.0.0.1:${badServer.address!.port}`;

    const res = await httpRequest(`${badUrl}/anything`);
    await badServer.stop();

    expect(res.statusCode).toBe(502);
    const body = JSON.parse(res.body);
    expect(body.error).toBe('Bad Gateway');
  });

  it('lets onError hooks replace the default upstream failure response', async () => {
    const registry = new PluginRegistry();
    const errorResponder: Plugin = {
      metadata: { name: 'error-responder', version: '1.0.0', priority: 10 },
      async onError(ctx) {
        ctx.response.statusCode = 418;
        ctx.response.headers['content-type'] = 'application/json';
        ctx.response.headers['x-plugin-error'] = 'handled';
        ctx.response.body = Buffer.from(JSON.stringify({ error: 'plugin-handled' }));
      },
    };
    registry.register(errorResponder);

    const badServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: 'http://127.0.0.1:1' },
      logger: pino({ level: 'silent' }),
      registry,
    });
    await badServer.start();
    const badUrl = `http://127.0.0.1:${badServer.address!.port}`;

    const res = await httpRequest(`${badUrl}/anything`);
    await badServer.stop();

    expect(res.statusCode).toBe(418);
    expect(res.headers['x-plugin-error']).toBe('handled');
    expect(JSON.parse(res.body)).toEqual({ error: 'plugin-handled' });
  });

  it('should handle PUT and DELETE methods', async () => {
    const putRes = await httpRequest(`${serverUrl}/echo`, 'PUT', '{"update":true}');
    expect(putRes.statusCode).toBe(200);
    expect(JSON.parse(putRes.body).method).toBe('PUT');

    const delRes = await httpRequest(`${serverUrl}/echo`, 'DELETE');
    expect(delRes.statusCode).toBe(200);
    expect(JSON.parse(delRes.body).method).toBe('DELETE');
  });

  it('should reject startup cleanly when the listen port is already in use', async () => {
    const blocker = http.createServer();
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', () => resolve()));
    const address = blocker.address() as { port: number };

    const blockedServer = new AetherosServer({
      port: address.port,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger: pino({ level: 'silent' }),
    });

    await expect(blockedServer.start()).rejects.toMatchObject({ code: 'EADDRINUSE' });

    await new Promise<void>((resolve) => blocker.close(() => resolve()));
  });

  it('accepts logging rules even when the logging plugin is not registered', () => {
    expect(() => new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger: pino({ level: 'silent' }),
      rules: [
        {
          plugin: 'logging',
          match: { path: '/health' },
          config: {
            enrichment: {
              staticFields: {
                'deployment.tier': 'test',
              },
            },
          },
        },
      ],
    })).not.toThrow();
  });
});
