import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { AdminServer } from '../../src/admin/server.js';
import { PlugCoreServer } from '../../src/core/server.js';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createTestBackend, type TestBackend } from '../fixtures/test-backend.js';

function httpJsonRequest(
  baseUrl: string,
  path: string,
  method = 'GET',
  body?: Record<string, unknown>,
): Promise<{ statusCode: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = body ? JSON.stringify(body) : undefined;

    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: payload
        ? {
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(payload).toString(),
          }
        : undefined,
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString();
        resolve({
          statusCode: res.statusCode ?? 0,
          body: raw.length > 0 ? JSON.parse(raw) : null,
        });
      });
    });

    req.on('error', reject);
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

describe('admin API integration', () => {
  const logger = pino({ level: 'silent' });
  let backend: TestBackend;
  let server: PlugCoreServer;
  let admin: AdminServer;
  let adminBaseUrl: string;

  beforeAll(async () => {
    backend = await createTestBackend();

    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());

    server = new PlugCoreServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      registry,
      logger,
    });
    await server.getRegistry().updateConfig('logging', { preset: 'service' });
    await server.start();

    admin = new AdminServer({
      port: 0,
      host: '127.0.0.1',
      logger,
      registry: server.getRegistry(),
      config: {
        server: { port: 0, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false },
        proxy: { target: backend.url, timeout: 30000, changeOrigin: true, xfwd: true },
        admin: { port: 0, enabled: true },
        plugins: {
          logging: { enabled: true, priority: 90, config: { preset: 'service' } },
        },
        rules: [],
      },
      ruleEngineUpdater: (rules) => server.updateRules(rules),
      rulesGetter: () => server.getRules(),
      proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
    });
    await admin.start();
    adminBaseUrl = `http://127.0.0.1:${admin.address!.port}`;
  });

  afterAll(async () => {
    await admin.stop();
    await server.stop();
    await backend.close();
  });

  it('returns plugin details for logging', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging');

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      name: 'logging',
      enabled: true,
      config: { preset: 'service' },
    });
  });

  it('updates logging config at runtime', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'dev',
    });

    expect(res.statusCode).toBe(200);
    expect(server.getRegistry().getConfig('logging')).toEqual({ preset: 'dev' });
  });

  it('creates and lists logging rules', async () => {
    const createRes = await httpJsonRequest(adminBaseUrl, '/rules', 'POST', {
      plugin: 'logging',
      match: { path: '/health' },
      config: {
        capture: {
          response: {
            enabled: false,
          },
        },
      },
    });

    expect(createRes.statusCode).toBe(201);

    const listRes = await httpJsonRequest(adminBaseUrl, '/rules');
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body).toEqual([
      expect.objectContaining({
        plugin: 'logging',
        match: { path: '/health' },
      }),
    ]);
  });

  it('updates proxy timeout through the admin config route', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/config', 'PUT', {
      proxy: {
        timeout: 5000,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(server.getConfig()).toBeUndefined();
  });
});
