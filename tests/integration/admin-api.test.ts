import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import pino from 'pino';
import { AdminServer } from '../../src/admin/server.js';
import { AetherosServer } from '../../src/core/server.js';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createGeneratedTlsAssets } from '../fixtures/tls-assets.js';
import { createTestBackend, type TestBackend } from '../fixtures/test-backend.js';

function httpJsonRequest(
  baseUrl: string,
  path: string,
  method = 'GET',
  body?: Record<string, unknown>,
  headers?: Record<string, string>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ statusCode: number; body: Record<string, any> }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = body ? JSON.stringify(body) : undefined;
    const requestHeaders = {
      ...(headers ?? {}),
      ...(payload
        ? {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(payload).toString(),
        }
        : {}),
    };

    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: Object.keys(requestHeaders).length > 0 ? requestHeaders : undefined,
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

function httpsJsonRequest(
  baseUrl: string,
  path: string,
  method = 'GET',
  body?: Record<string, unknown>,
  options: {
    headers?: Record<string, string>;
    ca?: string;
    cert?: string;
    key?: string;
  } = {},
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ statusCode: number; body: Record<string, any> }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = body ? JSON.stringify(body) : undefined;
    const requestHeaders = {
      ...(options.headers ?? {}),
      ...(payload
        ? {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(payload).toString(),
        }
        : {}),
    };

    const req = https.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: Object.keys(requestHeaders).length > 0 ? requestHeaders : undefined,
      ...(options.ca ? { ca: options.ca } : {}),
      ...(options.cert ? { cert: options.cert } : {}),
      ...(options.key ? { key: options.key } : {}),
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

function httpRawRequest(
  baseUrl: string,
  path: string,
): Promise<{ statusCode: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: 'GET',
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks).toString(),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function readMetricValueFromSnapshot(
  body: Record<string, unknown>,
  name: string,
  labels: Record<string, string> = {},
): number {
  const metrics = Array.isArray(body.metrics)
    ? body.metrics as Array<{
      name?: unknown;
      labels?: Record<string, string>;
      value?: unknown;
    }>
    : [];

  return metrics
    .filter((metric) => {
      if (metric.name !== name || typeof metric.value !== 'number') {
        return false;
      }

      const metricLabels = metric.labels ?? {};
      return Object.entries(labels).every(([key, value]) => metricLabels[key] === value);
    })
    .reduce((sum, metric) => sum + (typeof metric.value === 'number' ? metric.value : 0), 0);
}

