import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import { ProxyManager, buildProxyPath, parseTargetUrl, stripHopByHopHeaders } from '../../../src/core/proxy.js';
import { createContext } from '../../../src/core/context.js';

type InternalAgent = http.Agent & { options: http.AgentOptions & { keepAliveTimeout?: number } };

function startTestBackend(handler: http.RequestListener): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, port: addr.port });
    });
  });
}

describe('ProxyManager', () => {
  const servers: http.Server[] = [];
  const proxies: ProxyManager[] = [];

  afterEach(() => {
    for (const s of servers) s.close();
    for (const p of proxies) p.close();
    servers.length = 0;
    proxies.length = 0;
  });

  it('uses bounded keep-alive pools for upstream HTTP and HTTPS reuse', () => {
    const proxy = new ProxyManager({ target: 'http://127.0.0.1:8080' });
    proxies.push(proxy);

    const agents = [
      Reflect.get(proxy, 'httpAgent') as InternalAgent,
      Reflect.get(proxy, 'httpsAgent') as InternalAgent,
    ];

    for (const agent of agents) {
      expect(agent.options.keepAlive).toBe(true);
      expect(agent.options.keepAliveTimeout).toBe(5_000);
      expect(agent.maxSockets).toBe(256);
      expect(agent.maxFreeSockets).toBe(32);
    }
  });

  it('should forward a GET request and capture the response', async () => {
    const { server: backend, port: backendPort } = await startTestBackend((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ message: 'hello', method: req.method, url: req.url }));
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    // Create a request to the proxy
    const { ctx, cleanup } = await createProxyRequest(proxy, backendPort, '/test');
    cleanup();

    expect(ctx.response.statusCode).toBe(200);
    expect(ctx.response.headers['content-type']).toBe('application/json');

    const body = JSON.parse(ctx.response.body!.toString());
    expect(body.message).toBe('hello');
    expect(body.method).toBe('GET');
    expect(body.url).toBe('/test');
  });

  it('should set X-Request-Id header on proxied requests', async () => {
    let receivedHeaders: http.IncomingHttpHeaders = {};

    const { server: backend, port: backendPort } = await startTestBackend((req, res) => {
      receivedHeaders = req.headers;
      res.writeHead(200);
      res.end('ok');
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    const { ctx, cleanup } = await createProxyRequest(proxy, backendPort, '/headers-test');
    cleanup();

    expect(receivedHeaders['x-request-id']).toBe(ctx.request.id);
  });

  it('should handle proxy errors (ECONNREFUSED)', async () => {
    // Point to a port nothing is listening on
    const proxy = new ProxyManager({ target: 'http://127.0.0.1:1' });
    proxies.push(proxy);

    const { error, cleanup } = await createProxyRequest(proxy, 1, '/fail');
    cleanup();

    expect(error).toBeDefined();
    expect(error!.message).toMatch(/ECONNREFUSED/);
  });

  it('should measure proxy duration', async () => {
    const { server: backend, port: backendPort } = await startTestBackend((req, res) => {
      setTimeout(() => {
        res.writeHead(200);
        res.end('delayed');
      }, 50);
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    const { ctx, cleanup } = await createProxyRequest(proxy, backendPort, '/slow');
    cleanup();

    expect(ctx.timing.proxyDuration).toBeGreaterThan(40);
  });

  it('should forward POST body correctly', async () => {
    let receivedBody = '';

    const { server: backend, port: backendPort } = await startTestBackend((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        receivedBody = Buffer.concat(chunks).toString();
        res.writeHead(200);
        res.end('ok');
      });
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    const { cleanup } = await createProxyRequestWithBody(proxy, backendPort, '/post', 'POST', '{"key":"value"}');
    cleanup();

    expect(receivedBody).toBe('{"key":"value"}');
  });

  it('should strip connection-token headers before forwarding', async () => {
    let receivedHeaders: http.IncomingHttpHeaders = {};

    const { server: backend, port: backendPort } = await startTestBackend((req, res) => {
      receivedHeaders = req.headers;
      res.writeHead(200);
      res.end('ok');
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    const { cleanup } = await createProxyRequest(proxy, backendPort, '/header-sanitize', {
      connection: 'x-hop-by-hop',
      'x-hop-by-hop': 'should-not-reach-backend',
      'x-keep-this': 'expected',
    });
    cleanup();

    expect(receivedHeaders['x-hop-by-hop']).toBeUndefined();
    expect(receivedHeaders['x-keep-this']).toBe('expected');
  });

  it('rejects CRLF characters in forwarded host headers', async () => {
    const { server: backend, port: backendPort } = await startTestBackend((_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });
    servers.push(backend);

    const proxy = new ProxyManager({
      target: `http://127.0.0.1:${backendPort}`,
      changeOrigin: false,
    });
    proxies.push(proxy);

    const result = await new Promise<{ error?: Error; cleanup: () => void }>((resolve) => {
      const frontServer = http.createServer(async (req, res) => {
        const ctx = createContext(req, res, {});
        req.headers.host = 'backend.example\r\nx-injected: yep';

        try {
          await proxy.forward(ctx);
          res.writeHead(200);
          res.end();
          resolve({ cleanup: () => frontServer.close() });
        } catch (error) {
          res.writeHead(400);
          res.end();
          resolve({ error: error as Error, cleanup: () => frontServer.close() });
        }
      });
      servers.push(frontServer);

      frontServer.listen(0, '127.0.0.1', () => {
        const addr = frontServer.address() as { port: number };
        http.get({
          hostname: '127.0.0.1',
          port: addr.port,
          path: '/header-injection',
          headers: { host: `localhost:${addr.port}` },
        }, (response) => {
          response.resume();
        });
      });
    });

    result.cleanup();
    expect(result.error?.message).toBe('Invalid Host header value: CRLF characters are not allowed');
  });

  it('should preserve a target base path when forwarding requests', async () => {
    const { server: backend, port: backendPort } = await startTestBackend((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ url: req.url }));
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}/base` });
    proxies.push(proxy);

    const { ctx, cleanup } = await createProxyRequest(
      proxy,
      backendPort,
      '/nested/path?x=1',
      {},
    );
    cleanup();

    const body = JSON.parse(ctx.response.body!.toString());
    expect(body.url).toBe('/base/nested/path?x=1');
  });

  it('should validate proxy target URLs eagerly', () => {
    expect(() => parseTargetUrl('not-a-url')).toThrow('Invalid proxy target URL');
    expect(() => parseTargetUrl('ftp://example.com')).toThrow('Unsupported proxy target protocol');
    expect(() => parseTargetUrl('http://user:pass@127.0.0.1:8080')).toThrow(
      'Proxy target URL must not include username/password credentials',
    );
  });

  it('rejects request-scoped internal target overrides by default', async () => {
    const { server: backend, port: backendPort } = await startTestBackend((_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    const { error, cleanup } = await createProxyRequest(
      proxy,
      backendPort,
      '/blocked-override',
      {},
      `http://127.0.0.1:${backendPort}`,
    );
    cleanup();

    expect(error?.message).toContain('proxy.allowInternalTargets is true');
  });

  it('allows request-scoped internal target overrides when opted in', async () => {
    const { server: backend, port: backendPort } = await startTestBackend((_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });
    servers.push(backend);

    const proxy = new ProxyManager({
      target: 'http://example.com',
      allowInternalTargets: true,
    });
    proxies.push(proxy);

    const { ctx, cleanup } = await createProxyRequest(
      proxy,
      backendPort,
      '/allowed-override',
      {},
      `http://127.0.0.1:${backendPort}`,
    );
    cleanup();

    expect(ctx.response.statusCode).toBe(200);
  });

  it('should merge target and request query parameters when building the upstream path', () => {
    const path = buildProxyPath(
      parseTargetUrl('http://127.0.0.1:8080/base?fixed=1', { allowInternalTargets: true }),
      '/nested/path?x=2&x=3',
    );

    expect(path).toBe('/base/nested/path?fixed=1&x=2&x=3');
  });

  it('caps streamed response body capture to avoid buffering large responses twice', async () => {
    const largeBody = 'x'.repeat(80);

    const { server: backend, port: backendPort } = await startTestBackend((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.write(largeBody.slice(0, 40));
      res.end(largeBody.slice(40));
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    const { ctx, clientBody, cleanup } = await createStreamingProxyRequest(proxy, backendPort, '/streamed', {
      streamResponse: true,
      captureResponseBody: true,
      maxCaptureBytes: 32,
    });
    cleanup();

    expect(clientBody).toBe(largeBody);
    expect(ctx.response.body).toBeNull();
    expect(ctx.state.get('_logging.responseBodyOmitted')).toEqual({
      kind: 'too-large',
      bytes: 80,
      maxBytes: 32,
      source: 'capture-limit',
    });
  });

  it('buffers the upstream body when streaming is disabled even if captureResponseBody is false', async () => {
    const { server: backend, port: backendPort } = await startTestBackend((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('buffer-me');
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    const { ctx, clientBody, cleanup } = await createBufferedProxyRequest(proxy, backendPort, '/buffered', {
      streamResponse: false,
      captureResponseBody: false,
    });
    cleanup();

    expect(ctx.response.body?.toString()).toBe('buffer-me');
    expect(clientBody).toBe('buffer-me');
  });

  it('pauses streamed writes until the downstream response drains', async () => {
    const writeOffsets: number[] = [];

    const { server: backend, port: backendPort } = await startTestBackend((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.write('first-');
      setTimeout(() => res.write('second-'), 5);
      setTimeout(() => res.end('third'), 10);
    });
    servers.push(backend);

    const proxy = new ProxyManager({ target: `http://127.0.0.1:${backendPort}` });
    proxies.push(proxy);

    const { clientBody, cleanup } = await createStreamingProxyRequest(
      proxy,
      backendPort,
      '/backpressure',
      {
        streamResponse: true,
        captureResponseBody: false,
      },
      undefined,
      (frontResponse) => {
        const originalWrite = frontResponse.write.bind(frontResponse);
        let firstWriteAt = 0;
        let writeCount = 0;

        frontResponse.write = ((chunk: unknown, encoding?: unknown, callback?: unknown) => {
          if (writeCount === 0) {
            firstWriteAt = Date.now();
          }
          writeOffsets.push(Date.now() - firstWriteAt);
          writeCount += 1;

          let result: boolean;
          if (typeof encoding === 'function') {
            result = originalWrite(chunk as never, encoding as never);
          } else if (callback !== undefined) {
            result = originalWrite(chunk as never, encoding as never, callback as never);
          } else if (encoding !== undefined) {
            result = originalWrite(chunk as never, encoding as never);
          } else {
            result = originalWrite(chunk as never);
          }

          if (writeCount === 1) {
            setTimeout(() => {
              frontResponse.emit('drain');
            }, 60);
            return false;
          }

          return result;
        }) as typeof frontResponse.write;
      },
    );
    cleanup();

    expect(clientBody).toBe('first-second-third');
    expect(writeOffsets).toHaveLength(3);
    expect(writeOffsets[1]).toBeGreaterThanOrEqual(40);
  });

  // Helper: creates a real HTTP server, sends a request, creates a context, and proxies
  async function createProxyRequest(
    proxy: ProxyManager,
    backendPort: number,
    path: string,
    clientHeaders: Record<string, string> = {},
    targetUrl?: string,
  ): Promise<{ ctx: ReturnType<typeof createContext>; error?: Error; cleanup: () => void }> {
    return new Promise((resolve) => {
      const frontServer = http.createServer(async (req, res) => {
        const ctx = createContext(req, res, targetUrl ? { targetUrl } : {});
        try {
          await proxy.forward(ctx);
          resolve({ ctx, cleanup: () => frontServer.close() });
        } catch (err) {
          resolve({ ctx, error: err as Error, cleanup: () => frontServer.close() });
        }
      });
      servers.push(frontServer);

      frontServer.listen(0, '127.0.0.1', () => {
        const addr = frontServer.address() as { port: number };
        const clientReq = http.request({
          hostname: '127.0.0.1',
          port: addr.port,
          path,
          method: 'GET',
          headers: { host: `localhost:${addr.port}`, ...clientHeaders },
        });
        clientReq.end();
      });
    });
  }

  async function createProxyRequestWithBody(
    proxy: ProxyManager,
    backendPort: number,
    path: string,
    method: string,
    body: string,
    targetUrl?: string,
  ): Promise<{ ctx: ReturnType<typeof createContext>; cleanup: () => void }> {
    return new Promise((resolve) => {
      const frontServer = http.createServer(async (req, res) => {
        const ctx = createContext(req, res, targetUrl ? { targetUrl } : {});
        try {
          await proxy.forward(ctx);
          resolve({ ctx, cleanup: () => frontServer.close() });
        } catch {
          resolve({ ctx, cleanup: () => frontServer.close() });
        }
      });
      servers.push(frontServer);

      frontServer.listen(0, '127.0.0.1', () => {
        const addr = frontServer.address() as { port: number };
        const clientReq = http.request({
          hostname: '127.0.0.1',
          port: addr.port,
          path,
          method,
          headers: {
            host: `localhost:${addr.port}`,
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(body).toString(),
          },
        });
        clientReq.write(body);
        clientReq.end();
      });
    });
  }

  async function createStreamingProxyRequest(
    proxy: ProxyManager,
    backendPort: number,
    path: string,
    options: { streamResponse: true; captureResponseBody: boolean; maxCaptureBytes?: number },
    targetUrl: string | undefined = undefined,
    decorateResponse?: (res: http.ServerResponse) => void,
  ): Promise<{ ctx: ReturnType<typeof createContext>; clientBody: string; cleanup: () => void }> {
    return new Promise((resolve) => {
      let currentContext: ReturnType<typeof createContext> | null = null;

      const frontServer = http.createServer(async (req, res) => {
        decorateResponse?.(res);
        const ctx = createContext(req, res, targetUrl ? { targetUrl } : {});
        currentContext = ctx;

        try {
          await proxy.forward(ctx, options);
        } catch {
          resolve({
            ctx,
            clientBody: '',
            cleanup: () => frontServer.close(),
          });
        }
      });
      servers.push(frontServer);

      frontServer.listen(0, '127.0.0.1', () => {
        const addr = frontServer.address() as { port: number };
        const clientReq = http.request({
          hostname: '127.0.0.1',
          port: addr.port,
          path,
          method: 'GET',
          headers: { host: `localhost:${addr.port}` },
        }, (clientRes) => {
          const chunks: Buffer[] = [];
          clientRes.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
          clientRes.on('end', () => {
            resolve({
              ctx: currentContext!,
              clientBody: Buffer.concat(chunks).toString(),
              cleanup: () => frontServer.close(),
            });
          });
        });
        clientReq.end();
      });
    });
  }

  async function createBufferedProxyRequest(
    proxy: ProxyManager,
    backendPort: number,
    path: string,
    options: { streamResponse: false; captureResponseBody: false },
    targetUrl?: string,
  ): Promise<{ ctx: ReturnType<typeof createContext>; clientBody: string; cleanup: () => void }> {
    return new Promise((resolve) => {
      let currentContext: ReturnType<typeof createContext> | null = null;

      const frontServer = http.createServer(async (req, res) => {
        const ctx = createContext(req, res, targetUrl ? { targetUrl } : {});
        currentContext = ctx;

        try {
          await proxy.forward(ctx, options);

          const headers = stripHopByHopHeaders({ ...ctx.response.headers });
          if (ctx.response.body) {
            headers['content-length'] = String(ctx.response.body.length);
          } else {
            delete headers['content-length'];
          }

          res.writeHead(ctx.response.statusCode, headers);
          res.end(ctx.response.body ?? undefined);
        } catch {
          res.writeHead(500);
          res.end();
        }
      });
      servers.push(frontServer);

      frontServer.listen(0, '127.0.0.1', () => {
        const addr = frontServer.address() as { port: number };
        const clientReq = http.request({
          hostname: '127.0.0.1',
          port: addr.port,
          path,
          method: 'GET',
          headers: { host: `localhost:${addr.port}` },
        }, (clientRes) => {
          const chunks: Buffer[] = [];
          clientRes.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
          clientRes.on('end', () => {
            resolve({
              ctx: currentContext!,
              clientBody: Buffer.concat(chunks).toString(),
              cleanup: () => frontServer.close(),
            });
          });
        });

        clientReq.end();
      });
    });
  }
});
