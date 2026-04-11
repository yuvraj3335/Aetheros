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
      if (
        key.startsWith('AETHEROS_')
        || [
          'ADMIN_ENABLED',
          'DD_API_KEY',
          'DD_SITE',
          'ELASTIC_URL',
          'ELASTIC_USERNAME',
          'ELASTIC_PASSWORD',
          'LOKI_URL',
          'OTLP_URL',
          'OTLP_TOKEN',
          'PROXY_TARGET',
          'SERVER_PORT',
          'SPLUNK_HEC_TOKEN',
          'SPLUNK_HEC_URL',
        ].includes(key)
      ) {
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
    expect(config.server.maxRules).toBe(250);
    expect(config.proxy.target).toBe('http://localhost:8787');
    expect(config.proxy.timeout).toBe(15000);
    expect(config.proxy.changeOrigin).toBe(false);
    expect(config.proxy.xfwd).toBe(false);
    expect(config.admin.port).toBe(9191);
    expect(config.admin.host).toBe('127.0.0.1');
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
    expect(config.admin).toEqual({ port: 9090, host: '127.0.0.1', enabled: true });
    expect(config.plugins).toEqual({});
    expect(config.rules).toEqual([]);
  });

  it('applies top-level env overrides', () => {
    process.env.AETHEROS_SERVER_PORT = '5000';
    process.env.AETHEROS_SERVER_MAX_REQUEST_BODY_BYTES = '2048';
    process.env.AETHEROS_SERVER_MAX_RULES = '75';
    process.env.AETHEROS_PROXY_TARGET = 'http://env-backend:3000';
    process.env.AETHEROS_ADMIN_HOST = '0.0.0.0';
    process.env.AETHEROS_ADMIN_ENABLED = 'false';

    const config = loadConfig(testConfigPath);

    expect(config.server.port).toBe(5000);
    expect(config.server.maxRequestBodyBytes).toBe(2048);
    expect(config.server.maxRules).toBe(75);
    expect(config.proxy.target).toBe('http://env-backend:3000');
    expect(config.admin.host).toBe('0.0.0.0');
    expect(config.admin.enabled).toBe(false);
  });

  it('ignores non-AETHEROS env vars that look like config paths', () => {
    process.env.SERVER_PORT = '5000';
    process.env.PROXY_TARGET = 'http://env-backend:3000';
    process.env.ADMIN_ENABLED = 'false';

    const config = loadConfig(testConfigPath);

    expect(config.server.port).toBe(3100);
    expect(config.proxy.target).toBe('http://localhost:8787');
    expect(config.admin.enabled).toBe(true);
  });

  it('ignores similarly named env vars that do not use the AETHEROS_ prefix', () => {
    const originalServerPort = process.env.SERVER_PORT;
    process.env.SERVER_PORT = '7777';

    try {
      const config = loadConfig();

      expect(config.server.port).toBe(3000);
    } finally {
      if (originalServerPort === undefined) {
        delete process.env.SERVER_PORT;
      } else {
        process.env.SERVER_PORT = originalServerPort;
      }
    }
  });

  it('applies plugin env overrides for logging', () => {
    process.env.AETHEROS_PLUGIN_LOGGING_LEVEL = 'warn';
    process.env.AETHEROS_PLUGIN_LOGGING_SCHEMA_PROFILE = 'ecs';

    const config = loadConfig();

    expect(config.plugins.logging).toBeDefined();
    expect(config.plugins.logging?.priority).toBe(90);
    expect(config.plugins.logging?.config.level).toBe('warn');
    expect(config.plugins.logging?.config.schemaProfile).toBe('ecs');
  });

  it('bootstraps an env-only deployment config with partner outputs', () => {
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    process.env.AETHEROS_PRESET = 'compliance';
    process.env.AETHEROS_SCHEMA_PROFILE = 'ecs';
    process.env.AETHEROS_ADMIN_PORT = '9191';
    process.env.DD_API_KEY = 'dd-secret';
    process.env.AETHEROS_SPLUNK_URL = 'https://splunk.example.com/services/collector/event';
    process.env.SPLUNK_HEC_TOKEN = 'splunk-secret';
    process.env.ELASTIC_URL = 'https://elastic.example.com/_bulk';
    process.env.ELASTIC_USERNAME = 'elastic-user';
    process.env.ELASTIC_PASSWORD = 'elastic-pass';
    process.env.LOKI_URL = 'https://loki.example.com/loki/api/v1/push';
    process.env.OTLP_URL = 'https://otel.example.com/v1/logs';
    process.env.OTLP_TOKEN = 'otel-secret';

    const config = loadConfig();

    expect(config.proxy.target).toBe('http://backend:8080');
    expect(config.admin.port).toBe(9191);
    expect(config.admin.host).toBe('127.0.0.1');
    expect(config.plugins.logging).toMatchObject({
      enabled: true,
      priority: 90,
      config: {
        preset: 'compliance',
        schemaProfile: 'ecs',
      },
    });

    const httpOutputs = config.plugins.logging?.config.outputs?.http as Array<Record<string, unknown>>;
    const otlpOutputs = config.plugins.logging?.config.outputs?.otlp as Array<Record<string, unknown>>;

    expect(httpOutputs.map((output) => output.id)).toEqual([
      'datadog-main',
      'splunk-main',
      'elastic-main',
      'loki-main',
    ]);
    expect(httpOutputs[0]).toMatchObject({
      profile: 'datadog',
      url: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
      datadog: {
        apiKeyEnv: 'DD_API_KEY',
      },
    });
    expect(httpOutputs[1]).toMatchObject({
      profile: 'splunk-hec',
      url: 'https://splunk.example.com/services/collector/event',
      auth: {
        type: 'header',
        valueEnv: 'SPLUNK_HEC_TOKEN',
      },
    });
    expect(httpOutputs[2]).toMatchObject({
      profile: 'elastic',
      url: 'https://elastic.example.com/_bulk',
      auth: {
        type: 'basic',
        usernameEnv: 'ELASTIC_USERNAME',
        passwordEnv: 'ELASTIC_PASSWORD',
      },
    });
    expect(httpOutputs[3]).toMatchObject({
      profile: 'loki',
      url: 'https://loki.example.com/loki/api/v1/push',
    });
    expect(otlpOutputs).toEqual([
      expect.objectContaining({
        id: 'otlp-main',
        url: 'https://otel.example.com/v1/logs',
        protocol: 'http/json',
        auth: {
          type: 'bearer',
          tokenEnv: 'OTLP_TOKEN',
        },
      }),
    ]);
  });

  it('warns when a partner env bootstrap is incomplete', () => {
    const emitWarningSpy = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    process.env.SPLUNK_HEC_TOKEN = 'splunk-secret';

    const config = loadConfig();

    expect(config.plugins.logging?.config.outputs).toBeUndefined();
    expect(emitWarningSpy).toHaveBeenCalledWith(
      'Skipping Splunk env bootstrap output because both AETHEROS_SPLUNK_URL (or SPLUNK_HEC_URL) and SPLUNK_HEC_TOKEN are required.',
      { code: 'AETHEROS_ENV_BOOTSTRAP' },
    );
  });

  it('exposes AETHEROS_ADMIN_API_KEY as a named admin auth entry', () => {
    process.env.AETHEROS_ADMIN_API_KEY = 'super-secret-admin-key';

    const config = loadConfig();

    expect(config.admin.auth).toEqual({
      apiKeys: [
        {
          name: 'env:AETHEROS_ADMIN_API_KEY',
          role: 'admin',
          valueEnv: 'AETHEROS_ADMIN_API_KEY',
        },
      ],
    });
  });

  it('normalizes admin API key roles and defaults omitted roles to admin', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-auth-roles-'));
    const configPath = path.join(tempDir, 'aetheros-auth-roles.yaml');
    fs.writeFileSync(configPath, `
admin:
  auth:
    apiKeys:
      - name: 'ops-primary'
        value: 'top-secret-admin-key'
      - name: 'ops-viewer'
        role: 'viewer'
        valueFile: './viewer.key'
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.auth).toEqual({
      apiKeys: [
        {
          name: 'ops-primary',
          role: 'admin',
          value: 'top-secret-admin-key',
        },
        {
          name: 'ops-viewer',
          role: 'viewer',
          valueFile: path.join(tempDir, 'viewer.key'),
        },
      ],
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves invalid admin API key roles so validation can reject them later', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-auth-roles-invalid-'));
    const configPath = path.join(tempDir, 'aetheros-auth-roles-invalid.yaml');
    fs.writeFileSync(configPath, `
admin:
  auth:
    apiKeys:
      - name: 'ops-primary'
        role: '   '
        value: 'top-secret-admin-key'
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.auth).toEqual({
      apiKeys: [
        {
          name: 'ops-primary',
          role: '   ',
          value: 'top-secret-admin-key',
        },
      ],
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes admin mTLS file references relative to the config file directory', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-mtls-'));
    const configPath = path.join(tempDir, 'aetheros-mtls.yaml');
    fs.writeFileSync(configPath, `
admin:
  auth:
    mtls:
      certFile: './certs/server.pem'
      keyFile: './certs/server-key.pem'
      caFile: './certs/ca.pem'
      passphraseFile: './certs/passphrase.txt'
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.auth?.mtls).toEqual({
      certFile: path.join(tempDir, 'certs', 'server.pem'),
      keyFile: path.join(tempDir, 'certs', 'server-key.pem'),
      caFile: path.join(tempDir, 'certs', 'ca.pem'),
      passphraseFile: path.join(tempDir, 'certs', 'passphrase.txt'),
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes admin OIDC bootstrap config', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-oidc-'));
    const configPath = path.join(tempDir, 'aetheros-oidc.yaml');
    fs.writeFileSync(configPath, `
admin:
  oidc:
    issuerUrl: ' https://idp.example.com '
    clientId: 'operator-ui'
    clientSecret: 'oidc-client-secret'
    redirectUri: 'https://admin.example.com/admin/oidc/callback'
    jwksUri: ' https://idp.example.com/.well-known/jwks.json '
    sessionMaxAgeSec: 7200
    roleClaimPath: ' realm_access.roles '
    adminGroup: ' aetheros-admins '
    viewerGroup: ' aetheros-viewers '
    scopes:
      - 'openid'
      - ' profile '
      - 'email'
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.oidc).toEqual({
      issuerUrl: 'https://idp.example.com',
      clientId: 'operator-ui',
      clientSecret: 'oidc-client-secret',
      redirectUri: 'https://admin.example.com/admin/oidc/callback',
      jwksUri: 'https://idp.example.com/.well-known/jwks.json',
      sessionMaxAgeSec: 7200,
      roleClaimPath: 'realm_access.roles',
      adminGroup: 'aetheros-admins',
      viewerGroup: 'aetheros-viewers',
      scopes: ['openid', 'profile', 'email'],
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes the admin key store path relative to the config file directory', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-key-store-'));
    const configPath = path.join(tempDir, 'aetheros-admin-keys.yaml');
    fs.writeFileSync(configPath, `
admin:
  keys:
    storePath: './state/admin-keys.json'
    rotationGracePeriodMs: 60000
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.keys).toEqual({
      storePath: path.join(tempDir, 'state', 'admin-keys.json'),
      rotationGracePeriodMs: 60000,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('rejects admin API key file references that escape the config directory', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-auth-traversal-'));
    const configPath = path.join(tempDir, 'aetheros-auth-traversal.yaml');
    fs.writeFileSync(configPath, `
admin:
  auth:
    apiKeys:
      - name: 'ops-primary'
        valueFile: '../outside.key'
`.trimStart());

    expect(() => loadConfig(configPath)).toThrow('admin.auth.apiKeys[0].valueFile path "../outside.key" must stay within the config directory');

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('rejects admin mTLS file references that escape the config directory', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-mtls-traversal-'));
    const configPath = path.join(tempDir, 'aetheros-mtls-traversal.yaml');
    fs.writeFileSync(configPath, `
admin:
  auth:
    mtls:
      certFile: '../certs/server.pem'
      keyFile: './certs/server-key.pem'
      caFile: './certs/ca.pem'
`.trimStart());

    expect(() => loadConfig(configPath)).toThrow('admin.auth.mtls.certFile path "../certs/server.pem" must stay within the config directory');

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves explicit admin host config and env overrides', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-admin-host-'));
    const configPath = path.join(tempDir, 'aetheros-admin-host.yaml');
    fs.writeFileSync(configPath, `
admin:
  host: '0.0.0.0'
`.trimStart());

    let config = loadConfig(configPath);
    expect(config.admin.host).toBe('0.0.0.0');

    process.env.AETHEROS_ADMIN_HOST = '127.0.0.1';
    config = loadConfig(configPath);
    expect(config.admin.host).toBe('127.0.0.1');

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes admin rate-limit overrides', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-rate-limit-'));
    const configPath = path.join(tempDir, 'aetheros-rate-limit.yaml');
    fs.writeFileSync(configPath, `
admin:
  rateLimit:
    global:
      maxRequests: 120
      windowMs: 45000
    authFailures:
      enabled: false
      maxFailures: 3
      windowMs: 120000
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.rateLimit).toEqual({
      global: {
        maxRequests: 120,
        windowMs: 45000,
      },
      authFailures: {
        enabled: false,
        maxFailures: 3,
        windowMs: 120000,
      },
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes admin HTTP hardening overrides', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-http-'));
    const configPath = path.join(tempDir, 'aetheros-http.yaml');
    fs.writeFileSync(configPath, `
admin:
  http:
    bodyLimitBytes: 262144
    sse:
      idleTimeoutMs: 600000
    cors:
      allowedOrigins:
        - 'https://ops.example.com'
        - ' https://admin.example.com '
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.http).toEqual({
      bodyLimitBytes: 262144,
      sse: {
        idleTimeoutMs: 600000,
      },
      cors: {
        allowedOrigins: [
          'https://ops.example.com',
          'https://admin.example.com',
        ],
      },
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves unknown admin HTTP fields so validation can reject them later', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-http-invalid-'));
    const configPath = path.join(tempDir, 'aetheros-http-invalid.yaml');
    fs.writeFileSync(configPath, `
admin:
  http:
    bodyLimitBytez: 262144
`.trimStart());

    const config = loadConfig(configPath) as unknown as {
      admin: {
        http?: unknown;
      };
    };

    expect(config.admin.http).toEqual({
      bodyLimitBytez: 262144,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('omits empty admin auth blocks after normalization', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-auth-'));
    const configPath = path.join(tempDir, 'aetheros-auth.yaml');
    fs.writeFileSync(configPath, `
admin:
  auth:
    apiKeys: []
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin).toEqual({
      port: 9090,
      host: '127.0.0.1',
      enabled: true,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('omits empty admin OIDC blocks after normalization', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-oidc-empty-'));
    const configPath = path.join(tempDir, 'aetheros-oidc-empty.yaml');
    fs.writeFileSync(configPath, `
admin:
  oidc:
    scopes: []
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin).toEqual({
      port: 9090,
      host: '127.0.0.1',
      enabled: true,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('omits empty admin key-store blocks after normalization', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-key-store-empty-'));
    const configPath = path.join(tempDir, 'aetheros-admin-keys-empty.yaml');
    fs.writeFileSync(configPath, `
admin:
  keys: {}
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin).toEqual({
      port: 9090,
      host: '127.0.0.1',
      enabled: true,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('keeps admin key rotation grace settings even when no store path is configured', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-key-rotation-'));
    const configPath = path.join(tempDir, 'aetheros-admin-key-rotation.yaml');
    fs.writeFileSync(configPath, `
admin:
  keys:
    rotationGracePeriodMs: 120000
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.keys).toEqual({
      rotationGracePeriodMs: 120000,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('omits empty admin HTTP blocks after normalization', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-http-empty-'));
    const configPath = path.join(tempDir, 'aetheros-http-empty.yaml');
    fs.writeFileSync(configPath, `
admin:
  http:
    sse: {}
    cors:
      allowedOrigins: []
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin).toEqual({
      port: 9090,
      host: '127.0.0.1',
      enabled: true,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes admin hub config and applies the default heartbeat interval', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-hub-'));
    const configPath = path.join(tempDir, 'aetheros-hub.yaml');
    fs.writeFileSync(configPath, `
admin:
  hub:
    url: https://fleet.example.com/hub
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.hub).toEqual({
      url: 'https://fleet.example.com/hub',
      heartbeatIntervalMs: 30000,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves non-empty invalid admin hub config so validation can reject it later', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-invalid-hub-'));
    const configPath = path.join(tempDir, 'aetheros-invalid-hub.yaml');
    fs.writeFileSync(configPath, `
admin:
  hub:
    url: 42
    heartbeatIntervalMs: fast
`.trimStart());

    const config = loadConfig(configPath) as unknown as {
      admin: {
        hub?: unknown;
      };
    };

    expect(config.admin.hub).toEqual({
      url: 42,
      heartbeatIntervalMs: 'fast',
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves non-empty invalid admin auth config so validation can reject it later', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-invalid-auth-'));
    const configPath = path.join(tempDir, 'aetheros-invalid-auth.yaml');
    fs.writeFileSync(configPath, `
admin:
  auth:
    apiKeys: invalid
`.trimStart());

    const config = loadConfig(configPath) as unknown as {
      admin: {
        auth?: unknown;
      };
    };

    expect(config.admin.auth).toEqual({
      apiKeys: 'invalid',
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves invalid admin auth field types so validation can reject them later', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-invalid-auth-types-'));
    const configPath = path.join(tempDir, 'aetheros-invalid-auth-types.yaml');
    fs.writeFileSync(configPath, `
admin:
  auth:
    requireAuthForReads: 'yep'
`.trimStart());

    const config = loadConfig(configPath) as unknown as {
      admin: {
        auth?: unknown;
      };
    };

    expect(config.admin.auth).toEqual({
      requireAuthForReads: 'yep',
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves non-empty invalid admin OIDC config so validation can reject it later', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-invalid-oidc-'));
    const configPath = path.join(tempDir, 'aetheros-invalid-oidc.yaml');
    fs.writeFileSync(configPath, `
admin:
  oidc:
    issuerUrl: 42
`.trimStart());

    const config = loadConfig(configPath) as unknown as {
      admin: {
        oidc?: unknown;
      };
    };

    expect(config.admin.oidc).toEqual({
      issuerUrl: 42,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes admin audit config and resolves relative audit file paths from the config directory', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-audit-'));
    const configPath = path.join(tempDir, 'aetheros-audit.yaml');
    fs.writeFileSync(configPath, `
admin:
  auditHmacSecret: audit-secret
  audit:
    filePath: logs/admin-audit.log
    maxSizeBytes: 4096
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.auditHmacSecret).toBe('audit-secret');
    expect(config.admin.audit).toEqual({
      filePath: path.join(tempDir, 'logs/admin-audit.log'),
      maxSizeBytes: 4096,
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('normalizes admin audit SIEM config', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-audit-siem-'));
    const configPath = path.join(tempDir, 'aetheros-audit-siem.yaml');
    fs.writeFileSync(configPath, `
admin:
  auditHmacSecret: audit-secret
  audit:
    siem:
      type: webhook
      url: https://logs.example.com/audit
      authHeader: "Bearer siem-token"
`.trimStart());

    const config = loadConfig(configPath);

    expect(config.admin.audit).toEqual({
      siem: {
        type: 'webhook',
        url: 'https://logs.example.com/audit',
        authHeader: 'Bearer siem-token',
      },
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves non-empty invalid admin audit config so validation can reject it later', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-invalid-audit-'));
    const configPath = path.join(tempDir, 'aetheros-invalid-audit.yaml');
    fs.writeFileSync(configPath, `
admin:
  auditHmacSecret: 42
  audit:
    maxSizeBytes: invalid
    siem:
      type: 42
      url: true
`.trimStart());

    const config = loadConfig(configPath) as unknown as {
      admin: {
        auditHmacSecret?: unknown;
        audit?: unknown;
      };
    };

    expect(config.admin.auditHmacSecret).toBe(42);
    expect(config.admin.audit).toEqual({
      maxSizeBytes: 'invalid',
      siem: {
        type: 42,
        url: true,
      },
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('preserves invalid logging plugin wrapper fields so validation can reject them later', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-invalid-plugin-entry-'));
    const configPath = path.join(tempDir, 'aetheros-invalid-plugin-entry.yaml');
    fs.writeFileSync(configPath, `
plugins:
  logging:
    enabeld: false
`.trimStart());

    const config = loadConfig(configPath) as unknown as {
      plugins: {
        logging?: unknown;
      };
    };

    expect(config.plugins.logging).toEqual({
      enabeld: false,
      enabled: true,
      priority: 90,
      config: {},
    });

    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('ignores env overrides for removed plugins', () => {
    process.env.AETHEROS_PLUGIN_RATE_LIMIT_MAX_REQUESTS = '10';

    const config = loadConfig();

    expect(config.plugins).toEqual({});
  });

  it('rejects non-object YAML roots', () => {
    const tmpPath = path.join(os.tmpdir(), `aetheros-invalid-root-${Date.now()}.yaml`);
    fs.writeFileSync(tmpPath, '[]\n');

    expect(() => loadConfig(tmpPath)).toThrow('Configuration root must be a YAML mapping/object');

    fs.unlinkSync(tmpPath);
  });

  it('rejects YAML alias expansion that exceeds the configured safety limit', () => {
    const tmpPath = path.join(os.tmpdir(), `aetheros-alias-dos-${Date.now()}.yaml`);
    fs.writeFileSync(
      tmpPath,
      `proxy:\n  target: http://localhost:8080\naliases: &alias [1]\nexplosion: [${Array.from({ length: 60 }, () => '*alias').join(', ')}]\n`,
    );

    expect(() => loadConfig(tmpPath)).toThrow('Failed to parse configuration file');
    expect(() => loadConfig(tmpPath)).toThrow('resource exhaustion attack');

    fs.unlinkSync(tmpPath);
  });

  it('warns when unsupported plugin entries are present', () => {
    const emitWarningSpy = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-loader-warning-'));
    const configPath = path.join(tempDir, 'aetheros-warning.yaml');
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
      'Ignoring unsupported plugin configuration entries: metrics. Aetheros currently supports only the logging plugin.',
      { code: 'AETHEROS_UNSUPPORTED_PLUGIN_CONFIG' },
    );

    fs.rmSync(tempDir, { recursive: true, force: true });
  });
});
