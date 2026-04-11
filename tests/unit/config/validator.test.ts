import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  resetValidator,
  validateConfig,
  validatePluginConfig,
  validateRules,
} from '../../../src/config/validator.js';
import { getConfigDiagnostics } from '../../../src/config/diagnostics.js';
import {
  MAX_CONFIG_BODY_LIMIT_BYTES,
  MAX_PROXY_TIMEOUT_MS,
  MIN_ADMIN_API_KEY_LENGTH,
} from '../../../src/config/schema.js';
import {
  registerLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
} from '../../../src/plugins/logging.plugin.js';

beforeEach(() => {
  resetValidator();
  resetLoggingVendorProfileRegistry();
});

describe('validateConfig', () => {
  it('accepts a minimal valid config', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('accepts a full logging-only config', () => {
    const result = validateConfig({
      server: { port: 3000, host: '0.0.0.0', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
      proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
      admin: { port: 9090, enabled: true },
      plugins: {
        logging: {
          enabled: true,
          priority: 90,
          config: {
            preset: 'service',
            schemaProfile: 'aetheros',
            capture: {
              response: {
                enabled: true,
                headers: false,
                body: false,
              },
            },
          },
        },
      },
      rules: [
        {
          plugin: 'logging',
          match: { path: '/health', methods: ['GET'] },
          config: {
            capture: {
              response: { enabled: false },
            },
          },
        },
      ],
    });

    expect(result.valid).toBe(true);
  });

  it('accepts admin API authentication config', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        port: 9090,
        host: '127.0.0.1',
        enabled: true,
        http: {
          bodyLimitBytes: 1048576,
          sse: {
            idleTimeoutMs: 600000,
          },
          cors: {
            allowedOrigins: [
              'https://ops.example.com',
            ],
          },
        },
        rateLimit: {
          global: {
            maxRequests: 300,
            windowMs: 60000,
          },
          authFailures: {
            maxFailures: 5,
            windowMs: 300000,
          },
        },
        auth: {
          apiKeys: [
            {
              name: 'ops-primary',
              role: 'admin',
              value: 'top-secret-admin-key',
            },
          ],
          requireAuthForReads: true,
          mtls: {
            cert: 'SERVER CERT DATA',
            key: 'SERVER KEY DATA',
            ca: 'CLIENT CA DATA',
          },
        },
      },
    });

    expect(result.valid).toBe(true);
  });

  it('rejects invalid admin CORS allowlist origins', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        http: {
          cors: {
            allowedOrigins: [
              'https://ops.example.com/path',
            ],
          },
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/http/cors/allowedOrigins/0',
          message: expect.stringContaining('absolute http:// or https:// origin'),
        }),
      ]),
    );
  });

  it('rejects invalid admin SSE idle timeout values', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        http: {
          sse: {
            idleTimeoutMs: 0,
          },
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/http/sse/idleTimeoutMs',
        }),
      ]),
    );
  });

  it('rejects invalid admin rate-limit values', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        rateLimit: {
          global: {
            maxRequests: 0,
          },
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/rateLimit/global/maxRequests',
        }),
      ]),
    );
  });

  it('rejects unknown top-level sections', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      legacyStore: { host: 'localhost' },
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.path === '/' || error.message.includes('additional'))).toBe(true);
  });

  it('rejects non-http proxy targets', () => {
    const result = validateConfig({
      proxy: { target: 'ftp://localhost:8080' },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '/proxy/target' }),
      ]),
    );
  });

  it('rejects internal logging transport URLs unless allowInternalTargets is enabled', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            id: 'internal-http',
            url: 'http://127.0.0.1:8088/intake',
          },
        ],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/config',
          message: expect.stringContaining('logging.outputs.http[0].allowInternalTargets is true'),
        }),
      ]),
    );
  });

  it('accepts internal logging transport URLs when allowInternalTargets is enabled', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            id: 'internal-http',
            url: 'http://127.0.0.1:8088/intake',
            allowInternalTargets: true,
          },
        ],
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects non-positive maxRequestBodyBytes values', () => {
    const result = validateConfig({
      server: {
        port: 3000,
        host: '0.0.0.0',
        trustProxy: false,
        bufferRequestBody: false,
        maxRequestBodyBytes: 0,
      },
      proxy: { target: 'http://localhost:8080' },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '/server/maxRequestBodyBytes' }),
      ]),
    );
  });

  it('rejects proxy timeouts above the supported timer range', () => {
    const result = validateConfig({
      proxy: {
        target: 'http://localhost:8080',
        timeout: MAX_PROXY_TIMEOUT_MS + 1,
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '/proxy/timeout' }),
      ]),
    );
  });

  it('rejects body limits above the in-memory safety cap', () => {
    const result = validateConfig({
      server: {
        port: 3000,
        host: '0.0.0.0',
        trustProxy: false,
        bufferRequestBody: false,
        maxRequestBodyBytes: MAX_CONFIG_BODY_LIMIT_BYTES + 1,
      },
      proxy: { target: 'http://localhost:8080' },
      admin: {
        http: {
          bodyLimitBytes: MAX_CONFIG_BODY_LIMIT_BYTES + 1,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '/server/maxRequestBodyBytes' }),
        expect.objectContaining({ path: '/admin/http/bodyLimitBytes' }),
      ]),
    );
  });

  it('rejects configs with more than the default 500 rules', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      rules: Array.from({ length: 501 }, (_, index) => ({
        id: `rule-${index}`,
        plugin: 'logging',
        match: { path: `/route-${index}` },
      })),
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/rules',
          message: expect.stringContaining('500 rules'),
        }),
      ]),
    );
  });

  it('rejects configs that exceed a custom server.maxRules limit', () => {
    const result = validateConfig({
      server: {
        port: 3000,
        host: '0.0.0.0',
        trustProxy: false,
        bufferRequestBody: false,
        maxRequestBodyBytes: 1048576,
        maxRules: 2,
      },
      proxy: { target: 'http://localhost:8080' },
      rules: Array.from({ length: 3 }, (_, index) => ({
        id: `rule-${index}`,
        plugin: 'logging',
        match: { path: `/route-${index}` },
      })),
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/rules',
          message: expect.stringContaining('2 rules'),
        }),
      ]),
    );
  });

  it('rejects removed plugin names in rules', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      rules: [
        {
          plugin: 'removed-plugin',
          match: { path: '/api' },
        },
      ],
    });

    expect(result.valid).toBe(false);
  });

  it('rejects duplicate admin API key names', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auth: {
          apiKeys: [
            { name: 'ops-primary', value: 'top-secret-admin-key' },
            { name: 'ops-primary', value: 'another-secret-key' },
          ],
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/auth/apiKeys/1/name',
          message: expect.stringContaining('duplicate admin API key name'),
        }),
      ]),
    );
  });

  it('rejects inline admin API keys shorter than the minimum length', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auth: {
          apiKeys: [
            {
              name: 'ops-primary',
              value: 'short-api-key',
            },
          ],
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/auth/apiKeys/0/value',
          message: expect.stringContaining(String(MIN_ADMIN_API_KEY_LENGTH)),
        }),
      ]),
    );
  });

  it('rejects env-backed and file-backed admin API keys shorter than the minimum length', () => {
    process.env.AETHEROS_SHORT_ADMIN_KEY = 'too-short';

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-short-admin-key-'));
    const keyPath = path.join(tempDir, 'admin-api.key');
    fs.writeFileSync(keyPath, 'too-short-file');

    try {
      const result = validateConfig({
        proxy: { target: 'http://localhost:8080' },
        admin: {
          auth: {
            apiKeys: [
              {
                name: 'env-backed',
                valueEnv: 'AETHEROS_SHORT_ADMIN_KEY',
              },
              {
                name: 'file-backed',
                valueFile: keyPath,
              },
            ],
          },
        },
      });

      expect(result.valid).toBe(false);
      expect(result.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: '/admin/auth/apiKeys/0/value',
            message: expect.stringContaining(String(MIN_ADMIN_API_KEY_LENGTH)),
          }),
          expect.objectContaining({
            path: '/admin/auth/apiKeys/1/value',
            message: expect.stringContaining(String(MIN_ADMIN_API_KEY_LENGTH)),
          }),
        ]),
      );
    } finally {
      delete process.env.AETHEROS_SHORT_ADMIN_KEY;
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('rejects invalid admin API key roles', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auth: {
          apiKeys: [
            { name: 'ops-primary', role: 'owner', value: 'one' },
          ],
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/auth/apiKeys/0/role',
        }),
      ]),
    );
  });

  it('rejects read-auth policy when no admin auth method is configured', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auth: {
          requireAuthForReads: true,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/auth/requireAuthForReads',
          message: expect.stringContaining('cannot be enabled'),
        }),
      ]),
    );
  });

  it('allows read-auth policy when OIDC is configured', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auth: {
          requireAuthForReads: true,
        },
        oidc: {
          issuerUrl: 'https://idp.example.com',
          clientId: 'operator-ui',
          clientSecret: 'oidc-client-secret',
          redirectUri: 'https://admin.example.com/admin/oidc/callback',
          jwksUri: 'https://idp.example.com/.well-known/jwks.json',
          sessionMaxAgeSec: 7200,
          roleClaimPath: 'groups',
          adminGroup: 'aetheros-admins',
          viewerGroup: 'aetheros-viewers',
          scopes: ['openid', 'profile', 'email'],
        },
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('accepts admin OIDC issuer URLs with path segments', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        oidc: {
          issuerUrl: 'https://idp.example.com/realms/acme',
          clientId: 'operator-ui',
          clientSecret: 'oidc-client-secret',
          redirectUri: 'https://admin.example.com/admin/oidc/callback',
          scopes: ['openid', 'profile'],
        },
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('accepts admin key-store config', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        keys: {
          storePath: '/var/lib/aetheros/admin-keys.json',
          rotationGracePeriodMs: 60000,
        },
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects empty admin key-store paths', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        keys: {
          storePath: '',
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/keys/storePath',
        }),
      ]),
    );
  });

  it('rejects negative admin key rotation grace periods', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        keys: {
          rotationGracePeriodMs: -1,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/keys/rotationGracePeriodMs',
        }),
      ]),
    );
  });

  it('accepts admin hub heartbeat config', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        hub: {
          url: 'https://fleet.example.com/hub',
          heartbeatIntervalMs: 45000,
        },
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects invalid admin hub URLs', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        hub: {
          url: 'ftp://fleet.example.com/hub?bad=true',
          heartbeatIntervalMs: 30000,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/hub/url',
        }),
      ]),
    );
  });

  it('rejects invalid admin hub heartbeat intervals', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        hub: {
          url: 'https://fleet.example.com/hub',
          heartbeatIntervalMs: 0,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/hub/heartbeatIntervalMs',
        }),
      ]),
    );
  });

  it('rejects admin audit config when the HMAC secret is missing', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        audit: {
          filePath: '/var/log/aetheros-audit.log',
          maxSizeBytes: 4096,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/auditHmacSecret',
          message: expect.stringContaining('admin.audit'),
        }),
      ]),
    );
  });

  it('rejects admin audit rotation without a configured audit file path', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auditHmacSecret: 'audit-secret',
        audit: {
          maxSizeBytes: 4096,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/audit/maxSizeBytes',
          message: expect.stringContaining('filePath'),
        }),
      ]),
    );
  });

  it('accepts admin audit config when the HMAC secret and file settings are valid', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auditHmacSecret: 'audit-secret',
        audit: {
          filePath: '/var/log/aetheros-audit.log',
          maxSizeBytes: 4096,
        },
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('accepts admin audit SIEM config for webhook and syslog destinations', () => {
    const webhookResult = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auditHmacSecret: 'audit-secret',
        audit: {
          siem: {
            type: 'webhook',
            url: 'https://logs.example.com/audit',
            authHeader: 'Bearer siem-token',
          },
        },
      },
    });

    expect(webhookResult.valid).toBe(true);
    expect(webhookResult.errors).toEqual([]);

    const syslogResult = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auditHmacSecret: 'audit-secret',
        audit: {
          siem: {
            type: 'syslog',
            url: 'tcp://syslog.example.com:6514',
            facility: 'local4',
          },
        },
      },
    });

    expect(syslogResult.valid).toBe(true);
    expect(syslogResult.errors).toEqual([]);
  });

  it('rejects invalid admin audit SIEM config', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auditHmacSecret: 'audit-secret',
        audit: {
          siem: {
            type: 'syslog',
            url: 'https://logs.example.com/audit',
            authHeader: 'Bearer should-not-be-used',
            facility: 'local4',
          },
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/audit/siem/url',
          message: expect.stringContaining('udp:// or tcp://'),
        }),
        expect.objectContaining({
          path: '/admin/audit/siem/authHeader',
          message: expect.stringContaining('"webhook"'),
        }),
        expect.objectContaining({
          path: '/admin/audit/siem/authHeader',
          message: expect.stringContaining('"webhook"'),
        }),
      ]),
    );
  });

  it('rejects invalid admin OIDC config', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        oidc: {
          issuerUrl: 'not-a-url',
          clientId: 'operator-ui',
          clientSecret: 'oidc-client-secret',
          redirectUri: 'javascript:alert(1)',
          jwksUri: 'https://idp.example.com/.well-known/jwks.json?cache=bust',
          scopes: ['profile'],
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/oidc/issuerUrl',
        }),
        expect.objectContaining({
          path: '/admin/oidc/redirectUri',
        }),
        expect.objectContaining({
          path: '/admin/oidc/jwksUri',
        }),
        expect.objectContaining({
          path: '/admin/oidc/scopes',
          message: expect.stringContaining('"openid"'),
        }),
      ]),
    );
  });

  it('rejects invalid admin OIDC session max age values', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        oidc: {
          issuerUrl: 'https://idp.example.com',
          clientId: 'operator-ui',
          clientSecret: 'oidc-client-secret',
          redirectUri: 'https://admin.example.com/admin/oidc/callback',
          sessionMaxAgeSec: 0,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/oidc/sessionMaxAgeSec',
        }),
      ]),
    );
  });

  it('rejects OIDC group mapping config without a role claim path', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        oidc: {
          issuerUrl: 'https://idp.example.com',
          clientId: 'operator-ui',
          clientSecret: 'oidc-client-secret',
          redirectUri: 'https://admin.example.com/admin/oidc/callback',
          adminGroup: 'aetheros-admins',
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/admin/oidc/roleClaimPath',
          message: expect.stringContaining('must be configured'),
        }),
      ]),
    );
  });

  it('ignores admin auth secret validation when the admin server is disabled', () => {
    delete process.env.MISSING_ADMIN_KEY;

    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        enabled: false,
        auth: {
          apiKeys: [
            {
              name: 'ops-primary',
              valueEnv: 'MISSING_ADMIN_KEY',
            },
          ],
        },
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('ignores admin mTLS file validation when the admin server is disabled', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        enabled: false,
        auth: {
          mtls: {
            certFile: './missing-admin-cert.pem',
            keyFile: './missing-admin-key.pem',
            caFile: './missing-admin-ca.pem',
          },
        },
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('keeps startup validation strict for unreadable admin API key files', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      admin: {
        auth: {
          apiKeys: [
            {
              name: 'primary',
              valueFile: './missing-admin-key.txt',
            },
          ],
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/admin/auth/apiKeys/0',
        message: expect.stringContaining('could not be read'),
      }),
    ]));
  });
});

