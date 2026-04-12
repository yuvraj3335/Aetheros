import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pino, { type Logger } from 'pino';
import { vi } from 'vitest';
import type { PlugContext, PlugRequest, PlugResponse } from '../../../../src/core/context.js';
import { resetLoggingProcessorRegistry } from '../../../../src/plugins/logging/processors.js';
import { resetLoggingSinkRegistry } from '../../../../src/plugins/logging/sinks.js';
import { resetLoggingVendorProfileRegistry } from '../../../../src/plugins/logging/vendor-profiles.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RuntimeState = Record<string, any>;

export function resetLoggingPluginTestState(): void {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetLoggingSinkRegistry();
  resetLoggingVendorProfileRegistry();
  resetLoggingProcessorRegistry();
}

export function createMockLogger(): Logger {
  const logger: Logger = pino({ enabled: false });
  vi.spyOn(logger, 'info').mockImplementation(() => undefined);
  vi.spyOn(logger, 'debug').mockImplementation(() => undefined);
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
  vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  vi.spyOn(logger, 'flush').mockImplementation((callback?: (error?: Error) => void) => {
    callback?.();
  });
  Reflect.set(logger, 'child', vi.fn(() => logger));
  return logger;
}

export function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-plugin-spillover-'));
}

export function createMockContext(overrides?: Partial<PlugRequest>): { ctx: PlugContext; logger: Logger } {
  const logger = createMockLogger();

  const request: PlugRequest = {
    id: 'req-123',
    correlationId: 'corr-123',
    traceId: 'trace-123',
    spanId: 'span-123',
    method: 'POST',
    url: '/orders?token=secret&page=1',
    path: '/orders',
    query: { token: 'secret', page: '1' },
    headers: {
      'user-agent': 'vitest',
      authorization: 'Bearer secret-token',
      'content-type': 'application/json',
      'x-api-key': 'api-secret',
    },
    clientIp: '127.0.0.1',
    body: Buffer.from(JSON.stringify({
      email: 'user@example.com',
      password: 'super-secret',
      nested: { ssn: '123-45-6789' },
    })),
    startTime: process.hrtime.bigint(),
    timestamp: Date.now(),
    ...overrides,
  };

  const response: PlugResponse = {
    statusCode: 200,
    headers: {
      'content-type': 'application/json',
      'set-cookie': 'session=secret',
    },
    body: Buffer.from(JSON.stringify({ ok: true, email: 'user@example.com' })),
    sent: false,
  };

  const ctx: PlugContext = {
    request,
    response,
    state: new Map(),
    targetUrl: 'http://localhost:8080',
    skipProxy: false,
    error: null,
    logger,
    timing: {
      pluginDurations: new Map([['logging:onRequest', 1.5]]),
      pluginErrors: new Set(),
      proxyDuration: 12,
      totalDuration: 18,
      requestBytes: 0,
      responseBytes: 0,
    },
    raw: {
      req: {} as PlugContext['raw']['req'],
      res: {} as PlugContext['raw']['res'],
    },
  };

  return { ctx, logger };
}
