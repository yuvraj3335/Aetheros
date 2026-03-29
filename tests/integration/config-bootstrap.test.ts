import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import pino from 'pino';
import { PlugCoreServer } from '../../src/core/server.js';
import { createTestBackend, type TestBackend } from '../fixtures/test-backend.js';

function httpRequest(
  url: string,
  method = 'GET',
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method,
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        statusCode: res.statusCode ?? 0,
        headers: res.headers,
        body: Buffer.concat(chunks).toString(),
      }));
    });

    req.on('error', reject);
    req.end();
  });
}

describe('bootstrap server from config', () => {
  let backend: TestBackend;
  const logger = pino({ level: 'silent' });
  const tempFiles: string[] = [];

  beforeAll(async () => {
    backend = await createTestBackend();
  });

  afterAll(async () => {
    await backend.close();
    for (const file of tempFiles) {
      fs.rmSync(file, { force: true });
    }
  });

  afterEach(() => {
    delete process.env.PLUGCORE_TARGET;
    delete process.env.PLUGCORE_PRESET;
    delete process.env.PLUGCORE_SCHEMA_PROFILE;
    delete process.env.PLUGCORE_ADMIN_PORT;
    tempFiles.splice(0, tempFiles.length).forEach((file) => fs.rmSync(file, { force: true }));
  });

  it('creates a server from config and exposes the parsed config', () => {
    const configPath = writeConfig(`
proxy:
  target: '${backend.url}'
server:
  port: 0
  host: '127.0.0.1'
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'
`);

    const server = PlugCoreServer.fromConfig(configPath, { logger });
    expect(server.getConfig()).toMatchObject({
      proxy: { target: backend.url },
      server: { host: '127.0.0.1' },
      plugins: {
        logging: {
          enabled: true,
          priority: 90,
        },
      },
    });
  });

  it('starts from config and proxies requests', async () => {
    const configPath = writeConfig(`
proxy:
  target: '${backend.url}'
server:
  port: 0
  host: '127.0.0.1'
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'
`);

    const server = PlugCoreServer.fromConfig(configPath, { logger, port: 0, host: '127.0.0.1' });
    await server.start();

    const res = await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
    await server.stop();

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).status).toBe('ok');
  });

  it('applies proxy overrides when bootstrapping from config', async () => {
    const overrideBackend = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'override' }));
    });
    await new Promise<void>((resolve) => overrideBackend.listen(0, '127.0.0.1', () => resolve()));
    const overrideAddress = overrideBackend.address();
    if (!overrideAddress || typeof overrideAddress === 'string') {
      throw new Error('Failed to start override backend');
    }

    const configPath = writeConfig(`
proxy:
  target: '${backend.url}'
server:
  port: 0
  host: '127.0.0.1'
`);

    const server = PlugCoreServer.fromConfig(configPath, {
      logger,
      port: 0,
      host: '127.0.0.1',
      proxy: {
        target: `http://127.0.0.1:${overrideAddress.port}`,
      },
    });

    try {
      await server.start();
      const res = await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual({ status: 'override' });
    } finally {
      await server.stop().catch(() => undefined);
      await new Promise<void>((resolve, reject) => {
        overrideBackend.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('applies config defaults when sections are omitted', () => {
    const configPath = writeConfig(`
proxy:
  target: '${backend.url}'
`);

    const server = PlugCoreServer.fromConfig(configPath, { logger });
    expect(server.getConfig()).toMatchObject({
      server: {
        port: 3000,
        host: '0.0.0.0',
        trustProxy: false,
        bufferRequestBody: false,
        maxRequestBodyBytes: 1048576,
      },
      admin: {
        port: 9090,
        enabled: true,
      },
      rules: [],
    });
  });

  it('starts from env-only config without a YAML file', async () => {
    process.env.PLUGCORE_TARGET = backend.url;
    process.env.PLUGCORE_PRESET = 'service';
    process.env.PLUGCORE_SCHEMA_PROFILE = 'ecs';
    process.env.PLUGCORE_ADMIN_PORT = '9191';

    const server = PlugCoreServer.fromConfig(undefined, { logger, port: 0, host: '127.0.0.1' });
    await server.start();

    const res = await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
    await server.stop();

    expect(res.statusCode).toBe(200);
    expect(server.getConfig()).toMatchObject({
      proxy: { target: backend.url },
      admin: { port: 9191, enabled: true },
      plugins: {
        logging: {
          config: {
            preset: 'service',
            schemaProfile: 'ecs',
          },
        },
      },
    });
  });

  it('registers the configured logging plugin and applies its config on start', async () => {
    const configPath = writeConfig(`
proxy:
  target: '${backend.url}'
server:
  port: 0
  host: '127.0.0.1'
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'dev'
      capture:
        request:
          enabled: true
          headers: true
`);

    const server = PlugCoreServer.fromConfig(configPath, { logger, port: 0, host: '127.0.0.1' });

    expect(server.getRegistry().getAll().map((plugin) => plugin.metadata.name)).toEqual(['logging']);

    await server.start();
    expect(server.getRegistry().getConfig('logging')).toMatchObject({
      preset: 'dev',
      capture: {
        request: {
          enabled: true,
          headers: true,
        },
      },
    });
    await server.stop();
  });

  it('throws on invalid config', () => {
    const configPath = writeConfig(`
server:
  port: bad
`);

    expect(() => PlugCoreServer.fromConfig(configPath, { logger })).toThrow('Invalid configuration');
  });

  function writeConfig(yaml: string): string {
    const filePath = path.join(os.tmpdir(), `plugcore-bootstrap-${Date.now()}-${Math.random()}.yaml`);
    fs.writeFileSync(filePath, yaml.trimStart());
    tempFiles.push(filePath);
    return filePath;
  }
});
