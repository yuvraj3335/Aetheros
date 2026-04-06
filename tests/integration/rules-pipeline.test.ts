import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { AetherosServer } from '../../src/core/server.js';
import { createTestBackend, type TestBackend } from '../fixtures/test-backend.js';

function httpRequest(url: string): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method: 'GET',
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        statusCode: res.statusCode ?? 0,
        body: Buffer.concat(chunks).toString(),
      }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('rules + logging pipeline integration', () => {
  let backend: TestBackend;

  beforeAll(async () => {
    backend = await createTestBackend();
  });

  afterAll(async () => {
    await backend.close();
  });

  it('applies logging rules without blocking proxying', async () => {
    const logs: Array<Record<string, unknown>> = [];
    const logger = pino({
      level: 'info',
      hooks: {
        logMethod(args, method) {
          const [record] = args;
          if (record && typeof record === 'object') {
            logs.push(record as Record<string, unknown>);
          }
          return method.apply(this, args);
        },
      },
    });

    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', { preset: 'service' });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      rules: [
        {
          plugin: 'logging',
          match: { path: '/health' },
          config: {
            capture: {
              response: { enabled: false },
            },
          },
        },
      ],
    });

    await server.start();

    const health = await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
    const echo = await httpRequest(`http://127.0.0.1:${server.address!.port}/echo`);

    await server.stop();

    expect(health.statusCode).toBe(200);
    expect(echo.statusCode).toBe(200);
    expect(logs.some((entry) => entry.path === '/health' && entry.eventType === 'http.response')).toBe(false);
    expect(logs.some((entry) => entry.path === '/echo' && entry.eventType === 'http.response')).toBe(true);
  });
});
