import { afterEach, describe, expect, it, vi } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import pino from 'pino';
import type { Logger } from 'pino';
import { AdminServer } from '../../src/admin/server.js';
import type { AetherosConfig } from '../../src/config/schema.js';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../../src/plugins/registry.js';

interface CapturedHeartbeat {
  path: string;
  payload: unknown;
}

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

async function startHeartbeatCaptureServer(requests: CapturedHeartbeat[]): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      requests.push({
        path: req.url ?? '/',
        payload: JSON.parse(body),
      });
      res.writeHead(204);
      res.end();
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  return server;
}

async function stopHttpServer(server: http.Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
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
  await stopHttpServer(server);
  return port;
}

async function waitForCondition(assertion: () => boolean, timeoutMs = 1000): Promise<void> {
  const startedAt = Date.now();

  while (!assertion()) {
    if (Date.now() - startedAt >= timeoutMs) {
      throw new Error(`Condition not met within ${timeoutMs} ms`);
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function createMockLogger(): Logger & {
  info: ReturnType<typeof vi.fn>;
  warn: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
  child: ReturnType<typeof vi.fn>;
} {
  const logger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: vi.fn(),
  };
  logger.child.mockReturnValue(logger);
  return logger as unknown as Logger & {
    info: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    child: ReturnType<typeof vi.fn>;
  };
}

describe('admin hub heartbeat registration', () => {
  let admin: AdminServer | null = null;
  let hubServer: http.Server | null = null;

  afterEach(async () => {
    await admin?.stop().catch(() => undefined);
    admin = null;

    if (hubServer) {
      await stopHttpServer(hubServer).catch(() => undefined);
      hubServer = null;
    }
  });

  it('registers the instance on startup and repeats heartbeats until shutdown', async () => {
    const requests: CapturedHeartbeat[] = [];
    hubServer = await startHeartbeatCaptureServer(requests);
    const hubAddress = hubServer.address() as AddressInfo;
    const registry = await createRegistry();
    const logger = pino({ level: 'silent' });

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
            url: `http://127.0.0.1:${hubAddress.port}/hub`,
            heartbeatIntervalMs: 50,
          },
        },
      },
    });
    await admin.start();

    await waitForCondition(() => requests.length >= 2);

    const adminPort = admin.address?.port;
    expect(adminPort).toBeTypeOf('number');
    expect(requests.every((request) => request.path === '/hub/register')).toBe(true);

    const firstHeartbeat = requests[0]?.payload as Record<string, unknown>;
    const secondHeartbeat = requests[1]?.payload as Record<string, unknown>;

    expect(firstHeartbeat).toMatchObject({
      instanceId: expect.any(String),
      adminUrl: `http://localhost:${adminPort}`,
      version: '1.0.0',
      startedAt: expect.any(String),
      heartbeatIntervalMs: 50,
    });
    expect(firstHeartbeat.configVersion === undefined || typeof firstHeartbeat.configVersion === 'string').toBe(true);
    expect(secondHeartbeat).toEqual(firstHeartbeat);

    await admin.stop();
    admin = null;

    const settledCount = requests.length;
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(requests).toHaveLength(settledCount);
  });

  it('warns on heartbeat failures without crashing the admin server', async () => {
    const registry = await createRegistry();
    const logger = createMockLogger();
    const unusedPort = await reserveUnusedPort();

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
            url: `http://127.0.0.1:${unusedPort}`,
            heartbeatIntervalMs: 50,
          },
        },
      },
    });
    await admin.start();

    await waitForCondition(() => logger.warn.mock.calls.length > 0);

    const health = await admin.fastify.inject({
      method: 'GET',
      url: '/health',
    });

    expect(health.statusCode).toBe(200);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        adminUrl: `http://localhost:${admin.address?.port}`,
        hubUrl: `http://127.0.0.1:${unusedPort}/register`,
        instanceId: expect.any(String),
      }),
      'Admin hub heartbeat failed',
    );
  });
});
