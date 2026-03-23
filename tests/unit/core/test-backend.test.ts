import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import { createTestBackend, TestBackend } from '../../fixtures/test-backend.js';

function httpGet(url: string): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode!,
          headers: res.headers,
          body: Buffer.concat(chunks).toString(),
        });
      });
    }).on('error', reject);
  });
}

function httpRequest(url: string, method: string, body?: string): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method,
      headers: body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body).toString() } : {},
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ statusCode: res.statusCode!, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

describe('TestBackend', () => {
  let backend: TestBackend;

  afterEach(async () => {
    if (backend) await backend.close();
  });

  it('should start and respond on /health', async () => {
    backend = await createTestBackend();
    const res = await httpGet(`${backend.url}/health`);

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ status: 'ok' });
  });

  it('should echo request details on /echo', async () => {
    backend = await createTestBackend();
    const res = await httpRequest(`${backend.url}/echo`, 'POST', '{"test":true}');

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.method).toBe('POST');
    expect(body.body).toBe('{"test":true}');
    expect(body.path).toBe('/echo');
  });

  it('should return custom status codes', async () => {
    backend = await createTestBackend();
    const res = await httpGet(`${backend.url}/echo?status=404`);

    expect(res.statusCode).toBe(404);
  });

  it('should return custom headers on /custom-headers', async () => {
    backend = await createTestBackend();
    const res = await httpGet(`${backend.url}/custom-headers`);

    expect(res.headers['x-custom-header']).toBe('custom-value');
    expect(res.headers['x-backend']).toBe('test');
  });

  it('should simulate delays', async () => {
    backend = await createTestBackend();
    const start = Date.now();
    await httpGet(`${backend.url}/echo?delay=100`);
    const elapsed = Date.now() - start;

    expect(elapsed).toBeGreaterThanOrEqual(80);
  });

  it('should return default response for unknown paths', async () => {
    backend = await createTestBackend();
    const res = await httpGet(`${backend.url}/anything`);

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.message).toBe('test backend');
    expect(body.path).toBe('/anything');
  });
});
