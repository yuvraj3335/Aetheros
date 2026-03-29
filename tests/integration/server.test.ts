import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { PlugCoreServer } from '../../src/core/server.js';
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

describe('PlugCoreServer integration', () => {
  let backend: TestBackend;
  let server: PlugCoreServer;
  let serverUrl: string;

  beforeAll(async () => {
    backend = await createTestBackend();

    const logger = pino({ level: 'silent' });
    server = new PlugCoreServer({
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

  it('returns 413 when buffered request bodies exceed the configured limit without a Content-Length header', async () => {
    const limitedServer = new PlugCoreServer({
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
    const limitedServer = new PlugCoreServer({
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
    const badServer = new PlugCoreServer({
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

    const blockedServer = new PlugCoreServer({
      port: address.port,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger: pino({ level: 'silent' }),
    });

    await expect(blockedServer.start()).rejects.toMatchObject({ code: 'EADDRINUSE' });

    await new Promise<void>((resolve) => blocker.close(() => resolve()));
  });

  it('accepts logging rules even when the logging plugin is not registered', () => {
    expect(() => new PlugCoreServer({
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