describe('validatePluginConfig', () => {
  it('validates logging plugin config', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
            format: 'ndjson',
          },
        ],
      },
      audit: {
        enabled: true,
        outputs: {
          file: {
            enabled: true,
            path: './logs/audit.log',
          },
        },
      },
    });

    expect(result.valid).toBe(true);
  });

  it('validates reusable auth config and partner profiles', () => {
    process.env.SPLUNK_HEC_TOKEN = 'splunk-token';

    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            profile: 'splunk-hec',
            url: 'https://logs.example.com/services/collector/event',
            auth: {
              type: 'header',
              header: 'authorization',
              scheme: 'Splunk',
              valueEnv: 'SPLUNK_HEC_TOKEN',
            },
          },
        ],
        otlp: [
          {
            url: 'https://collector.example.com/v1/logs',
            auth: {
              type: 'bearer',
              token: 'otel-secret',
            },
          },
        ],
      },
    });

    expect(result.valid).toBe(true);
    delete process.env.SPLUNK_HEC_TOKEN;
  });

  it('validates Elastic and Loki partner-profile config', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            profile: 'elastic',
            url: 'https://logs.example.com/_bulk',
            profileConfig: {
              dataStream: {
                dataset: 'aetheros.http',
                namespace: 'production',
              },
              pipeline: 'aetheros-http',
            },
          },
          {
            profile: 'loki',
            url: 'https://logs.example.com/loki/api/v1/push',
            format: 'json',
            profileConfig: {
              tenantId: 'team-platform',
              labels: {
                team: 'platform',
              },
              labelFields: {
                'tenant.id': 'tenant',
              },
            },
          },
        ],
        sinks: [
          {
            type: 'buffered-http',
            profile: 'loki',
            config: {
              url: 'https://logs.example.com/loki/api/v1/push',
              profileConfig: {
                lineFormat: 'message',
              },
            },
          },
        ],
      },
    });

    expect(result.valid).toBe(true);
  });

  it('validates spillover delivery config', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
          },
        ],
      },
      delivery: {
        spillover: {
          enabled: true,
          path: './tmp/logging-spillover',
          maxItems: 100,
          maxBytes: 1024,
          purgeOnStartup: false,
        },
      },
    });

    expect(result.valid).toBe(true);
  });

  it('validates shutdown flush timeout delivery config', () => {
    const result = validatePluginConfig('logging', {
      delivery: {
        shutdownFlushTimeoutMs: 7500,
      },
    });

    expect(result.valid).toBe(true);
  });

  it('validates delivery threshold policies', () => {
    const result = validatePluginConfig('logging', {
      delivery: {
        thresholds: {
          queueDepthPct: { warning: 55, critical: 92 },
          spilloverDepthPct: { warning: 2, critical: 15 },
          consecutiveFailures: { warning: 4, critical: 8 },
          dropRatePct: { warning: 1.5, critical: 6, minEvents: 250 },
          replayLagMs: { warning: 300000, critical: 1800000 },
          degradedDestinations: { warning: 1, critical: 3 },
        },
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects delivery threshold policies when critical is lower than warning', () => {
    const result = validatePluginConfig('logging', {
      delivery: {
        thresholds: {
          queueDepthPct: { warning: 80, critical: 70 },
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.message.includes('queueDepthPct.critical'))).toBe(true);
  });

  it('rejects spillover delivery config with an empty path', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
          },
        ],
      },
      delivery: {
        spillover: {
          enabled: true,
          path: '',
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/config/delivery/spillover/path',
      }),
    ]));
  });

  it('rejects negative shutdown flush timeout delivery config', () => {
    const result = validatePluginConfig('logging', {
      delivery: {
        shutdownFlushTimeoutMs: -1,
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/config/delivery/shutdownFlushTimeoutMs',
      }),
    ]));
  });

  it('rejects generic HTTP outputs that try to use object-batch json format', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
            format: 'json',
          },
        ],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/config',
        message: expect.stringContaining('reserved for partner profiles'),
      }),
    ]));
  });

  it('rejects Datadog helper site values that can rewrite the generated intake host', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            profile: 'datadog',
            datadog: {
              apiKey: 'dd-test-key',
              site: 'datadoghq.com@169.254.169.254',
            },
          },
        ],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/config',
        message: expect.stringContaining('logging.outputs.http[0].datadog.site must be one of'),
      }),
    ]));
  });

  it('validates destination templates and shared remote defaults', () => {
    const result = validatePluginConfig('logging', {
      remoteDefaults: {
        http: {
          timeoutMs: 4000,
          headers: {
            'x-default-header': 'default',
          },
          tls: {
            verify: false,
            serverName: 'collector.internal',
            ca: 'CA DATA',
          },
        },
        sinks: {
          'buffered-http': {
            profile: 'splunk-hec',
            config: {
              headers: {
                'x-sink-default': 'true',
              },
              tls: {
                ca: 'SINK CA DATA',
              },
            },
          },
        },
      },
      templates: {
        delivery: {
          buffered: {
            batch: {
              maxItems: 50,
            },
          },
        },
        outputs: {
          http: {
            datadogShared: {
              profile: 'datadog',
              datadog: {
                apiKey: 'dd-template-key',
              },
            },
          },
          otlp: {
            collectorShared: {
              url: 'https://collector.example.com/v1/logs',
              tls: {
                ca: 'OTLP CA DATA',
                serverName: 'collector.internal',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              type: 'buffered-http',
              config: {
                url: 'https://logs.example.com/services/collector/event',
                auth: {
                  type: 'header',
                  header: 'authorization',
                  scheme: 'Splunk',
                  value: 'splunk-template-secret',
                },
                tls: {
                  cert: 'CLIENT CERT DATA',
                  key: 'CLIENT KEY DATA',
                },
              },
            },
          },
        },
      },
      outputs: {
        http: [
          {
            template: 'datadogShared',
          },
        ],
        otlp: [
          {
            template: 'collectorShared',
          },
        ],
        sinks: [
          {
            template: 'splunkBuffered',
          },
        ],
      },
      delivery: {
        template: 'buffered',
      },
    });

    expect(result.valid).toBe(true);
  });

  it('validates enrichment profiles and processor templates', () => {
    const result = validatePluginConfig('logging', {
      templates: {
        enrichmentProfiles: {
          serviceShared: {
            staticFields: {
              team: 'platform',
              'deployment.tier': 'production',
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
                  { from: 'tenant', to: 'tenant.id', transforms: ['trim', 'lowercase'] },
                ],
              },
            },
          ],
        },
      },
      enrichment: {
        profiles: ['serviceShared'],
        staticFields: {
          region: 'us-east-1',
        },
      },
      processors: [
        {
          type: 'field-map',
          config: {
            mappings: [
              { from: 'statusCode', to: 'http.status.code', default: 200 },
            ],
          },
        },
      ],
    });

    expect(result.valid).toBe(true);
  });

  it('rejects processor template cycles', () => {
    const result = validatePluginConfig('logging', {
      templates: {
        processors: {
          outer: [{ template: 'inner' }],
          inner: [{ template: 'outer' }],
        },
      },
      processors: [
        {
          template: 'outer',
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.message).toContain('processor template cycle');
  });

  it('rejects unknown enrichment profiles', () => {
    const result = validatePluginConfig('logging', {
      enrichment: {
        profiles: ['missing-profile'],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.message).toContain('unknown enrichment profile');
  });

  it('accepts reusable redaction and masking profile assignments', () => {
    const result = validatePluginConfig('logging', {
      templates: {
        redactionProfiles: {
          serviceSafe: {
            baseProfile: 'strict',
            headers: ['authorization', 'x-api-key'],
            bodyFields: ['password'],
          },
        },
        maskingProfiles: {
          piiDefault: {
            enabled: true,
            builtinPatterns: ['email', { name: 'creditCard', mode: 'partial' }],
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
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects unknown reusable privacy profile references', () => {
    const result = validatePluginConfig('logging', {
      redaction: {
        template: 'missing-redaction-profile',
        masking: {
          template: 'missing-masking-profile',
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.message).toContain('unknown profile');
  });

  it('rejects invalid logging config', () => {
    const result = validatePluginConfig('logging', {
      level: 'verbose',
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.path.includes('/config/level'))).toBe(true);
  });

  it('rejects invalid logging output URLs', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'not-a-url',
          },
        ],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/config',
      }),
    ]));
  });

  it('rejects invalid logging routing selectors', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
            routing: {
              events: ['http.timeout'],
            },
          },
        ],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.path.includes('/config/outputs/http/0/routing/events/0'))).toBe(true);
  });

  it('allows auth configs that reference missing env vars so runtime posture can surface them', () => {
    delete process.env.MISSING_LOG_TOKEN;

    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
            auth: {
              type: 'bearer',
              tokenEnv: 'MISSING_LOG_TOKEN',
            },
          },
        ],
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects unknown destination template references', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            template: 'missing-template',
          },
        ],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.message).toContain('references unknown template');
  });

  it('allows partial mTLS configuration so runtime posture can mark it degraded', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
            tls: {
              cert: 'CERT DATA',
            },
          },
        ],
      },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects TLS config on non-https logging destinations', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        otlp: [
          {
            url: 'http://collector:4318/v1/logs',
            tls: {
              verify: false,
            },
          },
        ],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.message).toContain('requires an https:// destination');
  });

  it('accepts registered custom HTTP vendor profiles', () => {
    registerLoggingVendorProfile({
      type: 'partner-http',
      buildPayload({ event }) {
        return event.shaped;
      },
    });

    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            profile: 'partner-http',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
    });

    expect(result.valid).toBe(true);
  });

  it('rejects static fields that collide with canonical log fields', () => {
    const result = validatePluginConfig('logging', {
      enrichment: {
        staticFields: {
          requestId: 'shadowed',
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.message).toContain('reserved canonical log field');
  });

  it('rejects zero-valued delivery capacities that break runtime queues', () => {
    const result = validatePluginConfig('logging', {
      delivery: {
        queue: { maxItems: 0 },
        batch: { maxItems: 0, maxBytes: 0 },
        retry: { maxAttempts: 0, maxFailures: 0 },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.message.includes('minimum') || error.message.includes('>= 1'))).toBe(true);
  });

  it('treats unknown plugin names as pass-through', () => {
    const result = validatePluginConfig('custom-plugin', {
      arbitrary: true,
    });

    expect(result.valid).toBe(true);
  });
});

describe('validateRules', () => {
  it('accepts logging rules', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/orders', methods: ['POST'] },
        enabled: true,
      },
    ]);

    expect(result.valid).toBe(true);
  });

  it('accepts logging rules that reference shared enrichment profiles from the base config', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/orders', methods: ['POST'] },
        config: {
          enrichment: {
            profiles: ['serviceShared'],
          },
        },
      },
    ], {
      templates: {
        enrichmentProfiles: {
          serviceShared: {
            staticFields: {
              team: 'platform',
            },
          },
        },
      },
    });

    expect(result.valid).toBe(true);
  });

  it('accepts logging rules with guided delivery targets that reference configured destinations and templates', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/orders', methods: ['POST'] },
        delivery: {
          outputs: [
            { transport: 'http', destinationId: 'default-http' },
            { transport: 'http', template: 'route-template' },
          ],
        },
      },
    ], {
      outputs: {
        http: [
          { id: 'default-http', url: 'https://logs.example.com/default' },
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

    expect(result.valid).toBe(true);
  });

  it('rejects rules for removed plugins', () => {
    const result = validateRules([
      {
        plugin: 'removed-plugin',
        match: {},
      },
    ]);

    expect(result.valid).toBe(false);
  });

  it('rejects logging rules with invalid plugin config overrides', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/bad' },
        config: {
          trace: {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            headerPriority: [123 as any],
          },
        },
      },
    ]);

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.path).toContain('/rules/0');
  });

  it('rejects request-scoped logging overrides that mutate runtime-managed delivery topology', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/orders', methods: ['POST'] },
        config: {
          outputs: {
            http: [
              { id: 'per-request-http', url: 'https://logs.example.com/route-only' },
            ],
          },
          delivery: {
            queue: {
              overflow: 'block',
            },
          },
          audit: {
            templates: {
              outputs: {
                http: {
                  'route-template': {
                    url: 'https://logs.example.com/audit-template',
                  },
                },
              },
            },
          },
        },
      },
    ]);

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/rules/0/config/outputs',
        message: expect.stringContaining('rule.delivery.outputs'),
      }),
      expect.objectContaining({
        path: '/rules/0/config/delivery',
        message: expect.stringContaining('cannot change delivery'),
      }),
      expect.objectContaining({
        path: '/rules/0/config/audit/templates',
        message: expect.stringContaining('cannot redefine reusable templates'),
      }),
    ]));
  });

  it('rejects request-scoped presets that would require a different compiled runtime topology', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/orders', methods: ['POST'] },
        config: {
          preset: 'dev',
        },
      },
    ], {
      preset: 'service',
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/rules/0/config',
        message: expect.stringContaining('default local logger mode would change from shared-request-logger to dedicated'),
      }),
    ]));
  });

  it('surfaces invalid logging defaults as a rules-scoped validation error', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/orders', methods: ['POST'] },
      },
    ], {
      capture: {
        body: {
          maxSize: -1,
        },
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      expect.objectContaining({
        path: '/rules',
        message: expect.stringContaining('current logging defaults are invalid'),
      }),
    ]);
  });

  it('rejects logging rules with unknown guided delivery targets', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/bad' },
        delivery: {
          outputs: [
            { transport: 'http', destinationId: 'missing-http' },
          ],
        },
      },
    ], {
      outputs: {
        http: [
          { id: 'default-http', url: 'https://logs.example.com/default' },
        ],
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.path).toContain('/rules/0/delivery/outputs/0');
  });

  it('rejects logging rules with malformed path patterns', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/foo[' },
      },
    ]);

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.path).toContain('/rules/0/match/path');
  });

  it('rejects logging rules with invalid client IP matchers', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { clientIp: 'not-a-cidr' },
      },
    ]);

    expect(result.valid).toBe(false);
    expect(result.errors[0]?.path).toContain('/rules/0/match/clientIp');
  });
});

