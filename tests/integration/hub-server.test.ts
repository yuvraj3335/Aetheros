import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import pino from 'pino';
import { AdminServer } from '../../src/admin/server.js';
import { HubServer } from '../../src/hub/server.js';
import type { AetherosConfig } from '../../src/config/schema.js';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../../src/plugins/registry.js';

function createBaseConfig(): AetherosConfig {
  return {
    server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [],
  };
}

async function createRegistry(): Promise<PluginRegistry> {
  const registry = new PluginRegistry();
  registry.register(createLoggingPlugin());
  await registry.updateConfig('logging', { preset: 'service' });
  return registry;
}

async function reserveUnusedPort(): Promise<number> {
  const server = http.createServer((_req, res) => {
    res.writeHead(204);
    res.end();
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const port = (server.address() as AddressInfo).port;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
  return port;
}

async function waitForCondition(
  assertion: () => boolean | Promise<boolean>,
  timeoutMs = 1000,
): Promise<void> {
  const startedAt = Date.now();

  while (!(await assertion())) {
    if (Date.now() - startedAt >= timeoutMs) {
      throw new Error(`Condition not met within ${timeoutMs} ms`);
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('hub server', () => {
  let admin: AdminServer | null = null;
  let hub: HubServer | null = null;

  afterEach(async () => {
    await admin?.stop().catch(() => undefined);
    admin = null;
    await hub?.stop().catch(() => undefined);
    hub = null;
  });

  it('lists active instances with live health and config version details', async () => {
    const logger = pino({ level: 'silent' });
    const registry = await createRegistry();

    hub = new HubServer({
      host: '127.0.0.1',
      port: 0,
      logger,
    });
    await hub.start();

    const hubPort = hub.address?.port;
    expect(hubPort).toBeTypeOf('number');

    admin = new AdminServer({
      host: '127.0.0.1',
      port: 0,
      logger,
      registry,
      config: {
        ...createBaseConfig(),
        admin: {
          port: 0,
          enabled: true,
          hub: {
            url: `http://127.0.0.1:${hubPort}/hub`,
            heartbeatIntervalMs: 50,
          },
        },
      },
    });
    await admin.start();

    await waitForCondition(async () => {
      const response = await hub!.fastify.inject({
        method: 'GET',
        url: '/hub/instances',
      });
      const body = response.json() as { instances?: Array<Record<string, unknown>> };
      return Array.isArray(body.instances) && body.instances.length === 1;
    });

    const listResponse = await hub.fastify.inject({
      method: 'GET',
      url: '/hub/instances',
    });
    expect(listResponse.statusCode).toBe(200);
    const listBody = listResponse.json() as {
      instances: Array<{
        instanceId: string;
        instanceName: string;
        adminUrl: string;
        version: string;
        heartbeatIntervalMs: number;
        configVersion: string | null;
        health: {
          ok: boolean;
          status: string;
          plugins: number | null;
          upstreamReachable: boolean | null;
          uptime: number | null;
        };
      }>;
    };

    expect(listBody.instances).toHaveLength(1);
    const [instance] = listBody.instances;
    expect(instance).toMatchObject({
      adminUrl: `http://localhost:${admin.address?.port}`,
      instanceName: `localhost:${admin.address?.port}`,
      version: '1.0.0',
      heartbeatIntervalMs: 50,
      health: {
        ok: true,
        status: 'ok',
        plugins: 1,
        upstreamReachable: null,
      },
    });
    expect(instance.health.uptime).toBeTypeOf('number');
    expect(instance.configVersion === null || typeof instance.configVersion === 'string').toBe(true);

    const detailResponse = await hub.fastify.inject({
      method: 'GET',
      url: `/hub/instances/${encodeURIComponent(instance.instanceId)}/health`,
    });
    expect(detailResponse.statusCode).toBe(200);
    expect(detailResponse.json()).toMatchObject({
      instance: {
        instanceId: instance.instanceId,
        configVersion: instance.configVersion,
      },
      health: {
        ok: true,
        status: 'ok',
        plugins: 1,
        upstreamReachable: null,
      },
    });
  });

  it('expires instances after twice the advertised heartbeat interval', async () => {
    hub = new HubServer({
      host: '127.0.0.1',
      port: 0,
      logger: pino({ level: 'silent' }),
    });
    await hub.start();

    const registerResponse = await hub.fastify.inject({
      method: 'POST',
      url: '/hub/register',
      headers: {
        'content-type': 'application/json',
      },
      payload: {
        instanceId: 'stale-instance',
        adminUrl: 'http://127.0.0.1:19090',
        version: '1.0.0',
        startedAt: '2026-04-12T10:00:00.000Z',
        heartbeatIntervalMs: 50,
        configVersion: 'logging-cfg-1',
      },
    });
    expect(registerResponse.statusCode).toBe(204);

    const immediateList = await hub.fastify.inject({
      method: 'GET',
      url: '/hub/instances',
    });
    expect((immediateList.json() as { instances: unknown[] }).instances).toHaveLength(1);

    await new Promise((resolve) => setTimeout(resolve, 120));

    const expiredList = await hub.fastify.inject({
      method: 'GET',
      url: '/hub/instances',
    });
    expect((expiredList.json() as { instances: unknown[] }).instances).toHaveLength(0);
  });

  it('returns an unavailable proxied health summary when a registered instance cannot be reached', async () => {
    const unusedPort = await reserveUnusedPort();

    hub = new HubServer({
      host: '127.0.0.1',
      port: 0,
      logger: pino({ level: 'silent' }),
    });
    await hub.start();

    await hub.fastify.inject({
      method: 'POST',
      url: '/hub/register',
      headers: {
        'content-type': 'application/json',
      },
      payload: {
        instanceId: 'offline-instance',
        adminUrl: `http://127.0.0.1:${unusedPort}`,
        version: '1.0.0',
        startedAt: '2026-04-12T10:00:00.000Z',
        heartbeatIntervalMs: 1000,
      },
    });

    const response = await hub.fastify.inject({
      method: 'GET',
      url: '/hub/instances/offline-instance/health',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      instance: {
        instanceId: 'offline-instance',
      },
      health: {
        ok: false,
        status: 'unavailable',
        uptime: null,
        plugins: null,
        upstreamReachable: null,
        error: expect.stringContaining('Failed to connect to admin API'),
      },
    });
  });

  it('pushes logging config to registered instances and returns a per-instance result summary', async () => {
    const logger = pino({ level: 'silent' });
    const registry = await createRegistry();

    hub = new HubServer({
      host: '127.0.0.1',
      port: 0,
      logger,
    });
    await hub.start();

    const hubPort = hub.address?.port;
    expect(hubPort).toBeTypeOf('number');

    admin = new AdminServer({
      host: '127.0.0.1',
      port: 0,
      logger,
      registry,
      config: {
        ...createBaseConfig(),
        admin: {
          port: 0,
          enabled: true,
          hub: {
            url: `http://127.0.0.1:${hubPort}/hub`,
            heartbeatIntervalMs: 50,
          },
        },
      },
    });
    await admin.start();

    let liveInstance: {
      instanceId: string;
      adminUrl: string;
      configVersion: string | null;
    } | null = null;
    await waitForCondition(async () => {
      const response = await hub!.fastify.inject({
        method: 'GET',
        url: '/hub/instances',
      });
      const body = response.json() as {
        instances?: Array<{
          instanceId: string;
          adminUrl: string;
          configVersion: string | null;
        }>;
      };
      liveInstance = body.instances?.[0] ?? null;
      return liveInstance != null;
    });
    expect(liveInstance).not.toBeNull();

    const unusedPort = await reserveUnusedPort();
    await hub.fastify.inject({
      method: 'POST',
      url: '/hub/register',
      headers: {
        'content-type': 'application/json',
      },
      payload: {
        instanceId: 'offline-instance',
        adminUrl: `http://127.0.0.1:${unusedPort}`,
        version: '1.0.0',
        startedAt: '2026-04-12T10:00:00.000Z',
        heartbeatIntervalMs: 1000,
      },
    });

    const pushResponse = await hub.fastify.inject({
      method: 'POST',
      url: '/hub/push-config',
      headers: {
        'content-type': 'application/json',
      },
      payload: {
        format: 'json',
        content: JSON.stringify({
          preset: 'service',
          level: 'warn',
          outputs: {
            http: [],
          },
        }, null, 2),
        actor: 'operator-ui',
        changeSummary: 'Promote warn-level fleet draft',
      },
    });
    expect(pushResponse.statusCode).toBe(200);
    const pushBody = pushResponse.json() as {
      summary: {
        total: number;
        succeeded: number;
        failed: number;
      };
      results: Array<{
        instanceId: string;
        url: string;
        status: 'ok' | 'error';
        revisionId: string | null;
        error?: string;
      }>;
    };

    expect(pushBody.summary).toEqual({
      total: 2,
      succeeded: 1,
      failed: 1,
    });

    const successfulResult = pushBody.results.find((result) => result.instanceId === liveInstance!.instanceId);
    const failedResult = pushBody.results.find((result) => result.instanceId === 'offline-instance');

    expect(successfulResult).toMatchObject({
      url: liveInstance!.adminUrl,
      status: 'ok',
      revisionId: expect.any(String),
    });
    expect(failedResult).toMatchObject({
      url: `http://127.0.0.1:${unusedPort}`,
      status: 'error',
      revisionId: null,
      error: expect.stringContaining('Failed to connect to admin API'),
    });

    expect(registry.getConfig('logging')).toMatchObject({
      preset: 'service',
      level: 'warn',
    });

    const refreshedList = await hub.fastify.inject({
      method: 'GET',
      url: '/hub/instances',
    });
    const refreshedBody = refreshedList.json() as {
      instances: Array<{
        instanceId: string;
        configVersion: string | null;
      }>;
    };
    expect(refreshedBody.instances.find((instance) => instance.instanceId === liveInstance!.instanceId)?.configVersion)
      .toBe(successfulResult?.revisionId ?? null);
  });
});
