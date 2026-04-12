import { describe, it, expect } from 'vitest';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { createContext } from '../../../src/core/context.js';

function createMockReq(overrides: Partial<IncomingMessage> & { url?: string; method?: string; headers?: Record<string, string> } = {}): IncomingMessage {
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  req.url = overrides.url ?? '/test?foo=bar';
  req.method = overrides.method ?? 'GET';
  if (overrides.headers) {
    for (const [key, value] of Object.entries(overrides.headers)) {
      req.headers[key.toLowerCase()] = value;
    }
  }
  if (!req.headers.host) {
    req.headers.host = 'localhost:3000';
  }
  // Set a remoteAddress on the socket
  Object.defineProperty(socket, 'remoteAddress', { value: '192.168.1.100', writable: true });
  return req;
}

function createMockRes(req: IncomingMessage): ServerResponse {
  return new ServerResponse(req);
}

describe('createContext', () => {
  it('should create a context with all required fields', () => {
    const req = createMockReq();
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    expect(ctx.request).toBeDefined();
    expect(ctx.response).toBeDefined();
    expect(ctx.state).toBeInstanceOf(Map);
    expect(ctx.targetUrl).toBe('http://localhost:8080');
    expect(ctx.skipProxy).toBe(false);
    expect(ctx.error).toBeNull();
    expect(ctx.logger).toBeDefined();
    expect(ctx.timing).toBeDefined();
    expect(ctx.raw.req).toBe(req);
    expect(ctx.raw.res).toBe(res);
  });

  it('should populate request fields correctly', () => {
    const req = createMockReq({ url: '/api/users?page=1&sort=name', method: 'POST' });
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    expect(ctx.request.method).toBe('POST');
    expect(ctx.request.url).toBe('/api/users?page=1&sort=name');
    expect(ctx.request.path).toBe('/api/users');
    expect(ctx.request.query).toEqual({ page: '1', sort: 'name' });
    expect(ctx.request.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(typeof ctx.request.startTime).toBe('bigint');
    expect(typeof ctx.request.timestamp).toBe('number');
    expect(ctx.request.body).toBeNull();
  });

  it('should set clientIp from socket remoteAddress', () => {
    const req = createMockReq();
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    expect(ctx.request.clientIp).toBe('192.168.1.100');
  });

  it('should ignore X-Forwarded-For when trustProxy is disabled', () => {
    const req = createMockReq({ headers: { 'x-forwarded-for': '10.0.0.1, 172.16.0.1' } });
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    expect(ctx.request.clientIp).toBe('192.168.1.100');
  });

  it('should prefer X-Forwarded-For header for clientIp when trustProxy is enabled', () => {
    const req = createMockReq({ headers: { 'x-forwarded-for': '10.0.0.1, 172.16.0.1' } });
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080', trustProxy: true });

    expect(ctx.request.clientIp).toBe('10.0.0.1');
  });

  it('should accept an IPv6 X-Forwarded-For hop when trustProxy is enabled', () => {
    const req = createMockReq({ headers: { 'x-forwarded-for': '2001:db8::10, 198.51.100.1' } });
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080', trustProxy: true });

    expect(ctx.request.clientIp).toBe('2001:db8::10');
  });

  it('should skip empty X-Forwarded-For header entries when trustProxy is enabled', () => {
    const req = createMockReq();
    req.headers['x-forwarded-for'] = [' ', '10.0.0.1, 172.16.0.1'];
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080', trustProxy: true });

    expect(ctx.request.clientIp).toBe('10.0.0.1');
  });

  it('should fall back to remoteAddress when trustProxy is enabled but the first X-Forwarded-For hop is empty', () => {
    const req = createMockReq({ headers: { 'x-forwarded-for': ' , 10.0.0.1' } });
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080', trustProxy: true });

    expect(ctx.request.clientIp).toBe('192.168.1.100');
  });

  it('should fall back to remoteAddress when trustProxy is enabled but the first X-Forwarded-For hop is not an IP', () => {
    const req = createMockReq({ headers: { 'x-forwarded-for': 'not-an-ip, 10.0.0.1' } });
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080', trustProxy: true });

    expect(ctx.request.clientIp).toBe('192.168.1.100');
  });

  it('should initialize response with defaults', () => {
    const req = createMockReq();
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    expect(ctx.response.statusCode).toBe(200);
    expect(ctx.response.headers).toEqual({});
    expect(ctx.response.body).toBeNull();
    expect(ctx.response.sent).toBe(false);
  });

  it('should initialize timing with empty durations', () => {
    const req = createMockReq();
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    expect(ctx.timing.pluginDurations).toBeInstanceOf(Map);
    expect(ctx.timing.pluginDurations.size).toBe(0);
    expect(ctx.timing.pluginErrors).toBeInstanceOf(Set);
    expect(ctx.timing.pluginErrors.size).toBe(0);
    expect(ctx.timing.proxyDuration).toBe(0);
    expect(ctx.timing.totalDuration).toBe(0);
    expect(ctx.timing.requestBytes).toBe(0);
    expect(ctx.timing.responseBytes).toBe(0);
  });

  it('should create a child logger with requestId', () => {
    const req = createMockReq();
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    // pino child loggers have bindings
    const bindings = ctx.logger.bindings();
    expect(bindings.requestId).toBe(ctx.request.id);
  });

  it('should handle multiple query values for the same key', () => {
    const req = createMockReq({ url: '/search?tag=a&tag=b&tag=c' });
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    expect(ctx.request.query.tag).toEqual(['a', 'b', 'c']);
  });

  it('should handle requests with no query string', () => {
    const req = createMockReq({ url: '/health' });
    const res = createMockRes(req);
    const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

    expect(ctx.request.path).toBe('/health');
    expect(ctx.request.query).toEqual({});
  });

  it('should generate unique request IDs', () => {
    const req1 = createMockReq();
    const req2 = createMockReq();
    const ctx1 = createContext(req1, createMockRes(req1), { targetUrl: 'http://localhost:8080' });
    const ctx2 = createContext(req2, createMockRes(req2), { targetUrl: 'http://localhost:8080' });

    expect(ctx1.request.id).not.toBe(ctx2.request.id);
  });

  describe('correlation ID', () => {
    it('should use requestId as correlationId when no correlation headers present', () => {
      const req = createMockReq();
      const res = createMockRes(req);
      const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

      expect(ctx.request.correlationId).toBe(ctx.request.id);
    });

    it('should extract correlationId from x-request-id header', () => {
      const req = createMockReq({ headers: { 'x-request-id': 'ext-req-123' } });
      const res = createMockRes(req);
      const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

      expect(ctx.request.correlationId).toBe('ext-req-123');
    });

    it('should extract correlationId from x-correlation-id header', () => {
      const req = createMockReq({ headers: { 'x-correlation-id': 'corr-456' } });
      const res = createMockRes(req);
      const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

      expect(ctx.request.correlationId).toBe('corr-456');
    });

    it('should skip blank x-request-id header array entries and use the first non-empty value', () => {
      const req = createMockReq();
      req.headers['x-request-id'] = [' ', 'ext-req-123'];
      const res = createMockRes(req);
      const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

      expect(ctx.request.correlationId).toBe('ext-req-123');
      expect(ctx.logger.bindings().correlationId).toBe('ext-req-123');
    });

    it('should extract trace-id from traceparent header', () => {
      const req = createMockReq({ headers: { traceparent: '00-abcdef1234567890abcdef1234567890-1234567890abcdef-01' } });
      const res = createMockRes(req);
      const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

      expect(ctx.request.correlationId).toBe('abcdef1234567890abcdef1234567890');
    });

    it('should prefer traceparent over x-request-id by default', () => {
      const req = createMockReq({
        headers: {
          traceparent: '00-trace123-span456-01',
          'x-request-id': 'req-789',
        },
      });
      const res = createMockRes(req);
      const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

      expect(ctx.request.correlationId).toBe('trace123');
    });

    it('should use custom correlation header priority', () => {
      const req = createMockReq({
        headers: {
          'x-request-id': 'req-789',
          'x-correlation-id': 'corr-456',
        },
      });
      const res = createMockRes(req);
      const ctx = createContext(req, res, {
        targetUrl: 'http://localhost:8080',
        correlationHeaders: ['x-correlation-id', 'x-request-id'],
      });

      expect(ctx.request.correlationId).toBe('corr-456');
    });

    it('should bind correlationId to logger', () => {
      const req = createMockReq({ headers: { 'x-request-id': 'ext-req-999' } });
      const res = createMockRes(req);
      const ctx = createContext(req, res, { targetUrl: 'http://localhost:8080' });

      const bindings = ctx.logger.bindings();
      expect(bindings.correlationId).toBe('ext-req-999');
    });
  });
});
