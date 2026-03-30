import { describe, it, expect } from 'vitest';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { createContext } from '../../../src/core/context.js';

function createMockReq(headers: Record<string, string> = {}, url = '/test'): IncomingMessage {
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  req.url = url;
  req.method = 'GET';
  req.headers = { host: 'localhost', ...headers };
  return req;
}

function createMockRes(): ServerResponse {
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  return new ServerResponse(req);
}

describe('Context trace extraction', () => {
  it('should extract traceId and spanId from traceparent', () => {
    const req = createMockReq({
      traceparent: '00-abcdef1234567890abcdef1234567890-1234567890abcdef-01',
    });
    const ctx = createContext(req, createMockRes(), {});

    expect(ctx.request.traceId).toBe('abcdef1234567890abcdef1234567890');
    expect(ctx.request.spanId).toBe('1234567890abcdef');
    expect(ctx.request.correlationId).toBe('abcdef1234567890abcdef1234567890');
  });

  it('should extract traceId and spanId from B3 single header', () => {
    const req = createMockReq({
      b3: 'b3trace1234567890-b3span12345678-1-parentspan1234',
    });
    const ctx = createContext(req, createMockRes(), {});

    expect(ctx.request.traceId).toBe('b3trace1234567890');
    expect(ctx.request.spanId).toBe('b3span12345678');
    expect(ctx.request.correlationId).toBe('b3trace1234567890');
  });

  it('should extract traceId from x-b3-traceid', () => {
    const req = createMockReq({
      'x-b3-traceid': 'multi-trace-id',
      'x-b3-spanid': 'multi-span-id',
    });
    const ctx = createContext(req, createMockRes(), {});

    expect(ctx.request.traceId).toBe('multi-trace-id');
    expect(ctx.request.spanId).toBe('multi-span-id');
    expect(ctx.request.correlationId).toBe('multi-trace-id');
  });

  it('should prefer traceparent over B3', () => {
    const req = createMockReq({
      traceparent: '00-tptraceabc-tpspanabc-01',
      b3: 'b3trace-b3span-1',
    });
    const ctx = createContext(req, createMockRes(), {});

    // traceparent comes first in default priority
    expect(ctx.request.traceId).toBe('tptraceabc');
    expect(ctx.request.spanId).toBe('tpspanabc');
  });

  it('should ignore malformed traceparent values and fall back to a later correlation header', () => {
    const req = createMockReq({
      traceparent: '00-- -01',
      'x-request-id': 'ext-req-id-123',
    });
    const ctx = createContext(req, createMockRes(), {});

    expect(ctx.request.correlationId).toBe('ext-req-id-123');
    expect(ctx.request.traceId).toBeUndefined();
    expect(ctx.request.spanId).toBeUndefined();
  });

  it('should ignore malformed B3 values and fall back to a later correlation header', () => {
    const req = createMockReq({
      b3: 'traceonly-',
      'x-request-id': 'ext-req-id-456',
    });
    const ctx = createContext(req, createMockRes(), {});

    expect(ctx.request.correlationId).toBe('ext-req-id-456');
    expect(ctx.request.traceId).toBeUndefined();
    expect(ctx.request.spanId).toBeUndefined();
  });

  it('should ignore blank correlation headers and keep a later non-empty value', () => {
    const req = createMockReq({
      'x-request-id': '   ',
      'x-correlation-id': 'corr-789',
    });
    const ctx = createContext(req, createMockRes(), {});

    expect(ctx.request.correlationId).toBe('corr-789');
    expect(ctx.request.traceId).toBeUndefined();
    expect(ctx.request.spanId).toBeUndefined();
  });

  it('should fall back to x-request-id for correlationId when no trace headers present', () => {
    const req = createMockReq({
      'x-request-id': 'ext-req-id-123',
    });
    const ctx = createContext(req, createMockRes(), {});

    expect(ctx.request.correlationId).toBe('ext-req-id-123');
    expect(ctx.request.traceId).toBeUndefined();
    expect(ctx.request.spanId).toBeUndefined();
  });

  it('should generate correlationId = requestId when no headers present', () => {
    const req = createMockReq();
    const ctx = createContext(req, createMockRes(), {});

    expect(ctx.request.correlationId).toBe(ctx.request.id);
    expect(ctx.request.traceId).toBeUndefined();
    expect(ctx.request.spanId).toBeUndefined();
  });

  it('should respect custom correlationHeaders priority', () => {
    const req = createMockReq({
      'x-custom-trace': 'custom-value',
      'x-request-id': 'fallback-value',
    });
    const ctx = createContext(req, createMockRes(), {
      correlationHeaders: ['x-custom-trace', 'x-request-id'],
    });

    expect(ctx.request.correlationId).toBe('custom-value');
  });
});
