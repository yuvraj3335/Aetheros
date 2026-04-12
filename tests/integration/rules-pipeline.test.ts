import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { AetherosServer } from '../../src/core/server.js';
import { createTestBackend, type TestBackend } from '../fixtures/test-backend.js';

function httpRequest(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method: options.method ?? 'GET',
      headers: options.headers,
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        statusCode: res.statusCode ?? 0,
        body: Buffer.concat(chunks).toString(),
      }));
    });
    req.on('error', reject);
    if (options.body) {
      req.write(options.body);
    }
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

  it('captures audit request and response bodies for rules that force the audit channel on', async () => {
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
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { format: 'json' },
        http: [
          { id: 'route-audit', url: `${backend.url}/health`, allowInternalTargets: true },
        ],
      },
      audit: {
        include: {
          request: true,
          response: true,
        },
        capture: {
          request: {
            enabled: true,
            body: true,
          },
          response: {
            enabled: true,
            body: true,
          },
        },
      },
    });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      rules: [
        {
          plugin: 'logging',
          match: { path: '/echo' },
          delivery: {
            outputs: [
              {
                channel: 'audit',
                transport: 'http',
                destinationId: 'route-audit',
              },
            ],
          },
        },
      ],
    });

    await server.start();

    const payload = JSON.stringify({ orderId: 'route-42' });
    const echo = await httpRequest(`http://127.0.0.1:${server.address!.port}/echo`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(payload)),
      },
      body: payload,
    });

    await server.stop();

    expect(echo.statusCode).toBe(200);
    expect(logs).toEqual(expect.arrayContaining([
      expect.objectContaining({
        channel: 'audit',
        eventType: 'http.request',
        path: '/echo',
        requestBody: payload,
      }),
      expect.objectContaining({
        channel: 'audit',
        eventType: 'http.response',
        path: '/echo',
        responseBody: expect.stringContaining('route-42'),
      }),
    ]));
  });

  it('keeps policy-resolution cache hit rate above 95% under steady traffic and invalidates on config changes', async () => {
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', { preset: 'service' });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger: pino({ level: 'silent' }),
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

    try {
      for (let index = 0; index < 24; index += 1) {
        const response = await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
        expect(response.statusCode).toBe(200);
      }

      const steadyState = server.getRuntimeMetricsCollector().getSnapshot();
      const hitRate = steadyState.policyCache.hitRate;
      expect(hitRate).not.toBeNull();
      expect(hitRate ?? 0).toBeGreaterThan(0.95);
      expect(steadyState.policyCache.hits).toBeGreaterThan(steadyState.policyCache.misses);

      const missesBeforeConfigChange = steadyState.policyCache.misses;

      await registry.updateConfig('logging', {
        preset: 'service',
        service: {
          name: 'cache-invalidated',
        },
      });

      const afterConfigChangeResponse = await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
      expect(afterConfigChangeResponse.statusCode).toBe(200);

      const afterConfigChange = server.getRuntimeMetricsCollector().getSnapshot();
      expect(afterConfigChange.policyCache.misses).toBe(missesBeforeConfigChange + 1);
    } finally {
      await server.stop();
    }
  });
});
