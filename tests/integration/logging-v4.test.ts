import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Writable } from 'node:stream';
import pino from 'pino';
import { AetherosServer } from '../../src/core/server.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createTestBackend, TestBackend } from '../fixtures/test-backend.js';
import {
  createLoggingPlugin,
  registerLoggingSink,
  resetLoggingSinkRegistry,
  setLogFields,
} from '../../src/plugins/logging.plugin.js';
import type { Plugin } from '../../src/plugins/plugin.interface.js';
import type { RuleConfig } from '../../src/config/schema.js';

function httpRequest(
  url: string,
  method = 'GET',
  body?: string,
  headers?: Record<string, string>,
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const reqHeaders: Record<string, string> = { ...headers };
    if (body) {
      reqHeaders['content-type'] = 'application/json';
      reqHeaders['content-length'] = Buffer.byteLength(body).toString();
    }

    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method,
      headers: reqHeaders,
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        statusCode: res.statusCode!,
        headers: res.headers,
        body: Buffer.concat(chunks).toString(),
      }));
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function createCapturingLogger(
  logs: Record<string, unknown>[],
  level: 'debug' | 'info' | 'warn' | 'error' | 'silent' = 'debug',
) {
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      try {
        const line = chunk.toString().trim();
        if (line) {
          logs.push(JSON.parse(line));
        }
      } catch {
        // Ignore non-JSON lines.
      }
      callback();
    },
  });

  return pino({ level }, stream);
}

async function waitForReloadLogs(
  baseUrl: string,
  logs: Record<string, unknown>[],
): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const response = await httpRequest(`${baseUrl}/health?reload=1`);
    expect(response.statusCode).toBe(200);

    const requestLogs = logs.filter((entry) => entry.eventType === 'http.request' && entry.path === '/health');
    const responseLogs = logs.filter((entry) => entry.eventType === 'http.response' && entry.path === '/health');
    if (requestLogs.length > 0 && responseLogs.length > 0) {
      return;
    }

    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  }

  throw new Error('Replacement runtime did not emit request/response logs before the previous runtime finished closing');
}

