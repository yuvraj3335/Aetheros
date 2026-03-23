import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import pino from 'pino';
import { PlugCoreServer } from '../../src/core/server.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { AdminServer } from '../../src/admin/server.js';
import {
  createLoggingPlugin,
  registerLoggingVendorProfile,
  unregisterLoggingVendorProfile,
} from '../../src/plugins/logging.plugin.js';
import { createTestBackend, TestBackend } from '../fixtures/test-backend.js';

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
            url: `${intake.url}/ingest`,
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

    const proxyServer = new PlugCoreServer({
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
  });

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
            url: `${intake.url}/api/v2/logs`,
            datadog: {
              apiKey: 'dd-test-key',
              source: 'plugcore',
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

    const proxyServer = new PlugCoreServer({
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
      ddsource: 'plugcore',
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
  });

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
            url: `${intake.url}/ingest`,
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

    const proxyServer = new PlugCoreServer({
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
  });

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
            url: `${intake.url}/ingest`,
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

    const proxyServer = new PlugCoreServer({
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

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(intake.requests).toHaveLength(0);

    const pausedDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const pausedRuntime = JSON.parse(pausedDetail.body).runtime;
    expect(pausedRuntime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      paused: true,
      health: 'paused',
      queueSize: 1,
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
      eventType: 'plugcore.delivery.test',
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
  });

  it('ships buffered-http sink events with a custom vendor profile and supports admin sink controls', async () => {
    const intake = await createLogIntake([202, 202]);
    registerLoggingVendorProfile({
      type: 'splunk-hec',
      buildPayload({ event, config }) {
        return {
          event: event.shaped,
          source: typeof config.source === 'string' ? config.source : 'plugcore',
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
            profile: 'splunk-hec',
            config: {
              url: `${intake.url}/services/collector/event`,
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

    const proxyServer = new PlugCoreServer({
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

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(intake.requests).toHaveLength(0);

    const pausedDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const pausedRuntime = JSON.parse(pausedDetail.body).runtime;
    expect(pausedRuntime.sinkRegistry.builtIn).toContain('buffered-http');
    expect(pausedRuntime.vendorProfileRegistry.custom).toContain('splunk-hec');
    expect(pausedRuntime.channels.default.remote.sinks[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      type: 'buffered-http',
      profile: 'splunk-hec',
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
        eventType: 'plugcore.delivery.test',
      }),
      source: 'orders-api',
    });

    const runtimeDetail = await httpRequest(`${adminUrl}/plugins/logging`);
    const runtime = JSON.parse(runtimeDetail.body).runtime;
    expect(runtime.channels.default.remote.sinks[0].supportedActions).toEqual(expect.arrayContaining([
      'pause',
      'resume',
      'flush',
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
    unregisterLoggingVendorProfile('splunk-hec');
  });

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
              url: `${intake.url}/v1/logs`,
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

    const proxyServer = new PlugCoreServer({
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
        key: 'plugcore.channel',
        value: { stringValue: 'audit' },
      }),
      expect.objectContaining({
        key: 'plugcore.event_type',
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
  });
});
