import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { httpRequestMock, httpsRequestMock } = vi.hoisted(() => ({
  httpRequestMock: vi.fn(),
  httpsRequestMock: vi.fn(),
}));

vi.mock('node:http', () => ({
  default: {
    request: httpRequestMock,
  },
}));

vi.mock('node:https', () => ({
  default: {
    request: httpsRequestMock,
  },
}));

import { apiRequest, ensureApiSuccess } from '../../../src/cli/api-client.js';

function mockTransport(
  requestMock: ReturnType<typeof vi.fn>,
  response: { statusCode?: number; body?: string },
) {
  requestMock.mockImplementation((options: unknown, callback: (response: EventEmitter & { statusCode?: number }) => void) => {
    const req = new EventEmitter() as EventEmitter & {
      write: ReturnType<typeof vi.fn>;
      end: ReturnType<typeof vi.fn>;
    };
    req.write = vi.fn();
    req.end = vi.fn(() => {
      const res = new EventEmitter() as EventEmitter & { statusCode?: number };
      res.statusCode = response.statusCode ?? 200;
      callback(res);
      if (response.body) {
        res.emit('data', Buffer.from(response.body));
      }
      res.emit('end');
    });

    Object.assign(req, { options });
    return req;
  });
}

describe('CLI api-client helpers', () => {
  beforeEach(() => {
    httpRequestMock.mockReset();
    httpsRequestMock.mockReset();
    delete process.env.AETHEROS_ADMIN_URL;
    delete process.env.AETHEROS_ADMIN_API_KEY;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.AETHEROS_ADMIN_URL;
    delete process.env.AETHEROS_ADMIN_API_KEY;
  });

  describe('ensureApiSuccess', () => {
    it('should not throw for successful responses', () => {
      expect(() => ensureApiSuccess({ statusCode: 200, data: { ok: true } }, 'fallback')).not.toThrow();
    });

    it('should use structured API error messages when present', () => {
      expect(() =>
        ensureApiSuccess(
          { statusCode: 500, data: { error: 'service unavailable' } },
          'fallback',
        ),
      ).toThrow('service unavailable');
    });

    it('should use plain-string response bodies when present', () => {
      expect(() => ensureApiSuccess({ statusCode: 500, data: 'server exploded' }, 'fallback')).toThrow('server exploded');
    });

    it('should use nested API error envelope messages when present', () => {
      expect(() =>
        ensureApiSuccess(
          {
            statusCode: 500,
            data: {
              error: {
                code: 'internal_error',
                message: 'structured admin failure',
                requestId: 'req-123',
              },
            },
          },
          'fallback',
        ),
      ).toThrow('structured admin failure');
    });

    it('should fall back to the provided message when no API error is available', () => {
      expect(() => ensureApiSuccess({ statusCode: 500, data: { ok: false } }, 'fallback')).toThrow('fallback');
    });
  });

  describe('apiRequest', () => {
    it('should use node:http for HTTP admin URLs', async () => {
      process.env.AETHEROS_ADMIN_URL = 'http://127.0.0.1:9090';
      mockTransport(httpRequestMock, {
        statusCode: 200,
        body: JSON.stringify({ ok: true }),
      });

      const response = await apiRequest('/health');

      expect(response).toEqual({ statusCode: 200, data: { ok: true } });
      expect(httpRequestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          hostname: '127.0.0.1',
          port: '9090',
          path: '/health',
          method: 'GET',
        }),
        expect.any(Function),
      );
      expect(httpsRequestMock).not.toHaveBeenCalled();
    });

    it('should use node:https for HTTPS admin URLs', async () => {
      process.env.AETHEROS_ADMIN_URL = 'https://admin.example.com:9443';
      mockTransport(httpsRequestMock, {
        statusCode: 200,
        body: JSON.stringify({ ok: true }),
      });

      const response = await apiRequest('/plugins');

      expect(response).toEqual({ statusCode: 200, data: { ok: true } });
      expect(httpsRequestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          hostname: 'admin.example.com',
          port: '9443',
          path: '/plugins',
          method: 'GET',
          rejectUnauthorized: true,
        }),
        expect.any(Function),
      );
      expect(httpRequestMock).not.toHaveBeenCalled();
    });

    it('preserves admin URL path prefixes when building requests', async () => {
      process.env.AETHEROS_ADMIN_URL = 'https://admin.example.com:9443/aetheros/api';
      mockTransport(httpsRequestMock, {
        statusCode: 200,
        body: JSON.stringify({ ok: true }),
      });

      await apiRequest('/plugins');

      expect(httpsRequestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: '/aetheros/api/plugins',
          method: 'GET',
        }),
        expect.any(Function),
      );
    });

    it('allows callers to override the admin base URL per request', async () => {
      process.env.AETHEROS_ADMIN_URL = 'http://127.0.0.1:9090';
      mockTransport(httpsRequestMock, {
        statusCode: 200,
        body: JSON.stringify({ ok: true }),
      });

      await apiRequest('/health', 'GET', undefined, {
        baseUrl: 'https://fleet.example.com:9443/admin',
      });

      expect(httpsRequestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          hostname: 'fleet.example.com',
          port: '9443',
          path: '/admin/health',
          method: 'GET',
          rejectUnauthorized: true,
        }),
        expect.any(Function),
      );
      expect(httpRequestMock).not.toHaveBeenCalled();
    });

    it('allows callers to opt out of HTTPS certificate verification explicitly', async () => {
      process.env.AETHEROS_ADMIN_URL = 'https://admin.example.com:9443';
      mockTransport(httpsRequestMock, {
        statusCode: 200,
        body: JSON.stringify({ ok: true }),
      });

      await apiRequest('/health', 'GET', undefined, {
        insecure: true,
      });

      expect(httpsRequestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          hostname: 'admin.example.com',
          port: '9443',
          path: '/health',
          method: 'GET',
          rejectUnauthorized: false,
        }),
        expect.any(Function),
      );
    });

    it('should send JSON payloads with content headers', async () => {
      process.env.AETHEROS_ADMIN_URL = 'http://127.0.0.1:9090';
      mockTransport(httpRequestMock, {
        statusCode: 200,
        body: JSON.stringify({ ok: true }),
      });

      await apiRequest('/config', 'PUT', { enabled: true });

      expect(httpRequestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          path: '/config',
          method: 'PUT',
          headers: expect.objectContaining({
            'content-type': 'application/json',
            'content-length': expect.any(String),
          }),
        }),
        expect.any(Function),
      );
    });

    it('sends the configured admin API key as a bearer token', async () => {
      process.env.AETHEROS_ADMIN_URL = 'http://127.0.0.1:9090';
      process.env.AETHEROS_ADMIN_API_KEY = 'top-secret-admin-key';
      mockTransport(httpRequestMock, {
        statusCode: 200,
        body: JSON.stringify({ ok: true }),
      });

      await apiRequest('/plugins');

      expect(httpRequestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: expect.objectContaining({
            authorization: 'Bearer top-secret-admin-key',
          }),
        }),
        expect.any(Function),
      );
    });

    it('fails fast for unsupported admin URL protocols', async () => {
      process.env.AETHEROS_ADMIN_URL = 'ftp://admin.example.com';

      await expect(apiRequest('/plugins')).rejects.toThrow(
        'Admin API URL must use http:// or https:// (received "ftp:").',
      );
      expect(httpRequestMock).not.toHaveBeenCalled();
      expect(httpsRequestMock).not.toHaveBeenCalled();
    });

    it('rejects admin URLs with inline credentials before opening a socket', async () => {
      process.env.AETHEROS_ADMIN_URL = 'https://user:secret@admin.example.com:9443';

      await expect(apiRequest('/plugins')).rejects.toThrow(
        'Admin API URL must not include username/password credentials.',
      );
      expect(httpRequestMock).not.toHaveBeenCalled();
      expect(httpsRequestMock).not.toHaveBeenCalled();
    });

    it('rejects when the admin API response is aborted before it completes', async () => {
      process.env.AETHEROS_ADMIN_URL = 'http://127.0.0.1:9090';
      httpRequestMock.mockImplementation((options: unknown, callback: (response: EventEmitter & { statusCode?: number; complete?: boolean }) => void) => {
        const req = new EventEmitter() as EventEmitter & {
          end: ReturnType<typeof vi.fn>;
          write: ReturnType<typeof vi.fn>;
        };
        req.write = vi.fn();
        req.end = vi.fn(() => {
          const res = new EventEmitter() as EventEmitter & { statusCode?: number; complete?: boolean };
          res.statusCode = 200;
          res.complete = false;
          callback(res);
          res.emit('data', Buffer.from('{"partial":'));
          res.emit('aborted');
        });
        return req;
      });

      await expect(apiRequest('/health')).rejects.toThrow(
        'Admin API response from http://127.0.0.1:9090 was interrupted before completion',
      );
    });

    it('rejects when reading the admin API response stream fails', async () => {
      process.env.AETHEROS_ADMIN_URL = 'http://127.0.0.1:9090';
      httpRequestMock.mockImplementation((options: unknown, callback: (response: EventEmitter & { statusCode?: number }) => void) => {
        const req = new EventEmitter() as EventEmitter & {
          end: ReturnType<typeof vi.fn>;
          write: ReturnType<typeof vi.fn>;
        };
        req.write = vi.fn();
        req.end = vi.fn(() => {
          const res = new EventEmitter() as EventEmitter & { statusCode?: number };
          res.statusCode = 200;
          callback(res);
          res.emit('error', new Error('socket hang up'));
        });
        return req;
      });

      await expect(apiRequest('/health')).rejects.toThrow(
        'Failed to read admin API response from http://127.0.0.1:9090: socket hang up',
      );
    });
  });
});
