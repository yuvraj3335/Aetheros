import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import type { TLSSocket } from 'node:tls';
import pino from 'pino';
import { AetherosServer } from '../../src/core/server.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { AdminServer } from '../../src/admin/server.js';
import {
  createLoggingPlugin,
  registerLoggingVendorProfile,
  unregisterLoggingVendorProfile,
} from '../../src/plugins/logging.plugin.js';
import { createTestBackend, TestBackend } from '../fixtures/test-backend.js';
import { createGeneratedTlsAssets, type GeneratedTlsAssets } from '../fixtures/tls-assets.js';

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

interface IntakeRequest {
  path: string;
  headers: http.IncomingHttpHeaders;
  body: string;
  clientAuthorized?: boolean;
  authorizationError?: Error | string | null;
}

async function createLogIntake(statuses: number[]) {
  const requests: IntakeRequest[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      requests.push({
        path: req.url ?? '/',
        headers: req.headers,
        body: Buffer.concat(chunks).toString(),
      });

      const status = statuses.shift() ?? 202;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end('{}');
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to start test log intake server');
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}

async function createHttpsLogIntake(
  statuses: number[],
  tlsAssets: GeneratedTlsAssets,
  options: {
    requireClientCert?: boolean;
  } = {},
) {
  const requests: IntakeRequest[] = [];
  const server = https.createServer({
    key: fs.readFileSync(tlsAssets.serverKeyPath),
    cert: fs.readFileSync(tlsAssets.serverCertPath),
    ca: fs.readFileSync(tlsAssets.caCertPath),
    requestCert: options.requireClientCert ?? false,
    rejectUnauthorized: options.requireClientCert ?? false,
  }, (req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      const socket = req.socket as TLSSocket;
      requests.push({
        path: req.url ?? '/',
        headers: req.headers,
        body: Buffer.concat(chunks).toString(),
        clientAuthorized: socket.authorized,
        authorizationError: socket.authorizationError ?? null,
      });

      const status = statuses.shift() ?? 202;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end('{}');
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to start secure test log intake server');
  }

  return {
    url: `https://127.0.0.1:${address.port}`,
    requests,
    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-logging-remote-'));
}

function allowInternalTarget(url: string): { url: string; allowInternalTargets: true } {
  return {
    url,
    allowInternalTargets: true,
  };
}

describe('remote logging delivery integration', () => {
  let backend: TestBackend;
  const logger = pino({ level: 'silent' });

  beforeAll(async () => {
    backend = await createTestBackend();
  });

  afterAll(async () => {
    await backend.close();
  });

  it('ships response events to a generic HTTP intake and exposes runtime delivery state', async () => {
    const intake = await createLogIntake([202]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            ...allowInternalTarget(`${intake.url}/ingest`),
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 60_000,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    const payload = JSON.parse(intake.requests[0].body);
    expect(payload).toHaveLength(1);
    expect(payload[0]).toEqual(expect.objectContaining({
      eventType: 'http.response',
      path: '/health',
      statusCode: 200,
    }));

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      sentEvents: 1,
      health: 'healthy',
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('routes matching traffic to rule-selected destinations and reusable templates at runtime', async () => {
    const defaultIntake = await createLogIntake([202, 202, 202]);
    const selectedIntake = await createLogIntake([202, 202, 202]);
    const templateIntake = await createLogIntake([202, 202, 202]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'default-http',
            ...allowInternalTarget(`${defaultIntake.url}/default`),
          },
          {
            id: 'route-http',
            ...allowInternalTarget(`${selectedIntake.url}/selected`),
          },
        ],
      },
      templates: {
        outputs: {
          http: {
            'route-template': {
              ...allowInternalTarget(`${templateIntake.url}/template`),
            },
          },
        },
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 60_000,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
      rules: [
        {
          id: 'route-specific-delivery',
          plugin: 'logging',
          match: { path: '/echo/routed' },
          delivery: {
            outputs: [
              {
                transport: 'http',
                destinationId: 'route-http',
              },
              {
                transport: 'http',
                template: 'route-template',
                routing: {
                  events: ['http.response'],
                },
              },
            ],
          },
        },
      ],
    });
    await proxyServer.start();
    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;

    const baseResponse = await httpRequest(`${proxyUrl}/health`);
    expect(baseResponse.statusCode).toBe(200);
    const matchedResponse = await httpRequest(`${proxyUrl}/echo/routed`);
    expect(matchedResponse.statusCode).toBe(200);

    await expect.poll(() => defaultIntake.requests.length).toBe(1);
    await expect.poll(() => selectedIntake.requests.length).toBe(2);
    await expect.poll(() => templateIntake.requests.length).toBe(1);

    const defaultPayload = JSON.parse(defaultIntake.requests[0].body);
    expect(defaultPayload[0]).toEqual(expect.objectContaining({
      eventType: 'http.response',
      path: '/health',
    }));

    const selectedPayloads = selectedIntake.requests.map((entry) => JSON.parse(entry.body)[0].path);
    expect(selectedPayloads).toEqual(['/health', '/echo/routed']);

    const templatePayload = JSON.parse(templateIntake.requests[0].body);
    expect(templatePayload[0]).toEqual(expect.objectContaining({
      eventType: 'http.response',
      path: '/echo/routed',
    }));

    await proxyServer.stop();
    await defaultIntake.close();
    await selectedIntake.close();
    await templateIntake.close();
  }, 10_000);

  it('applies shared remote defaults and destination templates end-to-end', async () => {
    const intake = await createLogIntake([202]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      remoteDefaults: {
        http: {
          timeoutMs: 4000,
          headers: {
            'x-default-header': 'default',
          },
        },
      },
      templates: {
        delivery: {
          buffered: {
            batch: {
              maxItems: 1,
              flushIntervalMs: 1,
            },
          },
        },
        outputs: {
          http: {
            sharedHttp: {
              ...allowInternalTarget(`${intake.url}/templated`),
              headers: {
                'x-template-header': 'template',
              },
            },
          },
        },
      },
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'templated-main',
            template: 'sharedHttp',
            headers: {
              'x-output-header': 'output',
            },
          },
        ],
      },
      delivery: {
        template: 'buffered',
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    expect(intake.requests[0].path).toBe('/templated');
    expect(intake.requests[0].headers['x-default-header']).toBe('default');
    expect(intake.requests[0].headers['x-template-header']).toBe('template');
    expect(intake.requests[0].headers['x-output-header']).toBe('output');

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.delivery).toEqual(expect.objectContaining({
      template: 'buffered',
      batch: expect.objectContaining({
        maxItems: 1,
      }),
    }));
    expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'templated-main',
      template: 'sharedHttp',
      defaultsApplied: true,
      resolvedConfig: expect.objectContaining({
        timeoutMs: 4000,
        headers: {
          'x-default-header': 'default',
          'x-template-header': 'template',
          'x-output-header': 'output',
        },
      }),
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('ships HTTPS response logs with shared CA, mTLS, and server-name override controls', async () => {
    const tlsAssets = createGeneratedTlsAssets();
    const intake = await createHttpsLogIntake([202], tlsAssets, { requireClientCert: true });
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      remoteDefaults: {
        http: {
          tls: {
            caFile: tlsAssets.caCertPath,
          },
        },
      },
      templates: {
        delivery: {
          secureBuffered: {
            batch: {
              maxItems: 1,
              flushIntervalMs: 1,
            },
          },
        },
        outputs: {
          http: {
            secureShared: {
              ...allowInternalTarget(`${intake.url}/ingest`),
              tls: {
                certFile: tlsAssets.clientCertPath,
                keyFile: tlsAssets.clientKeyPath,
                serverName: 'localhost',
              },
            },
          },
        },
      },
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'secure-main',
            template: 'secureShared',
          },
        ],
      },
      delivery: {
        template: 'secureBuffered',
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    expect(intake.requests[0].path).toBe('/ingest');
    expect(intake.requests[0].clientAuthorized).toBe(true);
    expect(intake.requests[0].authorizationError).toBeNull();

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'secure-main',
      sentEvents: 1,
      tls: {
        verify: true,
        serverName: 'localhost',
        customCa: true,
        mtls: true,
        sources: {
          ca: `file:${tlsAssets.caCertPath}`,
          cert: `file:${tlsAssets.clientCertPath}`,
          key: `file:${tlsAssets.clientKeyPath}`,
        },
      },
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
    tlsAssets.cleanup();
  }, 15_000);

  it('ships OTLP logs over HTTPS with custom trust roots and server-name override', async () => {
    const tlsAssets = createGeneratedTlsAssets();
    const intake = await createHttpsLogIntake([200], tlsAssets);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        otlp: [
          {
            id: 'secure-otlp',
            template: 'secureCollector',
          },
        ],
      },
      remoteDefaults: {
        otlp: {
          tls: {
            caFile: tlsAssets.caCertPath,
          },
        },
      },
      templates: {
        outputs: {
          otlp: {
            secureCollector: {
              ...allowInternalTarget(`${intake.url}/v1/logs`),
              tls: {
                serverName: 'localhost',
              },
            },
          },
        },
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 60_000,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    const payload = JSON.parse(intake.requests[0].body);
    expect(payload.resourceLogs).toHaveLength(1);
    expect(payload.resourceLogs[0].scopeLogs[0].logRecords[0]).toEqual(expect.objectContaining({
      severityText: 'INFO',
    }));

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.remote.otlp.destinations[0]).toEqual(expect.objectContaining({
      id: 'secure-otlp',
      sentEvents: 1,
      tls: {
        verify: true,
        serverName: 'localhost',
        customCa: true,
        mtls: false,
        sources: {
          ca: `file:${tlsAssets.caCertPath}`,
        },
      },
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
    tlsAssets.cleanup();
  }, 15_000);

  it('retries Datadog-profile deliveries without failing the proxied request', async () => {
    const intake = await createLogIntake([503, 202]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'datadog-main',
            profile: 'datadog',
            ...allowInternalTarget(`${intake.url}/api/v2/logs`),
            datadog: {
              apiKey: 'dd-test-key',
              source: 'aetheros',
              tags: ['team:platform'],
            },
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 2,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(2);

    expect(intake.requests[0].headers['dd-api-key']).toBe('dd-test-key');
    const payload = JSON.parse(intake.requests[1].body);
    expect(payload[0]).toEqual(expect.objectContaining({
      ddsource: 'aetheros',
      message: 'response sent',
      eventType: 'http.response',
    }));

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'datadog-main',
      sentEvents: 1,
      retriedBatches: 1,
      health: 'healthy',
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('ships response events to Splunk HEC with reusable auth and runtime visibility', async () => {
    const intake = await createLogIntake([200]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'splunk-main',
            profile: 'splunk-hec',
            ...allowInternalTarget(`${intake.url}/services/collector/event`),
            auth: {
              type: 'header',
              header: 'authorization',
              scheme: 'Splunk',
              value: 'splunk-token',
            },
            profileConfig: {
              sourcetype: 'aetheros:json',
              index: 'gateway',
              fields: {
                team: 'platform',
              },
            },
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    expect(intake.requests[0].headers.authorization).toBe('Splunk splunk-token');
    const [payload] = intake.requests[0].body.trim().split('\n').map((line) => JSON.parse(line));
    expect(payload).toEqual(expect.objectContaining({
      source: 'aetheros',
      sourcetype: 'aetheros:json',
      index: 'gateway',
      fields: expect.objectContaining({
        service: expect.any(String),
        team: 'platform',
      }),
      event: expect.objectContaining({
        eventType: 'http.response',
        path: '/health',
      }),
    }));

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      profile: 'splunk-hec',
      auth: expect.objectContaining({
        type: 'header',
        header: 'authorization',
      }),
      sentEvents: 1,
      health: 'healthy',
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('ships response events to Elastic bulk ingest with resolved partner runtime state', async () => {
    const intake = await createLogIntake([200]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'elastic-main',
            profile: 'elastic',
            ...allowInternalTarget(`${intake.url}/_bulk`),
            profileConfig: {
              dataStream: {
                dataset: 'aetheros.http',
                namespace: 'production',
              },
              pipeline: 'aetheros-http',
            },
          },
        ],
      },
      service: {
        name: 'orders-api',
        version: '2.3.4',
        environment: 'production',
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(
      `${proxyUrl}/health`,
      'GET',
      undefined,
      {
        traceparent: '00-0000000000000000000000000000000a-000000000000000b-01',
      },
    );
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    expect(intake.requests[0].headers['content-type']).toBe('application/x-ndjson');
    const [action, document] = intake.requests[0].body.trim().split('\n').map((line) => JSON.parse(line));
    expect(action).toEqual({
      create: {
        _index: 'logs-aetheros.http-production',
        pipeline: 'aetheros-http',
      },
    });
    expect(document).toEqual(expect.objectContaining({
      message: 'response sent',
      service: expect.objectContaining({
        name: 'orders-api',
        version: '2.3.4',
        environment: 'production',
      }),
      trace: {
        id: '0000000000000000000000000000000a',
      },
      span: {
        id: '000000000000000b',
      },
      data_stream: {
        type: 'logs',
        dataset: 'aetheros.http',
        namespace: 'production',
      },
      event: {
        dataset: 'aetheros.http',
      },
    }));

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'elastic-main',
      profile: 'elastic',
      sentEvents: 1,
      health: 'healthy',
      resolvedConfig: expect.objectContaining({
        format: 'ndjson',
        profileConfig: {
          action: 'create',
          index: 'logs-aetheros.http-production',
          pipeline: 'aetheros-http',
          dataStream: {
            type: 'logs',
            dataset: 'aetheros.http',
            namespace: 'production',
          },
        },
      }),
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('ships buffered Loki sink events with enrichment-derived labels and partner runtime visibility', async () => {
    const intake = await createLogIntake([204]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        sinks: [
          {
            id: 'loki-main',
            type: 'buffered-http',
            profile: 'loki',
            config: {
              ...allowInternalTarget(`${intake.url}/loki/api/v1/push`),
              profileConfig: {
                tenantId: 'team-platform',
                lineFormat: 'message',
                labels: {
                  team: 'platform',
                },
                labelFields: {
                  'tenant.id': 'tenant',
                },
              },
            },
          },
        ],
      },
      service: {
        name: 'orders-api',
        version: '2.3.4',
        environment: 'production',
      },
      processors: [
        {
          id: 'tenant-header',
          type: 'header-enricher',
          events: ['http.response'],
          config: {
            mappings: [
              { from: 'x-tenant-id', to: 'tenant.id' },
            ],
          },
        },
      ],
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(
      `${proxyUrl}/health`,
      'GET',
      undefined,
      {
        'x-tenant-id': 'tenant-42',
      },
    );
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    expect(intake.requests[0].headers['content-type']).toBe('application/json');
    expect(intake.requests[0].headers['x-scope-orgid']).toBe('team-platform');
    const payload = JSON.parse(intake.requests[0].body);
    expect(payload.streams).toEqual([
      expect.objectContaining({
        stream: {
          channel: 'http',
          environment: 'production',
          event: 'http.response',
          level: 'info',
          service: 'orders-api',
          team: 'platform',
          tenant: 'tenant-42',
        },
        values: [
          [
            expect.any(String),
            'response sent',
          ],
        ],
      }),
    ]);

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.remote.sinks[0]).toEqual(expect.objectContaining({
      id: 'loki-main',
      profile: 'loki',
      destinations: [
        expect.objectContaining({
          id: 'loki-main',
          sentEvents: 1,
          health: 'healthy',
          resolvedConfig: expect.objectContaining({
            format: 'json',
            headers: expect.objectContaining({
              'x-scope-orgid': 'team-platform',
            }),
            profileConfig: {
              tenantId: 'team-platform',
              lineFormat: 'message',
              includeDefaultLabels: true,
              labels: {
                team: 'platform',
              },
              labelFields: {
                'tenant.id': 'tenant',
              },
            },
          }),
        }),
      ],
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('surfaces degraded delivery health summaries for failing destinations', async () => {
    const intake = await createLogIntake([503]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-degraded',
            ...allowInternalTarget(`${intake.url}/ingest`),
          },
        ],
      },
      delivery: {
        queue: {
          overflow: 'block',
        },
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    await expect.poll(async () => {
      const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
      return JSON.parse(pluginDetail.body).runtime.deliveryHealth.channels.default.transports.http
        .degradedDestinations;
    }).toBe(1);

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.deliveryHealth).toEqual(expect.objectContaining({
      overallHealth: 'degraded',
      pressure: 'idle',
      channels: expect.objectContaining({
        default: expect.objectContaining({
          overallHealth: 'degraded',
          pressurePolicy: expect.objectContaining({
            overflow: 'block',
            requestPathBehavior: 'bounded-block',
            blockTimeoutMs: 250,
            queueFullBehavior: 'flush-then-drop',
          }),
          transports: expect.objectContaining({
            http: expect.objectContaining({
              overallHealth: 'degraded',
              degradedDestinations: 1,
              droppedEvents: 1,
              destinations: [
                expect.objectContaining({
                  id: 'remote-degraded',
                  health: 'degraded',
                }),
              ],
            }),
          }),
        }),
      }),
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('applies processors before remote HTTP delivery and exposes processor runtime state', async () => {
    const intake = await createLogIntake([202]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'processor-http',
            ...allowInternalTarget(`${intake.url}/ingest`),
          },
        ],
      },
      service: {
        name: 'orders-api',
        version: '2.3.4',
        environment: 'production',
      },
      processors: [
        {
          id: 'tenant-header',
          type: 'header-enricher',
          events: ['http.response'],
          config: {
            mappings: [
              { from: 'x-tenant-id', to: 'tenant.id' },
            ],
          },
        },
        {
          id: 'service-map',
          type: 'field-map',
          events: ['http.response'],
          config: {
            mappings: [
              { from: 'service.serviceName', to: 'service_name' },
            ],
          },
        },
        {
          id: 'dd-correlation',
          type: 'datadog-log-correlation',
          events: ['http.response'],
        },
      ],
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(
      `${proxyUrl}/health`,
      'GET',
      undefined,
      {
        'x-tenant-id': 'tenant-42',
        traceparent: '00-0000000000000000000000000000000a-000000000000000b-01',
      },
    );
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    const payload = JSON.parse(intake.requests[0].body);
    expect(payload[0]).toEqual(expect.objectContaining({
      eventType: 'http.response',
      'tenant.id': 'tenant-42',
      service_name: 'orders-api',
      trace_id: '0000000000000000000000000000000a',
      span_id: '000000000000000b',
      'dd.trace_id': '10',
      'dd.span_id': '11',
      service: 'orders-api',
      env: 'production',
      version: '2.3.4',
    }));

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.processorRegistry.builtIn).toEqual(expect.arrayContaining([
      'datadog-log-correlation',
      'field-map',
      'header-enricher',
      'state-enricher',
    ]));
    expect(runtime.channels.default.processors).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'tenant-header', type: 'header-enricher' }),
      expect.objectContaining({ id: 'service-map', type: 'field-map' }),
      expect.objectContaining({ id: 'dd-correlation', type: 'datadog-log-correlation' }),
    ]));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('routes inherited default and audit deliveries while deriving Datadog metadata from canonical ECS events', async () => {
    const datadogIntake = await createLogIntake([202]);
    const auditHttpIntake = await createLogIntake([202]);
    const otlpIntake = await createLogIntake([200]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      schemaProfile: 'ecs',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'datadog-http',
            profile: 'datadog',
            ...allowInternalTarget(`${datadogIntake.url}/api/v2/logs`),
            routing: {
              channels: ['http'],
              events: ['http.response'],
              outcomes: ['success'],
            },
            datadog: {
              apiKey: 'dd-test-key',
              source: 'aetheros',
            },
          },
          {
            id: 'audit-http',
            ...allowInternalTarget(`${auditHttpIntake.url}/ingest`),
            routing: {
              channels: ['audit'],
              events: ['http.response'],
            },
          },
        ],
        otlp: [
          {
            id: 'audit-collector',
            ...allowInternalTarget(`${otlpIntake.url}/v1/logs`),
            routing: {
              channels: ['audit'],
              events: ['http.response'],
            },
          },
        ],
      },
      service: {
        name: 'orders-api',
        version: '2.3.4',
        environment: 'production',
      },
      audit: {
        enabled: true,
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(
      `${proxyUrl}/health`,
      'GET',
      undefined,
      {
        traceparent: '00-0000000000000000000000000000000a-000000000000000b-01',
      },
    );
    expect(response.statusCode).toBe(200);

    await expect.poll(() => ({
      datadog: datadogIntake.requests.length,
      auditHttp: auditHttpIntake.requests.length,
      otlp: otlpIntake.requests.length,
    })).toEqual({
      datadog: 1,
      auditHttp: 1,
      otlp: 1,
    });

    expect(datadogIntake.requests[0].headers['dd-api-key']).toBe('dd-test-key');
    const datadogPayload = JSON.parse(datadogIntake.requests[0].body);
    expect(datadogPayload[0]).toEqual(expect.objectContaining({
      message: 'response sent',
      service: 'orders-api',
      env: 'production',
      version: '2.3.4',
      'dd.trace_id': '10',
      'dd.span_id': '11',
      'labels.channel': 'http',
    }));

    const auditHttpPayload = JSON.parse(auditHttpIntake.requests[0].body);
    expect(auditHttpPayload[0]).toEqual(expect.objectContaining({
      message: 'response sent',
      'labels.channel': 'audit',
    }));

    const otlpPayload = JSON.parse(otlpIntake.requests[0].body);
    const logRecord = otlpPayload.resourceLogs[0].scopeLogs[0].logRecords[0];
    expect(logRecord.attributes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: 'aetheros.channel',
        value: { stringValue: 'audit' },
      }),
      expect.objectContaining({
        key: 'aetheros.event_type',
        value: { stringValue: 'http.response' },
      }),
    ]));

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.default.remote.http.destinations).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'datadog-http',
        sentEvents: 1,
        filteredEvents: 0,
      }),
      expect.objectContaining({
        id: 'audit-http',
        sentEvents: 0,
        filteredEvents: 1,
      }),
    ]));
    expect(runtime.channels.audit.remote.http.destinations).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'datadog-http',
        sentEvents: 0,
        filteredEvents: 1,
      }),
      expect.objectContaining({
        id: 'audit-http',
        sentEvents: 1,
        filteredEvents: 0,
      }),
    ]));
    expect(runtime.channels.default.remote.otlp.destinations[0]).toEqual(expect.objectContaining({
      id: 'audit-collector',
      sentEvents: 0,
      filteredEvents: 1,
    }));
    expect(runtime.channels.audit.remote.otlp.destinations[0]).toEqual(expect.objectContaining({
      id: 'audit-collector',
      sentEvents: 1,
      filteredEvents: 0,
    }));

    await admin.stop();
    await proxyServer.stop();
    await datadogIntake.close();
    await auditHttpIntake.close();
    await otlpIntake.close();
  }, 10_000);

  it('keeps requests fail-open while a destination is paused and lets operators resume, flush, and test it via admin controls', async () => {
    const intake = await createLogIntake([202, 202]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            ...allowInternalTarget(`${intake.url}/ingest`),
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const pauseRes = await httpRequest(
      `${adminUrl}/plugins/logging/runtime/actions/pause`,
      'POST',
      JSON.stringify({
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      }),
    );
    expect(pauseRes.statusCode).toBe(200);
    expect(JSON.parse(pauseRes.body).ok).toBe(true);

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    let pausedRuntime: Record<string, unknown> | null = null;
    await expect.poll(async () => {
      const pausedDetail = await httpRequest(`${adminUrl}/plugins/logging`);
      pausedRuntime = JSON.parse(pausedDetail.body).runtime;
      const runtime = pausedRuntime as {
        channels: {
          default: {
            remote: {
              http: {
                destinations: Array<Record<string, unknown>>;
              };
            };
          };
        };
      };
      return {
        requests: intake.requests.length,
        destination: runtime.channels.default.remote.http.destinations[0],
      };
    }).toEqual({
      requests: 0,
      destination: expect.objectContaining({
        id: 'remote-main',
        paused: true,
        queueSize: 1,
        health: 'paused',
      }),
    });
    expect(intake.requests).toHaveLength(0);

    expect((pausedRuntime as {
      channels: {
        default: {
          remote: {
            http: {
              destinations: Array<Record<string, unknown>>;
            };
          };
        };
      };
    }).channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      paused: true,
      health: 'paused',
      queueSize: 1,
    }));
    expect(pausedRuntime.deliveryHealth.channels.default).toEqual(expect.objectContaining({
      overallHealth: 'paused',
      pressure: 'saturated',
      totalQueueSize: 1,
      pressurePolicy: expect.objectContaining({
        requestPathBehavior: 'never-block',
        queueFullBehavior: 'drop-oldest',
      }),
      transports: expect.objectContaining({
        http: expect.objectContaining({
          overallHealth: 'paused',
          pressure: 'saturated',
          pausedDestinations: 1,
        }),
      }),
    }));

    const resumeRes = await httpRequest(
      `${adminUrl}/plugins/logging/runtime/actions/resume`,
      'POST',
      JSON.stringify({
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      }),
    );
    expect(resumeRes.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    const testRes = await httpRequest(
      `${adminUrl}/plugins/logging/runtime/actions/test`,
      'POST',
      JSON.stringify({
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      }),
    );
    expect(testRes.statusCode).toBe(200);
    expect(JSON.parse(testRes.body).ok).toBe(true);

    await expect.poll(() => intake.requests.length).toBe(2);
    const diagnosticPayload = JSON.parse(intake.requests[1].body);
    expect(diagnosticPayload[0]).toEqual(expect.objectContaining({
      eventType: 'aetheros.delivery.test',
      diagnostic: expect.objectContaining({
        destinationId: 'remote-main',
      }),
    }));

    const flushRes = await httpRequest(
      `${adminUrl}/plugins/logging/runtime/actions/flush`,
      'POST',
      JSON.stringify({
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      }),
    );
    expect(flushRes.statusCode).toBe(200);
    expect(JSON.parse(flushRes.body).ok).toBe(true);

    const runtimeDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(runtimeDetail.body).runtime;
    expect(runtime.channels.default.remote.http.supportedActions).toEqual(expect.arrayContaining([
      'pause',
      'resume',
      'flush',
      'replay',
      'purge',
      'test',
    ]));
    expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      paused: false,
      sentEvents: 1,
      lastTestStatus: 'success',
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);

  it('replays spooled HTTP events through the admin runtime controls after downstream recovery', async () => {
    const intake = await createLogIntake([503, 202]);
    const spilloverPath = createTempDir();
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            ...allowInternalTarget(`${intake.url}/ingest`),
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 60_000,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
        spillover: {
          enabled: true,
          path: spilloverPath,
          maxItems: 10,
          maxBytes: 1_000_000,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    try {
      const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
      const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

      const response = await httpRequest(`${proxyUrl}/health`);
      expect(response.statusCode).toBe(200);

      await expect.poll(async () => {
        const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
        return JSON.parse(pluginDetail.body).runtime.channels.default.remote.http.destinations[0].spillover.storedItems;
      }).toBe(1);

      const runtimeBeforeReplay = JSON.parse((await httpRequest(`${adminUrl}/plugins/logging`)).body).runtime;
      expect(runtimeBeforeReplay.channels.default.remote.summary).toEqual(expect.objectContaining({
        totalSpooledItems: 1,
        pressurePolicy: expect.objectContaining({
          queueFullBehavior: 'spill-then-drop',
        }),
      }));
      expect(runtimeBeforeReplay.spilloverOperations).toEqual(expect.objectContaining({
        summary: expect.objectContaining({
          status: 'backlogged',
          totalSpooledItems: 1,
          backloggedDestinations: 1,
        }),
        channels: expect.objectContaining({
          default: expect.objectContaining({
            transports: expect.objectContaining({
              http: expect.objectContaining({
                destinations: expect.arrayContaining([
                  expect.objectContaining({
                    id: 'remote-main',
                    status: 'backlogged',
                    spillover: expect.objectContaining({
                      scope: expect.objectContaining({
                        channel: 'default',
                        transport: 'http',
                        destinationId: 'remote-main',
                      }),
                      oldestStoredAt: expect.any(String),
                      purgeOnStartup: false,
                    }),
                  }),
                ]),
              }),
            }),
          }),
        }),
      }));
      expect(runtimeBeforeReplay.channels.default.remote.http.supportedActions).toEqual(expect.arrayContaining([
        'pause',
        'resume',
        'flush',
        'replay',
        'purge',
        'test',
      ]));

      const rejectedPurgeRes = await httpRequest(
        `${adminUrl}/plugins/logging/runtime/actions/purge`,
        'POST',
        JSON.stringify({
          channel: 'default',
          transport: 'http',
          destinationId: 'remote-main',
        }),
      );
      expect(rejectedPurgeRes.statusCode).toBe(400);
      expect(JSON.parse(rejectedPurgeRes.body).error).toContain('confirmPurge=true');

      const replayRes = await httpRequest(
        `${adminUrl}/plugins/logging/runtime/actions/replay`,
        'POST',
        JSON.stringify({
          channel: 'default',
          transport: 'http',
          destinationId: 'remote-main',
        }),
      );
      expect(replayRes.statusCode).toBe(200);
      expect(JSON.parse(replayRes.body).ok).toBe(true);

      await expect.poll(() => intake.requests.length).toBe(2);

      const runtimeAfterReplay = JSON.parse((await httpRequest(`${adminUrl}/plugins/logging`)).body).runtime;
      expect(runtimeAfterReplay.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
        id: 'remote-main',
        sentEvents: 1,
        spillover: expect.objectContaining({
          storedItems: 0,
          replayedEvents: 1,
        }),
      }));
      expect(runtimeAfterReplay.spilloverOperations.summary).toEqual(expect.objectContaining({
        status: 'idle',
        totalSpooledItems: 0,
      }));
    } finally {
      await admin.stop();
      await proxyServer.stop();
      await intake.close();
      fs.rmSync(spilloverPath, { recursive: true, force: true });
    }
  }, 10_000);

  it('ships buffered-http sink events with a custom vendor profile and supports admin sink controls', async () => {
    const intake = await createLogIntake([202, 202]);
    registerLoggingVendorProfile({
      type: 'splunk-hec-custom',
      buildPayload({ event, config }) {
        return {
          event: event.shaped,
          source: typeof config.source === 'string' ? config.source : 'aetheros',
        };
      },
    });

    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        stdout: { enabled: false },
        sinks: [
          {
            id: 'splunk-main',
            type: 'buffered-http',
            profile: 'splunk-hec-custom',
            config: {
              ...allowInternalTarget(`${intake.url}/services/collector/event`),
              profileConfig: {
                source: 'orders-api',
              },
            },
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const pauseRes = await httpRequest(
      `${adminUrl}/plugins/logging/runtime/actions/pause`,
      'POST',
      JSON.stringify({
        channel: 'default',
        sinkId: 'splunk-main',
      }),
    );
    expect(pauseRes.statusCode).toBe(200);
    expect(JSON.parse(pauseRes.body).ok).toBe(true);

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    let pausedRuntime: Record<string, unknown> | null = null;
    await expect.poll(async () => {
      const pausedDetail = await httpRequest(`${adminUrl}/plugins/logging`);
      pausedRuntime = JSON.parse(pausedDetail.body).runtime;
      const runtime = pausedRuntime as {
        channels: {
          default: {
            remote: {
              sinks: Array<Record<string, unknown>>;
            };
          };
        };
      };
      return {
        requests: intake.requests.length,
        sink: runtime.channels.default.remote.sinks[0],
      };
    }).toEqual({
      requests: 0,
      sink: expect.objectContaining({
        id: 'splunk-main',
        destinations: [expect.objectContaining({
          id: 'splunk-main',
          paused: true,
          queueSize: 1,
          health: 'paused',
        })],
      }),
    });
    expect(intake.requests).toHaveLength(0);

    expect((pausedRuntime as {
      sinkRegistry: { builtIn: string[] };
      vendorProfileRegistry: { custom: string[] };
      channels: {
        default: {
          remote: {
            sinks: Array<Record<string, unknown>>;
          };
        };
      };
    }).sinkRegistry.builtIn).toContain('buffered-http');
    expect((pausedRuntime as {
      sinkRegistry: { builtIn: string[] };
      vendorProfileRegistry: { custom: string[] };
    }).vendorProfileRegistry.custom).toContain('splunk-hec-custom');
    expect((pausedRuntime as {
      channels: {
        default: {
          remote: {
            sinks: Array<Record<string, unknown>>;
          };
        };
      };
    }).channels.default.remote.sinks[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      type: 'buffered-http',
      profile: 'splunk-hec-custom',
      destinations: [expect.objectContaining({
        id: 'splunk-main',
        paused: true,
        queueSize: 1,
        health: 'paused',
      })],
    }));

    const resumeRes = await httpRequest(
      `${adminUrl}/plugins/logging/runtime/actions/resume`,
      'POST',
      JSON.stringify({
        channel: 'default',
        sinkId: 'splunk-main',
      }),
    );
    expect(resumeRes.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    const payload = JSON.parse(intake.requests[0].body);
    expect(payload[0]).toEqual({
      event: expect.objectContaining({
        eventType: 'http.response',
        path: '/health',
      }),
      source: 'orders-api',
    });

    const testRes = await httpRequest(
      `${adminUrl}/plugins/logging/runtime/actions/test`,
      'POST',
      JSON.stringify({
        channel: 'default',
        sinkId: 'splunk-main',
      }),
    );
    expect(testRes.statusCode).toBe(200);
    expect(JSON.parse(testRes.body).ok).toBe(true);

    await expect.poll(() => intake.requests.length).toBe(2);
    const diagnosticPayload = JSON.parse(intake.requests[1].body);
    expect(diagnosticPayload[0]).toEqual({
      event: expect.objectContaining({
        eventType: 'aetheros.delivery.test',
      }),
      source: 'orders-api',
    });

    const runtimeDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(runtimeDetail.body).runtime;
    expect(runtime.channels.default.remote.sinks[0].supportedActions).toEqual(expect.arrayContaining([
      'pause',
      'resume',
      'flush',
      'replay',
      'purge',
      'test',
    ]));
    expect(runtime.channels.default.remote.sinks[0].destinations[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      paused: false,
      sentEvents: 1,
      lastTestStatus: 'success',
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
    unregisterLoggingVendorProfile('splunk-hec-custom');
  }, 10_000);

  it('ships audit events over OTLP/HTTP JSON and exposes audit runtime state', async () => {
    const intake = await createLogIntake([200]);
    const registry = new PluginRegistry();
    registry.register(createLoggingPlugin());
    await registry.updateConfig('logging', {
      outputs: {
        stdout: { enabled: false },
      },
      audit: {
        enabled: true,
        outputs: {
          otlp: [
            {
              id: 'audit-collector',
              ...allowInternalTarget(`${intake.url}/v1/logs`),
              resourceAttributes: {
                'log.stream': 'audit',
              },
            },
          ],
        },
        capture: {
          response: {
            enabled: true,
            headers: false,
            body: false,
          },
        },
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
        retry: {
          maxAttempts: 1,
          initialDelayMs: 1,
          maxDelayMs: 1,
        },
      },
    });

    const proxyServer = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: backend.url },
      logger,
      registry,
    });
    await proxyServer.start();

    const admin = new AdminServer({ registry, port: 0, host: '127.0.0.1', logger });
    await admin.start();

    const proxyUrl = `http://127.0.0.1:${proxyServer.address!.port}`;
    const adminUrl = `http://127.0.0.1:${admin.address!.port}`;

    const response = await httpRequest(`${proxyUrl}/health`);
    expect(response.statusCode).toBe(200);

    await expect.poll(() => intake.requests.length).toBe(1);

    const payload = JSON.parse(intake.requests[0].body);
    const logRecord = payload.resourceLogs[0].scopeLogs[0].logRecords[0];
    expect(logRecord.attributes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: 'aetheros.channel',
        value: { stringValue: 'audit' },
      }),
      expect.objectContaining({
        key: 'aetheros.event_type',
        value: { stringValue: 'http.response' },
      }),
    ]));

    const pluginDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(pluginDetail.body).runtime;
    expect(runtime.channels.audit.remote.otlp.destinations[0]).toEqual(expect.objectContaining({
      id: 'audit-collector',
      sentEvents: 1,
      health: 'healthy',
    }));

    await admin.stop();
    await proxyServer.stop();
    await intake.close();
  }, 10_000);
});