describe('getConfigDiagnostics', () => {
  it('suggests the closest vendor profile name for common typos', () => {
    const diagnostics = getConfigDiagnostics('logging', {
      preset: 'service',
      outputs: {
        http: [
          {
            profile: 'splunk_hec',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
    });

    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.groups).toEqual(expect.arrayContaining([
      expect.objectContaining({
        title: 'HTTP output #1',
        diagnostics: expect.arrayContaining([
          expect.objectContaining({
            code: 'unknown-profile',
            suggestion: 'Did you mean "splunk-hec"?',
          }),
        ]),
      }),
    ]));
  });

  it('turns malformed URL failures into plain-English diagnostics', () => {
    const diagnostics = getConfigDiagnostics('logging', {
      preset: 'service',
      outputs: {
        http: [
          {
            profile: 'generic',
            url: 'logs.example.com/intake',
          },
        ],
      },
    });

    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: 'invalid-url',
        message: expect.stringContaining('must start with http:// or https://'),
        suggestion: 'Enter a full URL such as https://logs.example.com/intake.',
      }),
    ]));
  });

  it('includes warnings for destinations that have compression disabled', () => {
    const diagnostics = getConfigDiagnostics('logging', {
      preset: 'service',
      outputs: {
        http: [
          {
            profile: 'generic',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
    });

    expect(diagnostics.summary.warningCount).toBeGreaterThan(0);
    expect(diagnostics.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        severity: 'warning',
        code: 'compression-disabled',
        suggestion: 'Set compression to "gzip" to reduce bandwidth and egress overhead.',
      }),
    ]));
  });

  it('keeps admin API key secret-source conflicts as validation errors', () => {
    const diagnostics = getConfigDiagnostics('bootstrap', {
      proxy: {
        target: 'http://localhost:8080',
      },
      admin: {
        auth: {
          apiKeys: [
            {
              name: 'primary',
              value: 'inline-secret',
              valueEnv: 'AETHEROS_ADMIN_KEY',
            },
          ],
        },
      },
    });

    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: 'invalid-secret-source',
        path: '/admin/auth/apiKeys/0',
        message: 'Admin API key #1 needs exactly one secret source: an inline value, an environment variable, or a file.',
        suggestion: 'Choose either value, valueEnv, or valueFile, and remove the others.',
      }),
    ]));
  });

  it('does not read admin secret files during draft diagnostics when secret resolution is disabled', () => {
    const diagnostics = getConfigDiagnostics('bootstrap', {
      proxy: {
        target: 'http://localhost:8080',
      },
      admin: {
        auth: {
          apiKeys: [
            {
              name: 'primary',
              valueFile: './missing-admin-key.txt',
            },
          ],
        },
      },
    }, {
      resolveSecretReferences: false,
    });

    expect(diagnostics.valid).toBe(true);
    expect(diagnostics.summary.errorCount).toBe(0);
  });

  it('surfaces conflicting rule delivery selectors instead of filtering them away', () => {
    const diagnostics = getConfigDiagnostics('bootstrap', {
      proxy: {
        target: 'http://localhost:8080',
      },
      rules: [
        {
          plugin: 'logging',
          match: { path: '/orders' },
          delivery: {
            outputs: [
              {
                transport: 'http',
                destinationId: 'primary-http',
                template: 'fallback-template',
              },
            ],
          },
        },
      ],
    });

    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: 'invalid-delivery-target',
        path: '/rules/0/delivery/outputs/0',
        message: 'Rule #1 delivery outputs #1 cannot include both destination Id and template.',
        suggestion: 'Set either destinationId or template, but not both.',
      }),
    ]));
  });
});
