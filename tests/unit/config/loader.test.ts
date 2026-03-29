import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../../../src/config/loader.js';

const fixturesDir = path.resolve(import.meta.dirname, '../../fixtures');
const testConfigPath = path.join(fixturesDir, 'test-config.yaml');

describe('loadConfig', () => {
  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith('PLUGCORE_')) {
        delete process.env[key];
      }
    }
    vi.restoreAllMocks();
  });

  it('loads the logging-only fixture', () => {
    const config = loadConfig(testConfigPath);

    expect(config.server.port).toBe(3100);
    expect(config.server.host).toBe('127.0.0.1');
    expect(config.server.trustProxy).toBe(true);
    expect(config.server.bufferRequestBody).toBe(true);
    expect(config.server.maxRequestBodyBytes).toBe(2097152);
    expect(config.proxy.target).toBe('http://localhost:8787');
    expect(config.proxy.timeout).toBe(15000);
    expect(config.proxy.changeOrigin).toBe(false);
    expect(config.proxy.xfwd).toBe(false);
    expect(config.admin.port).toBe(9191);
    expect(config.plugins.logging?.enabled).toBe(true);
    expect(config.plugins.logging?.priority).toBe(90);
    expect(config.plugins.logging?.config.level).toBe('debug');
    expect(config.plugins.logging?.config.preset).toBe('dev');
    expect(config.rules).toEqual([
      {
        id: 'logging-health',
        plugin: 'logging',
        match: { path: '/health' },
        config: {
          capture: {
            response: {
              enabled: false,
            },
          },
        },
      },
    ]);
  });

  it('returns defaults when no file is provided', () => {
    const config = loadConfig();

    expect(config.server.port).toBe(3000);
    expect(config.server.host).toBe('0.0.0.0');
    expect(config.server.maxRequestBodyBytes).toBe(1048576);
    expect(config.proxy.target).toBe('http://localhost:8080');
    expect(config.proxy.timeout).toBe(30000);
    expect(config.proxy.changeOrigin).toBe(true);
    expect(config.proxy.xfwd).toBe(true);
    expect(config.admin).toEqual({ port: 9090, enabled: true });
    expect(config.plugins).toEqual({});
    expect(config.rules).toEqual([]);
  });

  it('applies top-level env overrides', () => {
    process.env.PLUGCORE_SERVER_PORT = '5000';
    process.env.PLUGCORE_SERVER_MAX_REQUEST_BODY_BYTES = '2048';
    process.env.PLUGCORE_PROXY_TARGET = 'http://env-backend:3000';
    process.env.PLUGCORE_ADMIN_ENABLED = 'false';

    const config = loadConfig(testConfigPath);

    expect(config.server.port).toBe(5000);
    expect(config.server.maxRequestBodyBytes).toBe(2048);
    expect(config.proxy.target).toBe('http://env-backend:3000');
    expect(config.admin.enabled).toBe(false);
  });

  it('applies plugin env overrides for logging', () => {
    process.env.PLUGCORE_PLUGIN_LOGGING_LEVEL = 'warn';
    process.env.PLUGCORE_PLUGIN_LOGGING_SCHEMA_PROFILE = 'ecs';

    const config = loadConfig();

    expect(config.plugins.logging).toBeDefined();
    expect(config.plugins.logging?.priority).toBe(90);
    expect(config.plugins.logging?.config.level).toBe('warn');
    expect(config.plugins.logging?.config.schemaProfile).toBe('ecs');
  });

  it('exposes PLUGCORE_ADMIN_API_KEY as a named admin auth entry', () => {
    process.env.PLUGCORE_ADMIN_API_KEY = 'super-secret-admin-key';

    const config = loadConfig();

    expect(config.admin.auth).toEqual({
      apiKeys: [
        {
          name: 'env:PLUGCORE_ADMIN_API_KEY',
          valueEnv: 'PLUGCORE_ADMIN_API_KEY',
        },
      ],
    });
  });

  it('ignores env overrides for removed plugins', () => {
    process.env.PLUGCORE_PLUGIN_RATE_LIMIT_MAX_REQUESTS = '10';

    const config = loadConfig();

    expect(config.plugins).toEqual({});
  });

  it('rejects non-object YAML roots', () => {
    const tmpPath = path.join(os.tmpdir(), `plugcore-invalid-root-${Date.now()}.yaml`);
    fs.writeFileSync(tmpPath, '[]\n');

    expect(() => loadConfig(tmpPath)).toThrow('Configuration root must be a YAML mapping/object');

    fs.unlinkSync(tmpPath);
  });

  it('warns when unsupported plugin entries are present', () => {
    const emitWarningSpy = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugcore-loader-warning-'));
    const configPath = path.join(tempDir, 'plugcore-warning.yaml');
    fs.writeFileSync(configPath, `
plugins:
  metrics:
    enabled: true
  logging:
    enabled: true
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.plugins.logging?.enabled).toBe(true);
    expect(emitWarningSpy).toHaveBeenCalledWith(
      'Ignoring unsupported plugin configuration entries: metrics. PlugCore currently supports only the logging plugin.',
      { code: 'PLUGCORE_UNSUPPORTED_PLUGIN_CONFIG' },
    );

    fs.rmSync(tempDir, { recursive: true, force: true });
  });
});