describe('logging plugin v4 integration', () => {
  let backend: TestBackend;

  beforeAll(async () => {
    backend = await createTestBackend();
  });

  afterAll(async () => {
    await backend.close();
  });

  it('uses the service preset by default and logs responses without request-start events', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();

    await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
    await server.stop();

    expect(logs.find((entry) => entry.eventType === 'http.request')).toBeUndefined();
    expect(logs.find((entry) => entry.eventType === 'http.response')).toEqual(
      expect.objectContaining({
        channel: 'http',
        outcome: 'success',
        statusCode: 200,
      }),
    );
  });

  it('emits local dev logs even when the injected parent logger level is info', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs, 'info');
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'dev',
      outputs: {
        stdout: { format: 'json' },
      },
    });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();

    await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
    await server.stop();

    expect(logs.filter((entry) => entry.eventType === 'http.request')).toHaveLength(1);
    expect(logs.filter((entry) => entry.eventType === 'http.response')).toHaveLength(1);
  });

  it('uses the rule engine for route-specific suppression and debug overrides', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());

    const rules: RuleConfig[] = [
      {
        plugin: 'logging',
        match: { path: '/health' },
        config: {
          capture: {
            response: { enabled: false },
            error: { enabled: false },
          },
        },
      },
      {
        plugin: 'logging',
        match: { path: '/echo/{*rest}' },
        config: {
          level: 'debug',
          capture: {
            request: { enabled: true },
          },
        },
      },
    ];

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      rules,
    });
    await server.start();
    const baseUrl = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${baseUrl}/health`);
    await httpRequest(`${baseUrl}/echo/debug`);
    await server.stop();

    const healthLogs = logs.filter((entry) => entry.path === '/health');
    const debugRequestLog = logs.find((entry) => entry.eventType === 'http.request' && entry.path === '/echo/debug');
    const debugResponseLog = logs.find((entry) => entry.eventType === 'http.response' && entry.path === '/echo/debug');

    expect(healthLogs).toHaveLength(0);
    expect(debugRequestLog).toBeDefined();
    expect(debugResponseLog).toBeDefined();
  });

  it('keeps local logs when a matching rule enables request capture without changing runtime topology', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      rules: [
        {
          plugin: 'logging',
          match: { path: '/echo/dev-fallback' },
          config: {
            capture: {
              request: { enabled: true },
            },
          },
        },
      ],
    });
    await server.start();
    const baseUrl = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${baseUrl}/echo/dev-fallback`);
    await server.stop();

    expect(logs.find((entry) => entry.eventType === 'http.request' && entry.path === '/echo/dev-fallback')).toBeDefined();
    expect(logs.find((entry) => entry.eventType === 'http.response' && entry.path === '/echo/dev-fallback')).toBeDefined();
  });

  it('applies enrichment profiles and processor templates from matching logging rules', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { format: 'json' },
      },
      templates: {
        enrichmentProfiles: {
          serviceShared: {
            staticFields: {
              team: 'platform',
            },
            processors: [
              {
                template: 'request-shared',
              },
            ],
          },
        },
        processors: {
          'request-shared': [
            {
              type: 'query-enricher',
              config: {
                mappings: [
                  { from: 'tenant', to: 'tenant.id', transforms: ['trim', 'lowercase'] },
                ],
              },
            },
            {
              type: 'request-enricher',
              config: {
                mappings: [
                  { from: 'path', to: 'route.path' },
                ],
              },
            },
          ],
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
          match: { path: '/echo/profiled' },
          config: {
            enrichment: {
              profiles: ['serviceShared'],
              staticFields: {
                region: 'us-east-1',
              },
            },
          },
        },
      ],
    });
    await server.start();
    const baseUrl = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${baseUrl}/echo/profiled?tenant=  ACME  `);
    await server.stop();

    const profiledResponseLog = logs.find(
      (entry) => entry.eventType === 'http.response' && entry.path === '/echo/profiled',
    );

    expect(profiledResponseLog).toEqual(
      expect.objectContaining({
        team: 'platform',
        region: 'us-east-1',
        'tenant.id': 'acme',
        'route.path': '/echo/profiled',
      }),
    );
  });

  it('uses programmatic logging trace header priority when creating request context', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs, 'info');
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      trace: {
        headerPriority: ['x-custom-trace', 'x-request-id'],
      },
      outputs: {
        stdout: { format: 'json' },
      },
    });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();

    await httpRequest(
      `http://127.0.0.1:${server.address!.port}/custom-headers`,
      'GET',
      undefined,
      {
        'x-custom-trace': 'custom-correlation-id',
        'x-request-id': 'fallback-request-id',
      },
    );
    await server.stop();

    expect(logs.find((entry) => entry.eventType === 'http.response')).toEqual(
      expect.objectContaining({
        path: '/custom-headers',
        correlationId: 'custom-correlation-id',
      }),
    );
  });

  it('applies trace header priority overrides from matching logging rules to the current request', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs, 'info');
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      rules: [
        {
          plugin: 'logging',
          match: { path: '/trace-override' },
          config: {
            trace: {
              headerPriority: ['x-custom-trace', 'x-request-id'],
            },
          },
        },
      ],
    });
    await server.start();
    const baseUrl = `http://127.0.0.1:${server.address!.port}`;
    const headers = {
      'x-custom-trace': 'rule-custom-correlation-id',
      'x-request-id': 'rule-fallback-request-id',
    };

    await httpRequest(`${baseUrl}/health`, 'GET', undefined, headers);
    await httpRequest(`${baseUrl}/trace-override`, 'GET', undefined, headers);
    await server.stop();

    const defaultResponseLog = logs.find(
      (entry) => entry.eventType === 'http.response' && entry.path === '/health',
    );
    const overriddenResponseLog = logs.find(
      (entry) => entry.eventType === 'http.response' && entry.path === '/trace-override',
    );

    expect(defaultResponseLog).toEqual(
      expect.objectContaining({
        correlationId: 'rule-fallback-request-id',
      }),
    );
    expect(overriddenResponseLog).toEqual(
      expect.objectContaining({
        correlationId: 'rule-custom-correlation-id',
      }),
    );
  });

  it('hot-swaps logging behavior through runtime config updates', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();
    const baseUrl = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${baseUrl}/health`);
    await registry.updateConfig('logging', {
      preset: 'dev',
      outputs: {
        stdout: { format: 'json' },
      },
    });
    await httpRequest(`${baseUrl}/health`);
    await server.stop();

    const requestLogs = logs.filter((entry) => entry.eventType === 'http.request');
    const responseLogs = logs.filter((entry) => entry.eventType === 'http.response');

    expect(responseLogs.length).toBe(2);
    expect(requestLogs.length).toBe(1);
  });

  it('keeps the replacement runtime live while the previous runtime is still closing', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());

    let releaseClose!: () => void;
    const closeStarted = new Promise<void>((resolve) => {
      const closeReleased = new Promise<void>((release) => {
        releaseClose = release;
      });

      registerLoggingSink({
        type: 'blocking-close',
        create() {
          return {
            async enqueue() {},
            async control(action) {
              return { action, destinations: [] };
            },
            getRuntimeState() {
              return {
                supportedActions: ['pause', 'resume', 'flush', 'replay', 'purge', 'test'],
                destinations: [],
              };
            },
            async close() {
              resolve();
              await closeReleased;
            },
          };
        },
      });
    });

    let server: AetherosServer | null = null;

    try {
      await registry.updateConfig('logging', {
        preset: 'service',
        outputs: {
          stdout: { enabled: false },
          sinks: [
            {
              id: 'blocking-close',
              type: 'blocking-close',
            },
          ],
        },
      });

      server = new AetherosServer({
        port: 0,
        host: '127.0.0.1',
        proxy: { target: backend.url },
        logger,
        registry,
      });
      await server.start();
      const baseUrl = `http://127.0.0.1:${server.address!.port}`;

      await httpRequest(`${baseUrl}/health`);
      const updatePromise = registry.updateConfig('logging', {
        preset: 'dev',
        outputs: {
          stdout: { format: 'json' },
        },
      });

      await closeStarted;
      await waitForReloadLogs(baseUrl, logs);
      releaseClose();
      await updatePromise;
      await server.stop();
      server = null;

      const requestLogs = logs.filter((entry) => entry.eventType === 'http.request' && entry.path === '/health');
      const responseLogs = logs.filter((entry) => entry.eventType === 'http.response' && entry.path === '/health');

      expect(requestLogs.length).toBeGreaterThanOrEqual(1);
      expect(responseLogs.length).toBeGreaterThanOrEqual(1);
    } finally {
      releaseClose?.();
      if (server) {
        await server.stop().catch(() => undefined);
      }
      resetLoggingSinkRegistry();
    }
  });

  it('writes general and error events to file outputs', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-logging-v4-'));
    const appLog = path.join(tmpDir, 'app.log');
    const errorLog = path.join(tmpDir, 'error.log');
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        file: { enabled: true, path: appLog },
        errorFile: { enabled: true, path: errorLog },
      },
    });

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger: pino({ level: 'silent' }),
      registry,
    });
    await server.start();
    const baseUrl = `http://127.0.0.1:${server.address!.port}`;

    await httpRequest(`${baseUrl}/health`);
    await httpRequest(`${baseUrl}/echo?status=500`);
    await server.stop();
    let appLogFile: string | undefined;
    let errorLogFile: string | undefined;
    let appLogLines: string[] = [];
    let errorLogLines: string[] = [];

    await expect.poll(() => {
      const entries = fs.readdirSync(tmpDir);
      appLogFile = entries.find((entry) => entry.startsWith('app.'));
      errorLogFile = entries.find((entry) => entry.startsWith('error.'));

      if (!appLogFile || !errorLogFile) {
        return false;
      }

      appLogLines = fs.readFileSync(path.join(tmpDir, appLogFile), 'utf-8').trim().split('\n').filter(Boolean);
      errorLogLines = fs.readFileSync(path.join(tmpDir, errorLogFile), 'utf-8').trim().split('\n').filter(Boolean);
      return appLogLines.length >= 2
        && errorLogLines.length >= 1
        && errorLogLines.some((line) => line.includes('"statusCode":500'));
    }, {
      timeout: 5000,
      interval: 100,
    }).toBe(true);

    expect(appLogLines.length).toBeGreaterThanOrEqual(2);
    expect(errorLogLines.length).toBeGreaterThanOrEqual(1);
    expect(errorLogLines.some((line) => line.includes('"statusCode":500'))).toBe(true);
  }, 10_000);

  it('preserves trace, correlation, and _log enrichments in response logs', async () => {
    const logs: Record<string, unknown>[] = [];
    const logger = createCapturingLogger(logs);
    const enrichmentPlugin: Plugin = {
      metadata: { name: 'enricher', version: '1.0.0', priority: 1 },
      async onRequest(ctx) {
        setLogFields(ctx, { tenantId: 'tenant-abc' });
      },
    };

    const registry = new PluginRegistry();
    registry.register(enrichmentPlugin);
    registry.register(createLoggingPlugin());

    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await server.start();

    await httpRequest(
      `http://127.0.0.1:${server.address!.port}/health`,
      'GET',
      undefined,
      {
        traceparent: '00-abcdef1234567890abcdef1234567890-1234567890abcdef-01',
      },
    );
    await server.stop();

    expect(logs.find((entry) => entry.eventType === 'http.response')).toEqual(
      expect.objectContaining({
        correlationId: 'abcdef1234567890abcdef1234567890',
        traceId: 'abcdef1234567890abcdef1234567890',
        spanId: '1234567890abcdef',
        tenantId: 'tenant-abc',
      }),
    );
  });
});
