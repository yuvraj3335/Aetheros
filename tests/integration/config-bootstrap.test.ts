import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import pino from 'pino';
import { loadConfig } from '../../src/config/loader.js';
import { AetherosServer } from '../../src/core/server.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createNoopPlugin } from '../fixtures/noop-plugin.js';
import { createTestBackend, type TestBackend } from '../fixtures/test-backend.js';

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
        statusCode: res.statusCode ?? 0,
        headers: res.headers,
        body: Buffer.concat(chunks).toString(),
      }));
    });

    req.on('error', reject);
    if (body) {
      req.write(body);
    }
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
    delete process.env.AETHEROS_TARGET;
    delete process.env.AETHEROS_PRESET;
    delete process.env.AETHEROS_SCHEMA_PROFILE;
    delete process.env.AETHEROS_ADMIN_PORT;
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

    const server = AetherosServer.fromConfig(configPath, { logger });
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

    const server = AetherosServer.fromConfig(configPath, { logger, port: 0, host: '127.0.0.1' });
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

    const server = AetherosServer.fromConfig(configPath, {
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

  it('applies proxy overrides when bootstrapping from a config object', async () => {
    const overrideBackend = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'override-object' }));
    });
    await new Promise<void>((resolve) => overrideBackend.listen(0, '127.0.0.1', () => resolve()));
    const overrideAddress = overrideBackend.address();
    if (!overrideAddress || typeof overrideAddress === 'string') {
      throw new Error('Failed to start override backend');
    }

    const server = AetherosServer.fromConfigObject({
      server: {
        port: 0,
        host: '127.0.0.1',
        trustProxy: false,
        bufferRequestBody: false,
        maxRequestBodyBytes: 1048576,
      },
      proxy: {
        target: backend.url,
        timeout: 30000,
        changeOrigin: true,
        xfwd: true,
      },
      admin: {
        port: 9090,
        host: '127.0.0.1',
        enabled: true,
      },
      plugins: {},
      rules: [],
    }, {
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
      expect(JSON.parse(res.body)).toEqual({ status: 'override-object' });
    } finally {
      await server.stop().catch(() => undefined);
      await new Promise<void>((resolve, reject) => {
        overrideBackend.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('applies request buffering overrides when bootstrapping from a config object', async () => {
    const server = AetherosServer.fromConfigObject({
      server: {
        port: 0,
        host: '127.0.0.1',
        trustProxy: false,
        bufferRequestBody: false,
        maxRequestBodyBytes: 1048576,
      },
      proxy: {
        target: backend.url,
        timeout: 30000,
        changeOrigin: true,
        xfwd: true,
      },
      admin: {
        port: 9090,
        enabled: true,
      },
      plugins: {},
      rules: [],
    }, {
      logger,
      port: 0,
      host: '127.0.0.1',
      bufferRequestBody: true,
      maxRequestBodyBytes: 16,
    });

    await server.start();

    try {
      const res = await httpRequest(
        `http://127.0.0.1:${server.address!.port}/echo`,
        'POST',
        '{"too":"large-payload"}',
      );

      expect(res.statusCode).toBe(413);
      expect(JSON.parse(res.body)).toEqual({
        error: 'Payload Too Large',
        message: 'Buffered request body exceeded the configured limit of 16 bytes',
      });
    } finally {
      await server.stop();
    }
  });

  it('applies trustProxy overrides when bootstrapping from a config object', async () => {
    let observedClientIp: string | undefined;
    const registry = new PluginRegistry();
    registry.register(createNoopPlugin('client-ip-capture', 50, {
      async onRequest(ctx) {
        observedClientIp = ctx.request.clientIp;
      },
    }));

    const config = loadConfig();
    config.proxy.target = backend.url;

    const server = AetherosServer.fromConfigObject(config, {
      logger,
      registry,
      port: 0,
      host: '127.0.0.1',
      trustProxy: true,
    });

    try {
      await server.start();

      const res = await httpRequest(
        `http://127.0.0.1:${server.address!.port}/health`,
        'GET',
        undefined,
        { 'x-forwarded-for': '203.0.113.9, 198.51.100.1' },
      );

      expect(res.statusCode).toBe(200);
      expect(observedClientIp).toBe('203.0.113.9');
    } finally {
      await server.stop();
    }
  });

  it('applies config defaults when sections are omitted', () => {
    const configPath = writeConfig(`
proxy:
  target: '${backend.url}'
`);

    const server = AetherosServer.fromConfig(configPath, { logger });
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
    process.env.AETHEROS_TARGET = backend.url;
    process.env.AETHEROS_PRESET = 'service';
    process.env.AETHEROS_SCHEMA_PROFILE = 'ecs';
    process.env.AETHEROS_ADMIN_PORT = '9191';

    const server = AetherosServer.fromConfig(undefined, { logger, port: 0, host: '127.0.0.1' });
    await server.start();

    const res = await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
    await server.stop();

    expect(res.statusCode).toBe(200);
    expect(server.getConfig()).toMatchObject({
      proxy: { target: backend.url },
      admin: { port: 9191, host: '127.0.0.1', enabled: true },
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

  it('applies fromConfigObject runtime overrides for proxy, buffering, and rules', async () => {
    const overrideBackend = http.createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'override', url: req.url }));
    });
    await new Promise<void>((resolve) => overrideBackend.listen(0, '127.0.0.1', () => resolve()));
    const overrideAddress = overrideBackend.address();
    if (!overrideAddress || typeof overrideAddress === 'string') {
      throw new Error('Failed to start override backend');
    }

    const config = loadConfig();
    config.proxy.target = backend.url;
    const overrideRules = [
      {
        id: 'override-rule',
        plugin: 'logging' as const,
        match: { path: '/never' },
        enabled: false,
      },
    ];

    const server = AetherosServer.fromConfigObject(config, {
      logger,
      port: 0,
      host: '127.0.0.1',
      bufferRequestBody: true,
      maxRequestBodyBytes: 16,
      proxy: {
        target: `http://127.0.0.1:${overrideAddress.port}`,
      },
      rules: overrideRules,
    });

    try {
      await server.start();

      const overrideRes = await httpRequest(`http://127.0.0.1:${server.address!.port}/health`);
      expect(overrideRes.statusCode).toBe(200);
      expect(JSON.parse(overrideRes.body)).toEqual({ status: 'override', url: '/health' });

      const oversizedRes = await new Promise<{ statusCode: number; body: string }>((resolve, reject) => {
        const req = http.request({
          hostname: '127.0.0.1',
          port: server.address!.port,
          path: '/echo',
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': String(Buffer.byteLength('{"too":"large-payload"}')),
          },
        }, (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => resolve({
            statusCode: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString(),
          }));
        });

        req.on('error', reject);
        req.write('{"too":"large-payload"}');
        req.end();
      });

      expect(oversizedRes.statusCode).toBe(413);
      expect(JSON.parse(oversizedRes.body)).toEqual({
        error: 'Payload Too Large',
        message: 'Buffered request body exceeded the configured limit of 16 bytes',
      });
      expect(server.getRules()).toEqual(overrideRules);
    } finally {
      await server.stop().catch(() => undefined);
      await new Promise<void>((resolve, reject) => {
        overrideBackend.close((error) => (error ? reject(error) : resolve()));
      });
    }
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

    const server = AetherosServer.fromConfig(configPath, { logger, port: 0, host: '127.0.0.1' });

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

  it('fails bootstrap when malformed nested admin auth config would otherwise be silently dropped', () => {
    const configPath = writeConfig(`
proxy:
  target: '${backend.url}'
admin:
  auth:
    apiKeyz:
      - name: 'ops-primary'
        value: 'top-secret-admin-key'
`);

    expect(() => AetherosServer.fromConfig(configPath, { logger })).toThrow('Invalid configuration');
  });

  it('accepts path-based OIDC issuer URLs during bootstrap', () => {
    const configPath = writeConfig(`
proxy:
  target: '${backend.url}'
admin:
  oidc:
    issuerUrl: 'https://idp.example.com/realms/acme'
    clientId: 'operator-ui'
    clientSecret: 'oidc-client-secret'
    redirectUri: 'https://admin.example.com/admin/oidc/callback'
    scopes:
      - 'openid'
      - 'profile'
`);

    const server = AetherosServer.fromConfig(configPath, { logger });
    expect(server.getConfig()?.admin.oidc?.issuerUrl).toBe('https://idp.example.com/realms/acme');
  });

  it('throws on invalid config', () => {
    const configPath = writeConfig(`
server:
  port: bad
`);

    expect(() => AetherosServer.fromConfig(configPath, { logger })).toThrow('Invalid configuration');
  });

  function writeConfig(yaml: string): string {
    const filePath = path.join(os.tmpdir(), `aetheros-bootstrap-${Date.now()}-${Math.random()}.yaml`);
    fs.writeFileSync(filePath, yaml.trimStart());
    tempFiles.push(filePath);
    return filePath;
  }
});