async function createLogIntake(status = 202) {
  const requests: Array<{ path: string; body: string }> = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      requests.push({
        path: req.url ?? '/',
        body: Buffer.concat(chunks).toString(),
      });
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end('{}');
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to start test intake server');
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

function allowInternalTarget(url: string): { url: string; allowInternalTargets: true } {
  return {
    url,
    allowInternalTargets: true,
  };
}

function expectApiErrorBody(
  body: Record<string, unknown>,
  options: {
    code: string;
    message: string | RegExp;
  },
): void {
  expect(body).toEqual(expect.objectContaining({
    error: expect.objectContaining({
      code: options.code,
      requestId: expect.any(String),
    }),
  }));

  const error = body.error as { message?: unknown } | undefined;
  if (options.message instanceof RegExp) {
    expect(error?.message).toEqual(expect.stringMatching(options.message));
    return;
  }

  expect(error?.message).toBe(options.message);
}

describe('admin API integration', () => {
  const logger = pino({ level: 'silent' });
  let backend: TestBackend;
  let server: AetherosServer;
  let admin: AdminServer;
  let proxyBaseUrl: string;
  let adminBaseUrl: string;

  beforeAll(async () => {
    backend = await createTestBackend();

    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());

    server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      registry,
      logger,
    });
    await server.getRegistry().updateConfig('logging', { preset: 'service' });
    await server.start();
    proxyBaseUrl = `http://127.0.0.1:${server.address!.port}`;

    admin = new AdminServer({
      port: 0,
      host: '127.0.0.1',
      logger,
      registry: server.getRegistry(),
      upstreamReachabilityGetter: () => server.getUpstreamReachability(),
      config: {
        server: { port: 0, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
        proxy: { target: backend.url, timeout: 30000, changeOrigin: true, xfwd: true },
        admin: { port: 0, enabled: true },
        plugins: {
          logging: { enabled: true, priority: 90, config: { preset: 'service' } },
        },
        rules: [],
      },
      ruleEngineUpdater: (rules) => server.updateRules(rules),
      ruleSnapshotGetter: () => server.getRuleSnapshot(),
      rulesGetter: () => server.getRules(),
      ruleStatsGetter: () => server.getRuleEngine()?.getStats() ?? [],
      ruleMatchTester: (ctx) => server.getRuleEngine()?.testMatch(ctx) ?? [],
      proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
      requestMetrics: server.getRequestMetricsCollector(),
      runtimeMetrics: server.getRuntimeMetricsCollector(),
    });
    await admin.start();
    adminBaseUrl = `http://127.0.0.1:${admin.address!.port}`;
  });

  afterAll(async () => {
    await admin.stop();
    await server.stop();
    await backend.close();
  });

  it('binds the admin server to loopback by default and supports explicit network exposure', async () => {
    const loopbackAdmin = new AdminServer({
      port: 0,
      logger,
      registry: server.getRegistry(),
      upstreamReachabilityGetter: () => server.getUpstreamReachability(),
      config: {
        server: { port: 0, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
        proxy: { target: backend.url, timeout: 30000, changeOrigin: true, xfwd: true },
        admin: { port: 0, enabled: true },
        plugins: {
          logging: { enabled: true, priority: 90, config: { preset: 'service' } },
        },
        rules: [],
      },
      ruleEngineUpdater: (rules) => server.updateRules(rules),
      ruleSnapshotGetter: () => server.getRuleSnapshot(),
      rulesGetter: () => server.getRules(),
      ruleStatsGetter: () => server.getRuleEngine()?.getStats() ?? [],
      ruleMatchTester: (ctx) => server.getRuleEngine()?.testMatch(ctx) ?? [],
      proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
    });
    await loopbackAdmin.start();

    const loopbackAddress = loopbackAdmin.address;
    expect(loopbackAddress?.host).toBe('127.0.0.1');

    const networkAdmin = new AdminServer({
      port: 0,
      logger,
      registry: server.getRegistry(),
      upstreamReachabilityGetter: () => server.getUpstreamReachability(),
      config: {
        server: { port: 0, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
        proxy: { target: backend.url, timeout: 30000, changeOrigin: true, xfwd: true },
        admin: { port: 0, host: '0.0.0.0', enabled: true },
        plugins: {
          logging: { enabled: true, priority: 90, config: { preset: 'service' } },
        },
        rules: [],
      },
      ruleEngineUpdater: (rules) => server.updateRules(rules),
      ruleSnapshotGetter: () => server.getRuleSnapshot(),
      rulesGetter: () => server.getRules(),
      ruleStatsGetter: () => server.getRuleEngine()?.getStats() ?? [],
      ruleMatchTester: (ctx) => server.getRuleEngine()?.testMatch(ctx) ?? [],
      proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
    });

    try {
      await networkAdmin.start();

      const networkAddress = networkAdmin.address?.host;
      expect(['0.0.0.0', '::']).toContain(networkAddress);
    } finally {
      await Promise.allSettled([
        loopbackAdmin.stop(),
        networkAdmin.stop(),
      ]);
    }
  });

  it('reports upstream reachability through GET /health across startup, success, and failure', async () => {
    const initial = await httpJsonRequest(adminBaseUrl, '/health');
    expect(initial.statusCode).toBe(200);
    expect(initial.body).toMatchObject({
      status: 'ok',
      upstreamReachable: null,
    });

    const healthyProxy = await httpJsonRequest(proxyBaseUrl, '/health');
    expect(healthyProxy.statusCode).toBe(200);

    const afterSuccess = await httpJsonRequest(adminBaseUrl, '/health');
    expect(afterSuccess.statusCode).toBe(200);
    expect(afterSuccess.body).toMatchObject({
      status: 'ok',
      upstreamReachable: true,
    });

    try {
      server.updateProxyOptions({ target: 'http://127.0.0.1:1' });

      const failedProxy = await httpJsonRequest(proxyBaseUrl, '/health');
      expect(failedProxy.statusCode).toBe(502);

      const afterFailure = await httpJsonRequest(adminBaseUrl, '/health');
      expect(afterFailure.statusCode).toBe(200);
      expect(afterFailure.body).toMatchObject({
        status: 'ok',
        upstreamReachable: false,
      });
    } finally {
      server.updateProxyOptions({ target: backend.url });
      await httpJsonRequest(proxyBaseUrl, '/health');
    }
  });

  it('returns plugin details for logging', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging');

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      name: 'logging',
      enabled: true,
      config: { preset: 'service' },
      runtime: {
        channels: {
          default: {
            enrichment: {
              profiles: [],
              processorTemplates: [],
              staticFields: {},
            },
          },
        },
        deliveryHealth: {
          overallHealth: 'unconfigured',
          pressure: 'idle',
        },
        spilloverOperations: {
          destinations: [],
          channels: {
            default: expect.any(Object),
            audit: expect.any(Object),
          },
        },
      },
    });
  });

  it('preserves spillover destination compatibility fields in the admin runtime payload', async () => {
    try {
      await server.getRegistry().updateConfig('logging', {
        preset: 'service',
        outputs: {
          http: [
            {
              id: 'spillover-http',
              ...allowInternalTarget(`${backend.url}/logs`),
            },
          ],
        },
        delivery: {
          spillover: {
            enabled: true,
            maxItems: 100,
            maxBytes: 1024 * 1024,
            path: './data/logging-spillover',
          },
        },
      });

      const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging');

      expect(res.statusCode).toBe(200);
      expect(res.body.runtime.spilloverOperations.destinations).toEqual(expect.arrayContaining([
        expect.objectContaining({
          id: 'spillover-http',
          destinationId: 'spillover-http',
          channel: 'default',
          transport: 'http',
          spilloverEnabled: true,
          spilloverItems: 0,
          spilloverBytes: 0,
        }),
      ]));
    } finally {
      await server.getRegistry().updateConfig('logging', { preset: 'service' });
    }
  });

  it('surfaces secret reference posture in admin runtime state', async () => {
    delete process.env.MISSING_ADMIN_TOKEN;
    delete process.env.MISSING_ADMIN_DEFAULT_TOKEN;

    await server.getRegistry().updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
            auth: {
              type: 'bearer',
              tokenEnv: 'MISSING_ADMIN_TOKEN',
            },
          },
        ],
      },
      remoteDefaults: {
        http: {
          auth: {
            type: 'bearer',
            tokenEnv: 'MISSING_ADMIN_DEFAULT_TOKEN',
          },
        },
      },
    });

    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
    expect(res.statusCode).toBe(200);
    expect(res.body.runtime).toMatchObject({
      secretReferenceHealth: expect.objectContaining({
        summary: expect.objectContaining({
          status: 'degraded',
          degradedEntries: 3,
        }),
        reusable: expect.objectContaining({
          remoteDefaults: expect.objectContaining({
            http: expect.objectContaining({
              ready: false,
            }),
          }),
        }),
      }),
      channels: expect.objectContaining({
        default: expect.objectContaining({
          remote: expect.objectContaining({
            http: expect.objectContaining({
              destinations: expect.arrayContaining([
                expect.objectContaining({
                  id: 'remote-main',
                  health: 'degraded',
                  secretPosture: expect.objectContaining({
                    ready: false,
                  }),
                }),
              ]),
            }),
          }),
        }),
      }),
    });

    await server.getRegistry().updateConfig('logging', { preset: 'service' });
  });

  it('runs healthy preflight checks through the admin API', async () => {
    const intake = await createLogIntake(202);

    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging/preflight', 'POST', {
      config: {
        preset: 'service',
        outputs: {
          stdout: { enabled: false },
          http: [
            {
              id: 'preflight-http',
              ...allowInternalTarget(`${intake.url}/http`),
            },
          ],
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      categories: {
        validation: expect.objectContaining({ status: 'pass' }),
        connectivity: expect.objectContaining({ status: 'pass' }),
      },
      summary: expect.objectContaining({
        connectivityChecksRun: 1,
      }),
    });
    expect(intake.requests).toHaveLength(1);

    await intake.close();
  });

  it('reports failing preflight checks through the admin API', async () => {
    delete process.env.MISSING_PREFLIGHT_ADMIN_TOKEN;

    const closedIntake = await createLogIntake(202);
    const closedUrl = `${closedIntake.url}/closed`;
    await closedIntake.close();

    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging/preflight', 'POST', {
      config: {
        preset: 'service',
        outputs: {
          stdout: { enabled: false },
          http: [
            {
              id: 'preflight-broken-http',
              ...allowInternalTarget(closedUrl),
            },
          ],
        },
        remoteDefaults: {
          http: {
            auth: {
              type: 'bearer',
              tokenEnv: 'MISSING_PREFLIGHT_ADMIN_TOKEN',
            },
          },
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(false);
    expect(res.body.categories.reusable.status).toBe('fail');
    expect(res.body.categories.connectivity.status).toBe('skip');
  });

  it('updates logging config at runtime', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'dev',
    });

    expect(res.statusCode).toBe(200);
    expect(server.getRegistry().getConfig('logging')).toEqual({ preset: 'dev' });
  });

  it('supports config history apply, redacted diff inspection, and rollback', async () => {
    const applyRes = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config/history/apply', 'POST', {
      config: {
        preset: 'service',
        level: 'debug',
        outputs: {
          stdout: { enabled: false },
          http: [
            {
              id: 'history-http',
              url: 'https://logs.example.com/history',
              auth: {
                type: 'header',
                header: 'x-api-key',
                value: 'super-secret-token',
              },
            },
          ],
        },
      },
      actor: 'operator-ui',
      changeSummary: 'Enable debug history test',
    });

    expect(applyRes.statusCode).toBe(200);
    expect(applyRes.body).toMatchObject({
      ok: true,
      revision: expect.objectContaining({
        source: 'operator-ui',
        actor: 'operator-ui',
        changeSummary: 'Enable debug history test',
      }),
    });

    const historyRes = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config/history');
    expect(historyRes.statusCode).toBe(200);
    expect(historyRes.body.totalRevisions).toBeGreaterThanOrEqual(2);
    expect(historyRes.body.revisions[0]).toMatchObject({
      source: 'operator-ui',
      changeSummary: 'Enable debug history test',
      isCurrent: true,
    });
    const currentRevisionId = historyRes.body.currentRevisionId as string;
    const previousRevisionId = historyRes.body.revisions[1].id as string;

    const previousRevisionRes = await httpJsonRequest(
      adminBaseUrl,
      `/plugins/logging/config/history/${encodeURIComponent(previousRevisionId)}`,
    );
    expect(previousRevisionRes.statusCode).toBe(200);

    const revisionRes = await httpJsonRequest(
      adminBaseUrl,
      `/plugins/logging/config/history/${encodeURIComponent(currentRevisionId)}`,
    );
    expect(revisionRes.statusCode).toBe(200);
    expect(JSON.stringify(revisionRes.body)).toContain('[REDACTED]');
    expect(JSON.stringify(revisionRes.body)).not.toContain('super-secret-token');

    const diffRes = await httpJsonRequest(
      adminBaseUrl,
      `/plugins/logging/config/history/diff?from=${encodeURIComponent(previousRevisionId)}&to=${encodeURIComponent(currentRevisionId)}`,
    );
    expect(diffRes.statusCode).toBe(200);
    expect(diffRes.body.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'level', kind: 'added', after: 'debug' }),
    ]));
    expect(JSON.stringify(diffRes.body)).toContain('[REDACTED]');
    expect(JSON.stringify(diffRes.body)).not.toContain('super-secret-token');

    const rollbackRes = await httpJsonRequest(
      adminBaseUrl,
      `/plugins/logging/config/history/${encodeURIComponent(previousRevisionId)}/rollback`,
      'POST',
      {
        actor: 'operator-ui',
        changeSummary: 'Rollback debug history test',
      },
    );
    expect(rollbackRes.statusCode).toBe(200);
    expect(rollbackRes.body).toMatchObject({
      ok: true,
      rolledBackToRevisionId: previousRevisionId,
      revision: expect.objectContaining({
        source: 'rollback',
        rollbackTargetId: previousRevisionId,
        changeSummary: 'Rollback debug history test',
      }),
    });

    const pluginState = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
    expect(pluginState.statusCode).toBe(200);
    expect(pluginState.body.config).toEqual(previousRevisionRes.body.revision.config);
    expect(pluginState.body.configHistory.totalRevisions).toBeGreaterThanOrEqual(3);
  });

  it('enforces API key auth on mutating routes and records the authenticated actor', async () => {
    const secureRegistry = new PluginRegistry();
    secureRegistry.register(createLoggingPlugin());
    await secureRegistry.updateConfig('logging', { preset: 'service' });

    const secureAdmin = new AdminServer({
      port: 0,
      host: '127.0.0.1',
      logger,
      registry: secureRegistry,
      config: {
        server: { port: 0, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
        proxy: { target: backend.url, timeout: 30000, changeOrigin: true, xfwd: true },
        admin: {
          port: 0,
          enabled: true,
          auth: {
            apiKeys: [
              {
                name: 'ops-primary',
                value: 'top-secret-admin-key',
              },
            ],
          },
        },
        plugins: {
          logging: { enabled: true, priority: 90, config: { preset: 'service' } },
        },
        rules: [],
      },
      rulesGetter: () => [],
    });

    try {
      await secureAdmin.start();
      const secureBaseUrl = `http://127.0.0.1:${secureAdmin.address!.port}`;

      const unauthenticated = await httpJsonRequest(secureBaseUrl, '/plugins/logging/config', 'PUT', {
        preset: 'dev',
      });
      expect(unauthenticated.statusCode).toBe(401);

      const authenticated = await httpJsonRequest(
        secureBaseUrl,
        '/plugins/logging/config/history/apply',
        'POST',
        {
          config: { preset: 'dev', level: 'debug' },
          actor: 'operator-ui',
          changeSummary: 'Rotate secure config',
        },
        {
          authorization: 'Bearer top-secret-admin-key',
        },
      );

      expect(authenticated.statusCode).toBe(200);
      expect(authenticated.body.revision).toMatchObject({
        source: 'operator-ui',
        actor: 'ops-primary',
        changeSummary: 'Rotate secure config',
      });
    } finally {
      await secureAdmin.stop().catch(() => undefined);
    }
  });

  it('treats trusted client certificates as viewers by default and only grants admin to admin OU certs', async () => {
    const tlsAssets = createGeneratedTlsAssets();
    const secureRegistry = new PluginRegistry();
    secureRegistry.register(createLoggingPlugin());
    await secureRegistry.updateConfig('logging', { preset: 'service' });

    const secureAdmin = new AdminServer({
      port: 0,
      host: '127.0.0.1',
      logger,
      registry: secureRegistry,
      config: {
        server: { port: 0, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
        proxy: { target: backend.url, timeout: 30000, changeOrigin: true, xfwd: true },
        admin: {
          port: 0,
          enabled: true,
          auth: {
            requireAuthForReads: true,
            mtls: {
              certFile: tlsAssets.serverCertPath,
              keyFile: tlsAssets.serverKeyPath,
              caFile: tlsAssets.caCertPath,
            },
          },
        },
        plugins: {
          logging: { enabled: true, priority: 90, config: { preset: 'service' } },
        },
        rules: [],
      },
      rulesGetter: () => [],
    });

    const ca = fs.readFileSync(tlsAssets.caCertPath, 'utf8');
    const viewerCert = fs.readFileSync(tlsAssets.clientCertPath, 'utf8');
    const viewerKey = fs.readFileSync(tlsAssets.clientKeyPath, 'utf8');
    const adminCert = fs.readFileSync(tlsAssets.adminClientCertPath, 'utf8');
    const adminKey = fs.readFileSync(tlsAssets.adminClientKeyPath, 'utf8');

    try {
      await secureAdmin.start();
      const secureBaseUrl = `https://localhost:${secureAdmin.address!.port}`;

      const unauthorized = await httpsJsonRequest(
        secureBaseUrl,
        '/plugins/logging/config/history/apply',
        'POST',
        {
          config: { preset: 'dev' },
          changeSummary: 'Missing client cert',
        },
        { ca },
      );
      expect(unauthorized.statusCode).toBe(401);

      const viewerRead = await httpsJsonRequest(
        secureBaseUrl,
        '/plugins/logging',
        'GET',
        undefined,
        {
          ca,
          cert: viewerCert,
          key: viewerKey,
        },
      );
      expect(viewerRead.statusCode).toBe(200);

      const viewerMutation = await httpsJsonRequest(
        secureBaseUrl,
        '/plugins/logging/config/history/apply',
        'POST',
        {
          config: { preset: 'dev' },
          changeSummary: 'Viewer certificate update',
        },
        {
          ca,
          cert: viewerCert,
          key: viewerKey,
        },
      );
      expect(viewerMutation.statusCode).toBe(403);

      const adminAuthorized = await httpsJsonRequest(
        secureBaseUrl,
        '/plugins/logging/config/history/apply',
        'POST',
        {
          config: { preset: 'dev', level: 'debug' },
          changeSummary: 'Admin client certificate update',
        },
        {
          ca,
          cert: adminCert,
          key: adminKey,
        },
      );

      expect(adminAuthorized.statusCode).toBe(200);
      expect(adminAuthorized.body.revision).toMatchObject({
        actor: 'aetheros-admin-client',
        changeSummary: 'Admin client certificate update',
      });
    } finally {
      await secureAdmin.stop().catch(() => undefined);
      tlsAssets.cleanup();
    }
  });

  it('enforces the global admin rate limit over real HTTP', async () => {
    const secureRegistry = new PluginRegistry();
    secureRegistry.register(createLoggingPlugin());
    await secureRegistry.updateConfig('logging', { preset: 'service' });

    const secureAdmin = new AdminServer({
      port: 0,
      host: '127.0.0.1',
      logger,
      registry: secureRegistry,
      config: {
        server: { port: 0, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
        proxy: { target: backend.url, timeout: 30000, changeOrigin: true, xfwd: true },
        admin: {
          port: 0,
          enabled: true,
          rateLimit: {
            global: {
              maxRequests: 2,
              windowMs: 60000,
            },
            authFailures: {
              enabled: false,
            },
          },
        },
        plugins: {
          logging: { enabled: true, priority: 90, config: { preset: 'service' } },
        },
        rules: [],
      },
      rulesGetter: () => [],
    });

    try {
      await secureAdmin.start();
      const secureBaseUrl = `http://127.0.0.1:${secureAdmin.address!.port}`;

      const first = await httpJsonRequest(secureBaseUrl, '/health');
      expect(first.statusCode).toBe(200);

      const second = await httpJsonRequest(secureBaseUrl, '/plugins');
      expect(second.statusCode).toBe(200);

      const throttled = await httpJsonRequest(secureBaseUrl, '/metrics/alerts');
      expect(throttled.statusCode).toBe(429);
      expectApiErrorBody(throttled.body, {
        code: 'rate_limited',
        message: 'Admin API rate limit exceeded. Try again later.',
      });
    } finally {
      await secureAdmin.stop().catch(() => undefined);
    }
  });

  it('redacts logging transport secrets in admin config views', async () => {
    await server.getRegistry().updateConfig('logging', {
      remoteDefaults: {
        otlp: {
          auth: {
            type: 'bearer',
            token: 'remote-default-token',
          },
          tls: {
            ca: 'remote-default-ca',
            cert: 'remote-default-cert',
            key: 'remote-default-key',
            passphrase: 'remote-default-passphrase',
          },
        },
        sinks: {
          'buffered-http': {
            config: {
              auth: {
                type: 'header',
                header: 'x-api-key',
                value: 'sink-default-token',
              },
              tls: {
                ca: 'sink-default-ca',
              },
            },
          },
        },
      },
      templates: {
        enrichmentProfiles: {
          serviceShared: {
            staticFields: {
              team: 'platform',
            },
            processors: [
              {
                template: 'tenant-context',
              },
            ],
          },
        },
        processors: {
          'tenant-context': [
            {
              type: 'query-enricher',
              config: {
                mappings: [
                  { from: 'tenant', to: 'tenant.id', transforms: ['lowercase'] },
                ],
              },
            },
          ],
        },
        outputs: {
          http: {
            datadogShared: {
              datadog: {
                apiKey: 'dd-template-secret',
              },
              tls: {
                cert: 'template-cert',
                key: 'template-key',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              config: {
                headers: {
                  authorization: 'Splunk template-secret',
                },
                tls: {
                  passphrase: 'template-passphrase',
                },
              },
            },
          },
        },
      },
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'generic-auth',
            url: 'https://logs.example.com/intake',
            auth: {
              type: 'header',
              header: 'x-api-key',
              value: 'inline-api-key',
            },
            headers: {
              authorization: 'Bearer raw-secret',
            },
            tls: {
              ca: 'inline-ca',
              cert: 'inline-cert',
              key: 'inline-key',
              passphrase: 'inline-passphrase',
            },
          },
          {
            id: 'datadog-secret',
            profile: 'datadog',
            datadog: {
              apiKey: 'dd-inline-secret',
            },
          },
        ],
      },
    });

    const pluginRes = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
    expect(pluginRes.statusCode).toBe(200);
    expect(pluginRes.body.config).toMatchObject({
      remoteDefaults: {
        otlp: {
          auth: {
            token: '[REDACTED]',
          },
          tls: {
            ca: '[REDACTED]',
            cert: '[REDACTED]',
            key: '[REDACTED]',
            passphrase: '[REDACTED]',
          },
        },
        sinks: {
          'buffered-http': {
            config: {
              auth: {
                value: '[REDACTED]',
              },
              tls: {
                ca: '[REDACTED]',
              },
            },
          },
        },
      },
      templates: {
        enrichmentProfiles: {
          serviceShared: {
            staticFields: {
              team: 'platform',
            },
            processors: [
              {
                template: 'tenant-context',
              },
            ],
          },
        },
        processors: {
          'tenant-context': [
            {
              type: 'query-enricher',
              config: {
                mappings: [
                  { from: 'tenant', to: 'tenant.id', transforms: ['lowercase'] },
                ],
              },
            },
          ],
        },
        outputs: {
          http: {
            datadogShared: {
              datadog: {
                apiKey: '[REDACTED]',
              },
              tls: {
                cert: '[REDACTED]',
                key: '[REDACTED]',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              config: {
                headers: {
                  authorization: '[REDACTED]',
                },
                tls: {
                  passphrase: '[REDACTED]',
                },
              },
            },
          },
        },
      },
      outputs: {
        http: [
          {
            id: 'generic-auth',
            auth: {
              value: '[REDACTED]',
            },
            headers: {
              authorization: '[REDACTED]',
            },
            tls: {
              ca: '[REDACTED]',
              cert: '[REDACTED]',
              key: '[REDACTED]',
              passphrase: '[REDACTED]',
            },
          },
          {
            id: 'datadog-secret',
            datadog: {
              apiKey: '[REDACTED]',
            },
          },
        ],
      },
    });

    const configRes = await httpJsonRequest(adminBaseUrl, '/config');
    expect(configRes.statusCode).toBe(200);
    expect(configRes.body.plugins.logging.config).toMatchObject({
      remoteDefaults: {
        otlp: {
          auth: {
            token: '[REDACTED]',
          },
          tls: {
            ca: '[REDACTED]',
            cert: '[REDACTED]',
            key: '[REDACTED]',
            passphrase: '[REDACTED]',
          },
        },
        sinks: {
          'buffered-http': {
            config: {
              auth: {
                value: '[REDACTED]',
              },
              tls: {
                ca: '[REDACTED]',
              },
            },
          },
        },
      },
      templates: {
        enrichmentProfiles: {
          serviceShared: {
            staticFields: {
              team: 'platform',
            },
            processors: [
              {
                template: 'tenant-context',
              },
            ],
          },
        },
        processors: {
          'tenant-context': [
            {
              type: 'query-enricher',
              config: {
                mappings: [
                  { from: 'tenant', to: 'tenant.id', transforms: ['lowercase'] },
                ],
              },
            },
          ],
        },
        outputs: {
          http: {
            datadogShared: {
              datadog: {
                apiKey: '[REDACTED]',
              },
              tls: {
                cert: '[REDACTED]',
                key: '[REDACTED]',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              config: {
                headers: {
                  authorization: '[REDACTED]',
                },
                tls: {
                  passphrase: '[REDACTED]',
                },
              },
            },
          },
        },
      },
      outputs: {
        http: [
          {
            id: 'generic-auth',
            auth: {
              value: '[REDACTED]',
            },
            headers: {
              authorization: '[REDACTED]',
            },
            tls: {
              ca: '[REDACTED]',
              cert: '[REDACTED]',
              key: '[REDACTED]',
              passphrase: '[REDACTED]',
            },
          },
          {
            id: 'datadog-secret',
            datadog: {
              apiKey: '[REDACTED]',
            },
          },
        ],
      },
    });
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
        deliverySummary: expect.objectContaining({
          hasOverrides: false,
        }),
      }),
    ]);
  });

  it('rejects runtime-managed request-scoped logging overrides when creating rules', async () => {
    const createRes = await httpJsonRequest(adminBaseUrl, '/rules', 'POST', {
      plugin: 'logging',
      match: { path: '/api/**' },
      config: {
        outputs: {
          http: [
            {
              id: 'per-request-http',
              url: 'https://logs.example.com/route-only',
            },
          ],
        },
      },
    });

    expect(createRes.statusCode).toBe(400);
    expectApiErrorBody(createRes.body, {
      code: 'bad_request',
      message: /\/config\/outputs/,
    });
    expect((createRes.body.error as { message: string }).message).toContain('rule.delivery.outputs');
  });

  it('rejects request-scoped presets that would require a different logging runtime topology', async () => {
    const configRes = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'service',
    });
    expect(configRes.statusCode).toBe(200);

    const createRes = await httpJsonRequest(adminBaseUrl, '/rules', 'POST', {
      plugin: 'logging',
      match: { path: '/api/**' },
      config: {
        preset: 'dev',
      },
    });

    expect(createRes.statusCode).toBe(400);
    expectApiErrorBody(createRes.body, {
      code: 'bad_request',
      message: /\/config/,
    });
    expect((createRes.body.error as { message: string }).message).toContain('default local logger mode would change from shared-request-logger to dedicated');
  });

  it('creates rules with guided delivery intent and returns resolved delivery summaries', async () => {
    const configRes = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'default-http',
            url: 'https://logs.example.com/default',
          },
        ],
      },
      templates: {
        outputs: {
          http: {
            'route-template': {
              url: 'https://logs.example.com/template',
            },
          },
        },
      },
    });
    expect(configRes.statusCode).toBe(200);

    const createRes = await httpJsonRequest(adminBaseUrl, '/rules', 'POST', {
      id: 'guided-route-rule',
      plugin: 'logging',
      match: { path: '/api/**' },
      delivery: {
        outputs: [
          { transport: 'http', destinationId: 'default-http' },
          { transport: 'http', template: 'route-template' },
        ],
      },
    });

    expect(createRes.statusCode).toBe(201);

    const listRes = await httpJsonRequest(adminBaseUrl, '/rules');
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'guided-route-rule',
        deliverySummary: expect.objectContaining({
          hasOverrides: true,
          outputs: expect.arrayContaining([
            expect.objectContaining({
              source: 'destination',
              destinationId: 'default-http',
            }),
            expect.objectContaining({
              source: 'template',
              template: 'route-template',
            }),
          ]),
        }),
      }),
    ]));

    const deleteRes = await httpJsonRequest(adminBaseUrl, '/rules/guided-route-rule', 'DELETE');
    expect(deleteRes.statusCode).toBe(200);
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

  it('returns structured diagnostics through the admin validate route', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/config/validate', 'POST', {
      scope: 'logging',
      config: {
        preset: 'service',
        outputs: {
          http: [
            {
              profile: 'splunk_hec',
              url: 'logs.example.com/intake',
            },
          ],
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      scope: 'logging',
      valid: false,
      groups: expect.arrayContaining([
        expect.objectContaining({
          title: 'HTTP output #1',
          diagnostics: expect.arrayContaining([
            expect.objectContaining({
              suggestion: 'Did you mean "splunk-hec"?',
            }),
          ]),
        }),
      ]),
    });
  });

  it('serves the React operator UI at /ui with correct content type', async () => {
    const res = await httpRawRequest(adminBaseUrl, '/ui');

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<!doctype html>');
    expect(res.body).toContain('id="root"');
    expect(res.body).toContain('Aetheros Operator UI');
    expect(res.body).toContain('/ui/assets/');
  });

  it('serves /ui-legacy as a compatibility alias for the React operator UI', async () => {
    const uiRes = await httpRawRequest(adminBaseUrl, '/ui');
    const legacyRes = await httpRawRequest(adminBaseUrl, '/ui-legacy');

    expect(legacyRes.statusCode).toBe(200);
    expect(legacyRes.headers['content-type']).toContain('text/html');
    expect(legacyRes.body).toBe(uiRes.body);
  });

  it('serves /ui-legacy deep links through the same React operator UI shell', async () => {
    const uiRes = await httpRawRequest(adminBaseUrl, '/ui');
    const legacyRes = await httpRawRequest(adminBaseUrl, '/ui-legacy/processing');

    expect(legacyRes.statusCode).toBe(200);
    expect(legacyRes.headers['content-type']).toContain('text/html');
    expect(legacyRes.body).toBe(uiRes.body);
  });

  it('returns the capability catalog at /capabilities through integration', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/capabilities');

    expect(res.statusCode).toBe(200);
    expect(res.body.product).toMatchObject({ name: 'Aetheros' });
    expect(res.body.categories).toBeInstanceOf(Array);
    expect(res.body.categories.length).toBeGreaterThanOrEqual(8);

    const ids = res.body.categories.map((c: { id: string }) => c.id);
    expect(ids).toContain('partners');
    expect(ids).toContain('durability');
    expect(ids).toContain('operations');
  });

  it('lists built-in recipes and applies them through integration', async () => {
    const listRes = await httpJsonRequest(adminBaseUrl, '/recipes');

    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.recipes).toHaveLength(7);
    expect(listRes.body.recipes.map((recipe: { id: string }) => recipe.id)).toContain('datadog');

    const applyRes = await httpJsonRequest(adminBaseUrl, '/recipes/apply', 'POST', {
      recipeId: 'datadog',
      actor: 'operator-ui',
    });

    expect(applyRes.statusCode).toBe(200);
    expect(applyRes.body).toMatchObject({
      ok: true,
      recipe: {
        id: 'datadog',
        name: 'Send to Datadog',
      },
      revision: expect.objectContaining({
        changeSummary: 'Applied recipe "Send to Datadog"',
      }),
    });
    expect(server.getRegistry().getConfig('logging')).toMatchObject({
      schemaProfile: 'ecs',
      outputs: {
        http: [
          expect.objectContaining({
            id: 'datadog-main',
            profile: 'datadog',
          }),
        ],
      },
    });
  });

  it('serves consistent UI content on repeated requests', async () => {
    const first = await httpRawRequest(adminBaseUrl, '/ui');
    const second = await httpRawRequest(adminBaseUrl, '/ui');

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(first.body).toBe(second.body);
  });

  it('serves built Vite assets for the React operator UI over HTTP', async () => {
    const htmlRes = await httpRawRequest(adminBaseUrl, '/ui');
    const assetPath = htmlRes.body.match(/"(\/ui\/assets\/[^"]+\.js)"/)?.[1];

    expect(assetPath).toBeTruthy();

    const assetRes = await httpRawRequest(adminBaseUrl, assetPath!);

    expect(assetRes.statusCode).toBe(200);
    expect(assetRes.headers['content-type']).toMatch(/javascript|ecmascript/);
    expect(assetRes.body.length).toBeGreaterThan(0);
  });

  it('falls back to index.html for React operator UI client routes over HTTP', async () => {
    const res = await httpRawRequest(adminBaseUrl, '/ui/dashboard');

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('id="root"');
    expect(res.body).toContain('Aetheros Operator UI');
  });

  it('accepts config update through PUT /plugins/logging/config', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'dev',
      level: 'debug',
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true });

    const pluginState = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
    expect(pluginState.statusCode).toBe(200);
    expect(pluginState.body.config).toMatchObject({
      preset: 'dev',
      level: 'debug',
    });
  });

  it('lists built-in recipes and applies a customized recipe through /recipes/apply', async () => {
    const listRes = await httpJsonRequest(adminBaseUrl, '/recipes');

    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.recipes).toHaveLength(7);
    const datadogRecipe = listRes.body.recipes.find((recipe: { id: string }) => recipe.id === 'datadog');
    expect(datadogRecipe).toBeDefined();

    const customizedConfig = JSON.parse(JSON.stringify(datadogRecipe.config));
    customizedConfig.service = {
      name: 'billing-api',
      version: '2.4.0',
      environment: 'production',
    };

    const applyRes = await httpJsonRequest(adminBaseUrl, '/recipes/apply', 'POST', {
      recipeId: 'datadog',
      actor: 'operator-ui',
      changeSummary: 'Apply Datadog recipe for billing-api',
      config: customizedConfig,
    });

    expect(applyRes.statusCode).toBe(200);
    expect(applyRes.body).toMatchObject({
      ok: true,
      recipe: {
        id: 'datadog',
        name: 'Send to Datadog',
      },
      revision: expect.objectContaining({
        changeSummary: 'Apply Datadog recipe for billing-api',
      }),
      config: expect.objectContaining({
        schemaProfile: 'ecs',
        service: expect.objectContaining({
          name: 'billing-api',
        }),
        outputs: expect.objectContaining({
          http: expect.arrayContaining([
            expect.objectContaining({
              profile: 'datadog',
            }),
          ]),
        }),
      }),
    });

    const pluginState = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
    expect(pluginState.statusCode).toBe(200);
    expect(pluginState.body.config).toMatchObject({
      schemaProfile: 'ecs',
      service: expect.objectContaining({
        name: 'billing-api',
      }),
      outputs: expect.objectContaining({
        http: expect.arrayContaining([
          expect.objectContaining({
            profile: 'datadog',
          }),
        ]),
      }),
    });
  });

  it('accepts OTLP config update through PUT /plugins/logging/config', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        otlp: [
          {
            id: 'wizard-otlp',
            ...allowInternalTarget('http://127.0.0.1:4318/v1/logs'),
            protocol: 'http/json',
            compression: 'gzip',
            resourceAttributes: {
              'service.name': 'aetheros',
              'deployment.environment': 'test',
              replicas: 2,
              secure: true,
            },
            scopeName: 'aetheros.logging',
            scopeVersion: '1.2.3',
            routing: {
              channels: ['audit'],
              events: ['http.error'],
              levels: ['error'],
              outcomes: ['failure'],
            },
          },
        ],
      },
      redaction: {
        masking: {
          enabled: true,
          builtinPatterns: ['email'],
          maskFields: ['body.password'],
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true });

    const pluginState = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
    expect(pluginState.statusCode).toBe(200);
    expect(pluginState.body.config.outputs.otlp).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'wizard-otlp',
          url: 'http://127.0.0.1:4318/v1/logs',
          allowInternalTargets: true,
          protocol: 'http/json',
          compression: 'gzip',
          scopeName: 'aetheros.logging',
          scopeVersion: '1.2.3',
          resourceAttributes: expect.objectContaining({
            'service.name': 'aetheros',
            replicas: 2,
            secure: true,
          }),
          routing: expect.objectContaining({
            channels: ['audit'],
            events: ['http.error'],
            levels: ['error'],
            outcomes: ['failure'],
          }),
        }),
      ]),
    );
    expect(pluginState.body.config.redaction.masking).toEqual(
      expect.objectContaining({
        enabled: true,
        builtinPatterns: ['email'],
        maskFields: ['body.password'],
      }),
    );
  });

  it('accepts partner onboarding config shapes through PUT /plugins/logging/config', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'datadog-prod',
            profile: 'datadog',
            url: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
            auth: {
              type: 'header',
              header: 'dd-api-key',
              valueEnv: 'DD_API_KEY',
            },
            datadog: {
              source: 'aetheros',
              service: 'orders-api',
              tags: ['env:prod', 'team:payments'],
            },
          },
          {
            id: 'splunk-hec',
            profile: 'splunk-hec',
            url: 'https://splunk.example.com/services/collector/event',
            auth: {
              type: 'header',
              header: 'authorization',
              scheme: 'Splunk',
              valueEnv: 'SPLUNK_HEC_TOKEN',
            },
            profileConfig: {
              source: 'aetheros',
              sourcetype: '_json',
              index: 'main',
            },
          },
          {
            id: 'elastic-bulk',
            profile: 'elastic',
            url: 'https://elasticsearch.example.com/_bulk',
            auth: {
              type: 'basic',
              usernameEnv: 'ELASTIC_USERNAME',
              passwordEnv: 'ELASTIC_PASSWORD',
            },
            profileConfig: {
              pipeline: 'logs-default-pipeline',
              dataStream: {
                type: 'logs',
                dataset: 'aetheros.http',
                namespace: 'prod',
              },
            },
          },
          {
            id: 'loki-main',
            profile: 'loki',
            url: 'https://loki.example.com/loki/api/v1/push',
            profileConfig: {
              tenantId: 'team-a',
              lineFormat: 'json',
              labels: {
                env: 'prod',
                team: 'payments',
              },
              labelFields: {
                'request.route': 'route',
              },
            },
          },
        ],
        otlp: [
          {
            id: 'collector',
            url: 'https://otel-collector.example.com/v1/logs',
            protocol: 'http/json',
            auth: {
              type: 'bearer',
              tokenEnv: 'OTLP_TOKEN',
            },
            resourceAttributes: {
              'service.name': 'orders-api',
              'deployment.environment': 'prod',
            },
            scopeName: 'aetheros.logging',
          },
        ],
        sinks: [
          {
            id: 'buffered-http-primary',
            type: 'buffered-http',
            profile: 'generic',
            config: {
              url: 'https://logs.example.com/intake',
              format: 'json-array',
              auth: {
                type: 'bearer',
                tokenEnv: 'BUFFERED_HTTP_TOKEN',
              },
            },
          },
        ],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true });

    const pluginState = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
    expect(pluginState.statusCode).toBe(200);
    expect(pluginState.body.config.outputs.http).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'datadog-prod',
          profile: 'datadog',
          datadog: expect.objectContaining({
            source: 'aetheros',
            service: 'orders-api',
          }),
        }),
        expect.objectContaining({
          id: 'splunk-hec',
          profile: 'splunk-hec',
          profileConfig: expect.objectContaining({
            sourcetype: '_json',
          }),
        }),
        expect.objectContaining({
          id: 'elastic-bulk',
          profile: 'elastic',
          profileConfig: expect.objectContaining({
            dataStream: expect.objectContaining({
              dataset: 'aetheros.http',
            }),
          }),
        }),
        expect.objectContaining({
          id: 'loki-main',
          profile: 'loki',
          profileConfig: expect.objectContaining({
            tenantId: 'team-a',
          }),
        }),
      ]),
    );
    expect(pluginState.body.config.outputs.otlp).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'collector',
          protocol: 'http/json',
          scopeName: 'aetheros.logging',
        }),
      ]),
    );
    expect(pluginState.body.config.outputs.sinks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'buffered-http-primary',
          type: 'buffered-http',
          profile: 'generic',
        }),
      ]),
    );
  });

  it('accepts reusable defaults and template config update through PUT /plugins/logging/config', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'service',
      remoteDefaults: {
        http: {
          timeoutMs: 4500,
          auth: {
            type: 'bearer',
            token: 'inline-remote-token',
          },
        },
        otlp: {
          timeoutMs: 5000,
          tls: {
            verify: false,
          },
        },
      },
      templates: {
        delivery: {
          buffered: {
            queue: {
              maxItems: 9000,
              overflow: 'drop-oldest',
            },
            batch: {
              maxItems: 250,
              flushIntervalMs: 1500,
            },
          },
        },
        outputs: {
          http: {
            collectorShared: {
              profile: 'generic',
              headers: {
                'x-org-id': 'platform',
              },
            },
          },
          otlp: {
            auditCollector: {
              compression: 'gzip',
              resourceAttributes: {
                'service.name': 'aetheros',
              },
            },
          },
        },
      },
      outputs: {
        http: [
          {
            id: 'template-http',
            template: 'collectorShared',
            url: 'https://logs.example.com/v1/input',
          },
        ],
        otlp: [
          {
            id: 'template-otlp',
            template: 'auditCollector',
            url: 'https://otel.example.com/v1/logs',
          },
        ],
      },
      delivery: {
        template: 'buffered',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true });

    const pluginState = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
    expect(pluginState.statusCode).toBe(200);
    expect(pluginState.body.config.remoteDefaults.http).toMatchObject({
      timeoutMs: 4500,
      auth: {
        type: 'bearer',
        token: '[REDACTED]',
      },
    });
    expect(pluginState.body.config.templates.delivery.buffered).toMatchObject({
      queue: {
        maxItems: 9000,
        overflow: 'drop-oldest',
      },
      batch: {
        maxItems: 250,
        flushIntervalMs: 1500,
      },
    });
    expect(pluginState.body.config.templates.outputs.http.collectorShared).toMatchObject({
      profile: 'generic',
      headers: {
        'x-org-id': 'platform',
      },
    });
    expect(pluginState.body.config.outputs.http).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'template-http',
          template: 'collectorShared',
          url: 'https://logs.example.com/v1/input',
        }),
      ]),
    );
    expect(pluginState.body.config.delivery).toMatchObject({
      template: 'buffered',
    });
  });

  it('creates a rule through POST /rules and verifies in listing', async () => {
    const configRes = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'service',
    });
    expect(configRes.statusCode).toBe(200);

    const createRes = await httpJsonRequest(adminBaseUrl, '/rules', 'POST', {
      id: 'test-setup-rule',
      plugin: 'logging',
      match: { path: '/api/*' },
      config: { level: 'debug' },
    });

    expect(createRes.statusCode).toBe(201);
    expect(createRes.body).toMatchObject({
      id: 'test-setup-rule',
      plugin: 'logging',
    });

    const listRes = await httpJsonRequest(adminBaseUrl, '/rules');
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'test-setup-rule' }),
      ]),
    );
  });

  it('returns resolved output preview data from POST /rules/test', async () => {
    const configRes = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config', 'PUT', {
      preset: 'service',
      inspector: {
        enabled: true,
        bufferSize: 50,
      },
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'default-http',
            url: 'https://logs.example.com/default',
          },
        ],
      },
      templates: {
        outputs: {
          http: {
            'route-template': {
              url: 'https://logs.example.com/template',
            },
          },
        },
      },
    });
    expect(configRes.statusCode).toBe(200);

    const proxyRes = await httpRawRequest(proxyBaseUrl, '/echo/orders');
    expect(proxyRes.statusCode).toBe(200);

    const previewRes = await httpJsonRequest(adminBaseUrl, '/rules/test', 'POST', {
      match: { path: '/echo/**' },
      delivery: {
        outputs: [
          { transport: 'http', destinationId: 'default-http' },
          { transport: 'http', template: 'route-template' },
        ],
      },
    });

    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.body.totalTested).toBeGreaterThan(0);
    expect(previewRes.body.matchedEvents.length).toBeGreaterThan(0);
    expect(previewRes.body.outputMatches).toEqual(expect.arrayContaining([
      expect.objectContaining({
        destinationId: 'default-http',
      }),
      expect.objectContaining({
        template: 'route-template',
      }),
    ]));
    expect(previewRes.body.matchedEvents[0].matchedOutputs.length).toBeGreaterThan(0);
  });

  it('rejects rule creation without a plugin field', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/rules', 'POST', {
      id: 'bad-rule',
      match: { path: '/test' },
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorBody(res.body, {
      code: 'bad_request',
      message: /plugin/i,
    });
  });

  /* ── Metrics endpoints ── */

  it('returns Prometheus text format at GET /metrics', async () => {
    const res = await httpRawRequest(adminBaseUrl, '/metrics');

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.body).toContain('aetheros_uptime_seconds');
  });

  it('returns structured JSON metrics at GET /metrics/json', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/metrics/json');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('timestamp');
    expect(res.body).toHaveProperty('uptime');
    expect(res.body).toHaveProperty('overallHealth');
    expect(res.body).toHaveProperty('metrics');
    expect(Array.isArray(res.body.metrics)).toBe(true);
    expect(res.body).toHaveProperty('recentTransitions');
  });

  it('returns health transitions at GET /metrics/transitions', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/metrics/transitions');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('transitions');
    expect(Array.isArray(res.body.transitions)).toBe(true);
  });

  it('returns alert recommendations at GET /metrics/alerts', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/metrics/alerts');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('recommendations');
    expect(res.body.recommendations.length).toBeGreaterThan(0);
    for (const rec of res.body.recommendations) {
      expect(rec).toHaveProperty('name');
      expect(rec).toHaveProperty('severity');
      expect(rec).toHaveProperty('metric');
      expect(rec).toHaveProperty('promqlExample');
    }
    expect(res.body).toHaveProperty('policy.channels.default.queueDepthPct.warning');
    expect(res.body).toHaveProperty('summary.status');
    expect(Array.isArray(res.body.alerts)).toBe(true);
  });

  it('Prometheus metrics include uptime and delivery channel data', async () => {
    const res = await httpRawRequest(adminBaseUrl, '/metrics');

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('# HELP aetheros_uptime_seconds');
    expect(res.body).toContain('# TYPE aetheros_uptime_seconds gauge');
    expect(res.body).toContain('aetheros_delivery_channel_enabled{channel="default"}');
  });

  it('JSON metrics are consistent with runtime delivery health', async () => {
    const metricsRes = await httpJsonRequest(adminBaseUrl, '/metrics/json');
    const pluginRes = await httpJsonRequest(adminBaseUrl, '/plugins/logging');

    expect(metricsRes.statusCode).toBe(200);
    expect(pluginRes.statusCode).toBe(200);

    const runtimeHealth = pluginRes.body.runtime?.deliveryHealth?.overallHealth ?? 'unconfigured';
    expect(metricsRes.body.overallHealth).toBe(runtimeHealth);
  });

  it('populates request metrics after proxied traffic', async () => {
    const successResponse = await httpJsonRequest(proxyBaseUrl, '/health');
    expect(successResponse.statusCode).toBe(200);

    const failureResponse = await httpJsonRequest(proxyBaseUrl, '/echo?status=500', 'POST', {
      hello: 'metrics',
    });
    expect(failureResponse.statusCode).toBe(500);

    const promRes = await httpRawRequest(adminBaseUrl, '/metrics');
    expect(promRes.statusCode).toBe(200);
    expect(promRes.body).toContain('aetheros_proxy_requests_total{method="GET",status_class="2xx"}');
    expect(promRes.body).toContain('aetheros_proxy_requests_total{method="POST",status_class="5xx"}');
    expect(promRes.body).toContain('aetheros_proxy_response_duration_quantile_ms{quantile="0.5"}');

    const metricsRes = await httpJsonRequest(adminBaseUrl, '/metrics/json');
    expect(metricsRes.statusCode).toBe(200);
    expect(metricsRes.body.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        name: 'aetheros_proxy_request_rate_per_second',
        labels: expect.objectContaining({ window: '60s' }),
      }),
      expect.objectContaining({
        name: 'aetheros_proxy_errors_total',
        labels: { category: 'http-5xx' },
      }),
      expect.objectContaining({
        name: 'aetheros_proxy_body_size_quantile_bytes',
        labels: { direction: 'request', quantile: '0.95' },
      }),
      expect.objectContaining({
        name: 'aetheros_plugin_hook_duration_quantile_ms',
        labels: { plugin: 'logging', hook: 'onResponse', quantile: '0.5' },
      }),
    ]));
  });

  it('populates rule, cache, and config-mutation metrics across the proxy and admin paths', async () => {
    const baselineMetrics = await httpJsonRequest(adminBaseUrl, '/metrics/json');
    expect(baselineMetrics.statusCode).toBe(200);

    const baselineRuleEvalCount = readMetricValueFromSnapshot(
      baselineMetrics.body,
      'aetheros_rule_evaluation_duration_ms_count',
    );
    const baselineCacheHits = readMetricValueFromSnapshot(
      baselineMetrics.body,
      'aetheros_logging_policy_cache_hits_total',
    );
    const baselineCacheMisses = readMetricValueFromSnapshot(
      baselineMetrics.body,
      'aetheros_logging_policy_cache_misses_total',
    );
    const baselineHistoryApplyMutations = readMetricValueFromSnapshot(
      baselineMetrics.body,
      'aetheros_config_mutations_total',
      { kind: 'history-apply' },
    );
    const baselineRollbackMutations = readMetricValueFromSnapshot(
      baselineMetrics.body,
      'aetheros_config_mutations_total',
      { kind: 'rollback' },
    );
    const baselineRollbacks = readMetricValueFromSnapshot(
      baselineMetrics.body,
      'aetheros_config_rollbacks_total',
    );

    const ruleId = 'metrics-observability-rule';
    const createRuleRes = await httpJsonRequest(adminBaseUrl, '/rules', 'POST', {
      id: ruleId,
      plugin: 'logging',
      match: { path: '/health' },
      enabled: true,
    });
    expect(createRuleRes.statusCode).toBe(201);

    try {
      const proxied = await httpJsonRequest(proxyBaseUrl, '/health');
      expect(proxied.statusCode).toBe(200);

      const historyBeforeApply = await httpJsonRequest(adminBaseUrl, '/plugins/logging/config/history');
      expect(historyBeforeApply.statusCode).toBe(200);
      expect(historyBeforeApply.body.currentRevisionId).toBeTruthy();

      const pluginDetail = await httpJsonRequest(adminBaseUrl, '/plugins/logging');
      expect(pluginDetail.statusCode).toBe(200);

      const currentConfig = pluginDetail.body.config as Record<string, unknown>;
      const currentCapture = currentConfig.capture && typeof currentConfig.capture === 'object'
        ? currentConfig.capture as Record<string, unknown>
        : {};
      const currentResponseCapture = currentCapture.response && typeof currentCapture.response === 'object'
        ? currentCapture.response as Record<string, unknown>
        : {};

      const applyRes = await httpJsonRequest(
        adminBaseUrl,
        '/plugins/logging/config/history/apply',
        'POST',
        {
          actor: 'integration-test',
          changeSummary: 'Record config mutation metrics',
          config: {
            ...currentConfig,
            capture: {
              ...currentCapture,
              response: {
                ...currentResponseCapture,
                enabled: false,
              },
            },
          },
        },
      );
      expect(applyRes.statusCode).toBe(200);

      const rollbackRes = await httpJsonRequest(
        adminBaseUrl,
        `/plugins/logging/config/history/${encodeURIComponent(historyBeforeApply.body.currentRevisionId)}/rollback`,
        'POST',
        {
          actor: 'integration-test',
          changeSummary: 'Record rollback metrics',
        },
      );
      expect(rollbackRes.statusCode).toBe(200);

      const metricsRes = await httpJsonRequest(adminBaseUrl, '/metrics/json');
      expect(metricsRes.statusCode).toBe(200);

      expect(readMetricValueFromSnapshot(
        metricsRes.body,
        'aetheros_rule_evaluation_duration_ms_count',
      )).toBeGreaterThan(baselineRuleEvalCount);
      expect(readMetricValueFromSnapshot(
        metricsRes.body,
        'aetheros_logging_policy_cache_hits_total',
      )).toBeGreaterThan(baselineCacheHits);
      expect(readMetricValueFromSnapshot(
        metricsRes.body,
        'aetheros_logging_policy_cache_misses_total',
      )).toBeGreaterThan(baselineCacheMisses);
      expect(readMetricValueFromSnapshot(
        metricsRes.body,
        'aetheros_config_mutations_total',
        { kind: 'history-apply' },
      )).toBe(baselineHistoryApplyMutations + 1);
      expect(readMetricValueFromSnapshot(
        metricsRes.body,
        'aetheros_config_mutations_total',
        { kind: 'rollback' },
      )).toBe(baselineRollbackMutations + 1);
      expect(readMetricValueFromSnapshot(
        metricsRes.body,
        'aetheros_config_rollbacks_total',
      )).toBe(baselineRollbacks + 1);
      expect(readMetricValueFromSnapshot(
        metricsRes.body,
        'aetheros_logging_policy_cache_hit_rate',
      )).toBeGreaterThan(0);
    } finally {
      await httpJsonRequest(adminBaseUrl, `/rules/${encodeURIComponent(ruleId)}`, 'DELETE');
    }
  });

  /* ── Event Inspector ── */

  it('GET /events/recent returns event buffer data', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/events/recent');

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('ok', true);
    expect(res.body).toHaveProperty('events');
    expect(Array.isArray(res.body.events)).toBe(true);
    expect(res.body).toHaveProperty('stats');
    expect(res.body.stats).toHaveProperty('enabled');
    expect(res.body.stats).toHaveProperty('bufferSize');
    expect(res.body.stats).toHaveProperty('currentCount');
    expect(res.body.stats).toHaveProperty('totalCaptured');
  });

  it('GET /events/recent returns inspector buffer state', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/events/recent');

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.stats.enabled).toBe(true);
    expect(res.body.stats.bufferSize).toBeGreaterThanOrEqual(10);
    expect(Array.isArray(res.body.events)).toBe(true);
    expect(res.body.events.length).toBeLessThanOrEqual(res.body.stats.currentCount);
  });

  it('GET /events/recent supports filter query params', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/events/recent?channel=http&eventType=http.response&limit=5');

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    for (const evt of res.body.events) {
      expect(evt.channel).toBe('http');
      expect(evt.eventType).toBe('http.response');
    }
  });

  it('searches recent events and returns aggregation summaries for matched traffic', async () => {
    await httpJsonRequest(proxyBaseUrl, '/echo/orders?status=502&delay=60');
    await httpJsonRequest(proxyBaseUrl, '/echo/orders?status=502');
    await httpJsonRequest(proxyBaseUrl, '/health');

    const recentRes = await httpJsonRequest(adminBaseUrl, '/events/recent?search=%2Fecho%2Forders&limit=20');
    expect(recentRes.statusCode).toBe(200);
    expect(recentRes.body.ok).toBe(true);
    expect(recentRes.body.events.length).toBeGreaterThan(0);
    for (const evt of recentRes.body.events) {
      expect(evt.path).toContain('/echo/orders');
    }

    const aggregateRes = await httpJsonRequest(adminBaseUrl, '/events/aggregate?search=%2Fecho%2Forders&topPaths=3');
    expect(aggregateRes.statusCode).toBe(200);
    expect(aggregateRes.body.ok).toBe(true);
    expect(aggregateRes.body.summary.totalMatches).toBeGreaterThan(0);
    expect(aggregateRes.body.summary.topPaths[0].path).toBe('/echo/orders');
    expect(aggregateRes.body.summary.statusClasses.some((bucket: { key: string }) => bucket.key === '5xx')).toBe(true);
    expect(aggregateRes.body.summary.duration.maxMs).toBeGreaterThan(0);
  });

  it('DELETE /events clears the event buffer', async () => {
    const delRes = await httpJsonRequest(adminBaseUrl, '/events', 'DELETE');

    expect(delRes.statusCode).toBe(200);
    expect(delRes.body).toHaveProperty('ok', true);
    expect(delRes.body.stats.currentCount).toBe(0);

    const getRes = await httpJsonRequest(adminBaseUrl, '/events/recent');
    expect(getRes.body.events).toHaveLength(0);
  });

  it('POST /events/simulate previews processor, routing, and destination payload output', async () => {
    await server.getRegistry().updateConfig('logging', { preset: 'service' });

    const res = await httpJsonRequest(adminBaseUrl, '/events/simulate', 'POST', {
      configOverride: {
        templates: {
          processors: {
            'tenant-template': [
              {
                type: 'header-enricher',
                config: {
                  mappings: [
                    { from: 'x-tenant-id', to: 'tenant.id', transforms: ['lowercase'] },
                  ],
                },
              },
            ],
          },
          enrichmentProfiles: {
            shared: {
              staticFields: {
                team: 'platform',
              },
              processors: [
                {
                  template: 'tenant-template',
                },
              ],
            },
          },
        },
        enrichment: {
          profiles: ['shared'],
        },
        outputs: {
          stdout: { enabled: false },
          http: [
            {
              id: 'datadog-preview',
              profile: 'datadog',
              url: 'https://logs.example.com/api/v2/logs',
              datadog: {
                apiKey: 'test-api-key',
              },
              routing: {
                outcomes: ['success'],
              },
            },
            {
              id: 'error-only',
              url: 'https://logs.example.com/errors',
              routing: {
                outcomes: ['failure'],
              },
            },
          ],
        },
      },
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.response',
          channel: 'http',
          request: {
            method: 'POST',
            path: '/orders',
            headers: {
              'content-type': 'application/json',
              'x-tenant-id': 'ACME',
            },
          },
          response: {
            statusCode: 200,
          },
          state: {
            '_log.region': 'us-east-1',
          },
        },
      },
      target: {
        kind: 'output',
        transport: 'http',
        id: 'datadog-preview',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.canonicalEvent.staticFields.team).toBe('platform');
    expect(res.body.canonicalEvent.enrichments['tenant.id']).toBe('acme');
    expect(res.body.canonicalEvent.enrichments.region).toBe('us-east-1');
    expect(res.body.routing.find((item: { id: string }) => item.id === 'datadog-preview').matched).toBe(true);
    expect(res.body.routing.find((item: { id: string }) => item.id === 'error-only').matched).toBe(false);
    expect(res.body.targetPreview.request.body).toContain('"message"');
    expect(res.body.targetPreview.request.headers['content-type']).toBe('application/json');
  });

  it('POST /events/privacy-preview returns safe before/after output for reusable privacy profiles', async () => {
    await server.getRegistry().updateConfig('logging', { preset: 'service' });

    const res = await httpJsonRequest(adminBaseUrl, '/events/privacy-preview', 'POST', {
      configOverride: {
        capture: {
          request: { enabled: true, headers: true, body: true },
        },
        templates: {
          redactionProfiles: {
            serviceSafe: {
              baseProfile: 'strict',
              headers: ['authorization'],
              bodyFields: ['password'],
            },
          },
          maskingProfiles: {
            piiDefault: {
              enabled: true,
              builtinPatterns: ['email'],
              maskFields: ['customerEmail'],
            },
          },
        },
        redaction: {
          template: 'serviceSafe',
          masking: {
            template: 'piiDefault',
          },
        },
      },
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.request',
          channel: 'http',
          request: {
            method: 'POST',
            path: '/checkout',
            headers: {
              authorization: 'Bearer secret-token',
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              email: 'customer@example.com',
              password: 'super-secret',
            }),
          },
          state: {
            '_log.customerEmail': 'customer@example.com',
          },
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.before.requestHeaders.authorization).toContain('hidden');
    expect(res.body.after.requestHeaders.authorization).toBe('[REDACTED]');
    expect(res.body.after.requestBody).toContain('"password":"[REDACTED]"');
    expect(res.body.after.requestBody).not.toContain('customer@example.com');
    expect(res.body.after.enrichments.customerEmail).toBe('[MASKED]');
    expect(res.body.changes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: 'requestHeaders.authorization',
      }),
    ]));
  });

  it('capabilities catalog includes event-inspector and payload-simulator capabilities', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/capabilities');

    expect(res.statusCode).toBe(200);
    const allCaps = res.body.categories.flatMap((c: { capabilities: { id: string; name: string; details?: string[] }[] }) => c.capabilities);
    const inspectorCap = allCaps.find((c: { id: string }) => c.id === 'event-inspector');
    const simulatorCap = allCaps.find((c: { id: string }) => c.id === 'payload-simulator');
    const ruleCap = allCaps.find((c: { id: string }) => c.id === 'rule-overrides');
    expect(inspectorCap).toBeDefined();
    expect(inspectorCap.name).toBe('Live Event Inspector');
    expect(simulatorCap).toBeDefined();
    expect(simulatorCap.name).toBe('Payload Simulator');
    expect(ruleCap).toBeDefined();
    expect(ruleCap.details).toContain('Guide matching traffic to specific HTTP, OTLP, or sink destinations plus reusable output templates');
  });

  it('capabilities catalog includes privacy-preview capability', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/capabilities');

    expect(res.statusCode).toBe(200);
    const allCaps = res.body.categories.flatMap((c: { capabilities: { id: string; name: string }[] }) => c.capabilities);
    const privacyPreviewCap = allCaps.find((c: { id: string }) => c.id === 'privacy-preview');
    expect(privacyPreviewCap).toBeDefined();
    expect(privacyPreviewCap.name).toBe('Privacy Preview');
  });

  it('capabilities catalog includes spillover operations capability', async () => {
    const res = await httpJsonRequest(adminBaseUrl, '/capabilities');

    expect(res.statusCode).toBe(200);
    const allCaps = res.body.categories.flatMap((c: { capabilities: { id: string; name: string; details?: string[] }[] }) => c.capabilities);
    const spilloverOps = allCaps.find((c: { id: string }) => c.id === 'spillover-ops-center');
    expect(spilloverOps).toBeDefined();
    expect(spilloverOps.name).toBe('Spillover Ops Center');
    expect(spilloverOps.details).toContain('Dedicated operator workflow with targeted replay and guarded purge');
  });
});
