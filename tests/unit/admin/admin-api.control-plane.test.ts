import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { load } from 'js-yaml';
import { MAX_PROXY_TIMEOUT_MS } from '../../../src/config/schema.js';
import { verifyAdminAuditEntryHmac } from '../../../src/admin/audit-log.js';
import {
  createGeneratedTlsAssets,
  type GeneratedTlsAssets,
} from '../../fixtures/tls-assets.js';
import {
  createAdminApiHarness,
  expectApiErrorResponse,
  type AdminApiHarness,
} from './admin-api.helpers.js';

describe('Admin API control plane', () => {
  let harness: AdminApiHarness;
  let tlsAssets: GeneratedTlsAssets | null = null;
  let auditDir: string | null = null;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
    tlsAssets?.cleanup();
    tlsAssets = null;
    if (auditDir) {
      fs.rmSync(auditDir, { recursive: true, force: true });
      auditDir = null;
    }
  });

  it('returns health status', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'ok',
      plugins: 1,
      upstreamReachable: null,
    });
  }, 10_000);

  it('allows same-origin and allowlisted CORS preflight requests', async () => {
    let res = await harness.admin.fastify.inject({
      method: 'OPTIONS',
      url: '/health',
      headers: {
        host: 'admin.aetheros.test',
        origin: 'http://admin.aetheros.test',
        'access-control-request-method': 'GET',
      },
    });

    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://admin.aetheros.test');
    expect(res.headers['access-control-allow-methods']).toContain('GET');

    harness.config.admin.http = {
      cors: {
        allowedOrigins: ['https://ops.example.com'],
      },
    };
    await harness.restartAdmin();

    res = await harness.admin.fastify.inject({
      method: 'OPTIONS',
      url: '/health',
      headers: {
        host: 'admin.internal.test',
        origin: 'https://ops.example.com',
        'access-control-request-method': 'GET',
      },
    });

    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://ops.example.com');
  });

  it('rejects cross-origin CORS preflight requests that are not allowlisted', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'OPTIONS',
      url: '/health',
      headers: {
        host: 'admin.aetheros.test',
        origin: 'https://evil.example.com',
        'access-control-request-method': 'GET',
      },
    });

    expect(res.statusCode).toBe(404);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('adds default security headers to admin responses and HSTS when TLS is enabled', async () => {
    let res = await harness.admin.fastify.inject({ method: 'GET', url: '/health' });

    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    expect(res.headers['strict-transport-security']).toBeUndefined();

    tlsAssets = createGeneratedTlsAssets();
    harness.config.admin.auth = {
      mtls: {
        certFile: tlsAssets.serverCertPath,
        keyFile: tlsAssets.serverKeyPath,
        caFile: tlsAssets.caCertPath,
      },
    };
    await harness.restartAdmin();

    res = await harness.admin.fastify.inject({ method: 'GET', url: '/health' });
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
  });

  it('rejects oversized admin request bodies with 413', async () => {
    harness.config.admin.http = {
      bodyLimitBytes: 256,
    };
    await harness.restartAdmin();

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/import',
      payload: {
        format: 'yaml',
        content: 'x'.repeat(1024),
      },
    });

    expect(res.statusCode).toBe(413);
  });

  it('lists plugins', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      expect.objectContaining({
        name: 'logging',
        enabled: true,
      }),
    ]);
  });

  it('returns plugin details and runtime state', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      name: 'logging',
      config: { preset: 'service' },
      runtime: { mode: 'ok' },
    });
  });

  it('uses public plugin config views when a plugin exposes them', async () => {
    harness.plugin.getPublicConfig = vi.fn(() => ({
      token: '[REDACTED]',
    }));

    const pluginRes = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });
    expect(pluginRes.statusCode).toBe(200);
    expect(pluginRes.json().config).toEqual({
      token: '[REDACTED]',
    });

    const configRes = await harness.admin.fastify.inject({ method: 'GET', url: '/config' });
    expect(configRes.statusCode).toBe(200);
    expect(configRes.json().plugins.logging.config).toEqual({
      token: '[REDACTED]',
    });
  });

  it('exports the raw logging config even when the public plugin view is redacted', async () => {
    await harness.registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        http: [
          {
            id: 'secure-http',
            url: 'https://logs.example.com/intake',
            auth: {
              type: 'bearer',
              token: 'super-secret-token',
            },
          },
        ],
      },
    });
    harness.plugin.getPublicConfig = vi.fn(() => ({
      outputs: {
        http: [
          {
            auth: {
              token: '[REDACTED]',
            },
          },
        ],
      },
    }));

    const configRes = await harness.admin.fastify.inject({ method: 'GET', url: '/config' });
    expect(configRes.statusCode).toBe(200);
    expect(configRes.json().plugins.logging.config.outputs.http[0].auth.token).toBe('[REDACTED]');

    const exportRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/config/export/json',
    });

    expect(exportRes.statusCode).toBe(200);
    const exported = exportRes.json() as {
      content: string;
    };
    const parsed = JSON.parse(exported.content) as {
      outputs: {
        http: Array<{
          auth: {
            token: string;
          };
        }>;
      };
    };

    expect(parsed.outputs.http[0]?.auth.token).toBe('super-secret-token');
    expect(exported.content).not.toContain('[REDACTED]');
  });

  it('executes runtime actions for the logging plugin', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/runtime/actions/pause',
      payload: { channel: 'default', transport: 'http', destinationId: 'dest-1' },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.plugin.controlRuntime).toHaveBeenCalledWith('pause', {
      channel: 'default',
      transport: 'http',
      destinationId: 'dest-1',
    });
  });

  it('runs preflight checks for the logging plugin', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/preflight',
      payload: {
        config: { preset: 'service' },
        includeConnectivity: true,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.plugin.controlRuntime).toHaveBeenCalledWith('preflight', {
      config: { preset: 'service' },
      includeConnectivity: true,
    });
  });

  it('updates plugin config', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/plugins/logging/config',
      payload: { preset: 'dev' },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.registry.getConfig('logging')).toEqual({ preset: 'dev' });
    expect(harness.config.plugins.logging?.config).toEqual({ preset: 'dev' });
  });

  it('writes a signed audit-log entry for successful admin mutations', async () => {
    auditDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-route-'));
    const auditFilePath = path.join(auditDir, 'admin-audit.log');
    harness.config.admin.auditHmacSecret = 'audit-secret';
    harness.config.admin.audit = {
      filePath: auditFilePath,
      maxSizeBytes: 4096,
    };
    await harness.restartAdmin();

    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      remoteAddress: '203.0.113.42',
      payload: {
        proxy: {
          timeout: 4500,
        },
      },
    });

    expect(res.statusCode).toBe(200);

    const lines = fs.readFileSync(auditFilePath, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]) as {
      actor: string;
      action: string;
      before: { proxy: { timeout: number } };
      after: { proxy: { timeout: number } };
      sourceIp: string;
      hmac: string;
      timestamp: string;
    };

    expect(entry).toMatchObject({
      actor: 'anonymous',
      action: 'updateConfig',
      before: {
        proxy: {
          timeout: 30000,
        },
      },
      after: {
        proxy: {
          timeout: 4500,
        },
      },
      sourceIp: '203.0.113.42',
    });
    expect(verifyAdminAuditEntryHmac(entry, 'audit-secret')).toBe(true);
  });

  it('does not write an audit-log entry for non-mutating plugin preflight checks', async () => {
    auditDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-preflight-'));
    const auditFilePath = path.join(auditDir, 'admin-audit.log');
    harness.config.admin.auditHmacSecret = 'audit-secret';
    harness.config.admin.audit = {
      filePath: auditFilePath,
      maxSizeBytes: 4096,
    };
    await harness.restartAdmin();

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/preflight',
      payload: {
        config: { preset: 'service' },
        includeConnectivity: true,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(fs.existsSync(auditFilePath)).toBe(false);
  });

  it('lists built-in recipes and applies them through /recipes/apply', async () => {
    const listRes = await harness.admin.fastify.inject({ method: 'GET', url: '/recipes' });

    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().recipes).toHaveLength(7);
    expect(listRes.json().recipes.map((recipe: { id: string }) => recipe.id)).toEqual([
      'local-dev',
      'datadog',
      'elastic',
      'loki',
      'otlp-collector',
      'compliance-audit',
      'high-volume-production',
    ]);

    const applyRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      payload: {
        recipeId: 'datadog',
        actor: 'operator-ui',
      },
    });

    expect(applyRes.statusCode).toBe(200);
    expect(applyRes.json()).toMatchObject({
      ok: true,
      recipe: {
        id: 'datadog',
        name: 'Send to Datadog',
      },
      config: expect.objectContaining({
        schemaProfile: 'ecs',
        outputs: expect.objectContaining({
          http: expect.arrayContaining([
            expect.objectContaining({
              profile: 'datadog',
            }),
          ]),
        }),
      }),
    });
    expect(harness.registry.getConfig('logging')).toMatchObject({
      schemaProfile: 'ecs',
      outputs: expect.objectContaining({
        http: expect.arrayContaining([
          expect.objectContaining({
            profile: 'datadog',
          }),
        ]),
      }),
    });
  });

  it('lists redacted config revision history and diff details', async () => {
    harness.plugin.getPublicConfig = vi.fn((cfg) => ({
      preset: cfg.preset,
      level: cfg.level,
      authValue: cfg.outputs?.http?.[0]?.auth?.value ? '[REDACTED]' : undefined,
    }));

    await harness.registry.updateConfig('logging', {
      preset: 'service',
      level: 'debug',
      outputs: {
        http: [
          {
            id: 'primary-http',
            url: 'https://logs.example.com/intake',
            auth: {
              type: 'header',
              header: 'x-api-key',
              value: 'secret-token',
            },
          },
        ],
      },
    }, {
      source: 'operator-ui',
      actor: 'operator-ui',
      changeSummary: 'Enable debug logging',
    });

    const historyRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history',
    });
    expect(historyRes.statusCode).toBe(200);
    const historyBody = historyRes.json();
    expect(historyBody.totalRevisions).toBe(2);
    expect(historyBody.currentRevisionId).toBe('logging-cfg-2');
    expect(historyBody.revisions[0]).toMatchObject({
      id: 'logging-cfg-2',
      source: 'operator-ui',
      actor: 'operator-ui',
      changeSummary: 'Enable debug logging',
      isCurrent: true,
    });

    const revisionRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history/logging-cfg-2',
    });
    expect(revisionRes.statusCode).toBe(200);
    expect(revisionRes.json().revision.config).toEqual({
      preset: 'service',
      level: 'debug',
      authValue: '[REDACTED]',
    });

    const diffRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history/diff?from=logging-cfg-1&to=logging-cfg-2',
    });
    expect(diffRes.statusCode).toBe(200);
    const diffBody = diffRes.json();
    expect(diffBody.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'level', kind: 'added', after: 'debug' }),
      expect.objectContaining({ path: 'authValue', kind: 'added', after: '[REDACTED]' }),
    ]));
    expect(JSON.stringify(diffBody)).not.toContain('secret-token');
  });

  it('applies and rolls back config revisions through history endpoints', async () => {
    const applyRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/apply',
      payload: {
        config: { preset: 'dev', level: 'debug' },
        actor: 'operator-ui',
        changeSummary: 'Promote debug preset',
      },
    });

    expect(applyRes.statusCode).toBe(200);
    expect(applyRes.json()).toMatchObject({
      ok: true,
      revision: expect.objectContaining({
        id: 'logging-cfg-2',
        source: 'operator-ui',
        actor: 'operator-ui',
        changeSummary: 'Promote debug preset',
      }),
      configHistory: expect.objectContaining({
        currentRevisionId: 'logging-cfg-2',
        totalRevisions: 2,
      }),
    });
    expect(harness.registry.getConfig('logging')).toEqual({ preset: 'dev', level: 'debug' });
    expect(harness.config.plugins.logging?.config).toEqual({ preset: 'dev', level: 'debug' });

    const rollbackRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/logging-cfg-1/rollback',
      payload: {
        actor: 'operator-ui',
        changeSummary: 'Restore service preset',
      },
    });

    expect(rollbackRes.statusCode).toBe(200);
    expect(rollbackRes.json()).toMatchObject({
      ok: true,
      rolledBackToRevisionId: 'logging-cfg-1',
      revision: expect.objectContaining({
        id: 'logging-cfg-3',
        source: 'rollback',
        actor: 'operator-ui',
        rollbackTargetId: 'logging-cfg-1',
        changeSummary: 'Restore service preset',
      }),
      configHistory: expect.objectContaining({
        currentRevisionId: 'logging-cfg-3',
        totalRevisions: 3,
      }),
    });
    expect(harness.registry.getConfig('logging')).toEqual({ preset: 'service' });
    expect(harness.config.plugins.logging?.config).toEqual({ preset: 'service' });
  });

  it('enables and disables plugins', async () => {
    let res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/disable',
    });

    expect(res.statusCode).toBe(200);
    expect(harness.registry.isEnabled('logging')).toBe(false);

    res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/enable',
    });

    expect(res.statusCode).toBe(200);
    expect(harness.registry.isEnabled('logging')).toBe(true);
  });

  it('returns merged config without legacy store fields', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/config' });
    const legacyField = ['red', 'is'].join('');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      server: harness.config.server,
      proxy: harness.config.proxy,
      admin: harness.config.admin,
      plugins: {
        logging: {
          enabled: true,
          priority: 90,
          config: { preset: 'service' },
        },
      },
      rules: [],
    });
    expect((res.json() as Record<string, unknown>)[legacyField]).toBeUndefined();
  });

  it('updates proxy timeout through /config', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
    expect(harness.config.proxy.timeout).toBe(5000);
  });

  it('rejects proxy timeouts above the supported runtime range through /config', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: MAX_PROXY_TIMEOUT_MS + 1,
        },
      },
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: `Request body field "proxy.timeout" must be <= ${MAX_PROXY_TIMEOUT_MS}`,
    });
    expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
  });

  it('returns structured diagnostics through /config/validate', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/validate',
      payload: {
        scope: 'logging',
        config: {
          preset: 'service',
          outputs: {
            http: [
              {
                profile: 'splunk_hec',
                url: 'logs.example.com/intake',
              },
            ],
          },
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      scope: 'logging',
      valid: false,
      summary: expect.objectContaining({
        errorCount: expect.any(Number),
        warningCount: expect.any(Number),
      }),
      groups: expect.arrayContaining([
        expect.objectContaining({
          title: 'HTTP output #1',
          diagnostics: expect.arrayContaining([
            expect.objectContaining({
              suggestion: 'Did you mean "splunk-hec"?',
            }),
          ]),
        }),
      ]),
    });
  });

  it('imports external config drafts through /config/import', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/import',
      payload: {
        format: 'otel',
        content: `
exporters:
  otlphttp/main:
    endpoint: https://otel.example.com
service:
  pipelines:
    logs:
      exporters: [otlphttp/main]
`,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      format: 'otel',
      config: {
        preset: 'service',
        schemaProfile: 'otel-flat',
        outputs: {
          otlp: [
            expect.objectContaining({
              id: 'otlphttp-main',
              url: 'https://otel.example.com/v1/logs',
            }),
          ],
        },
      },
    });
  });

  it('exports the current logging config through /config/export/:format', async () => {
    await harness.registry.updateConfig('logging', {
      preset: 'service',
      outputs: {
        http: [
          {
            id: 'datadog-main',
            profile: 'datadog',
            url: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
            datadog: {
              apiKeyEnv: 'DD_API_KEY',
            },
          },
        ],
      },
    });

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/config/export/otel',
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      format: string;
      content: string;
    };
    const parsed = load(body.content) as {
      exporters: Record<string, { api?: { key?: string } }>;
    };

    expect(body.format).toBe('otel');
    expect(parsed.exporters['datadog/datadog-main']).toMatchObject({
      api: {
        key: '${env:DD_API_KEY}',
      },
    });
  });

  it('accepts valid logging config update at PUT /plugins/logging/config', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/plugins/logging/config',
      payload: { preset: 'dev', level: 'debug' },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.plugin.onDestroy).toHaveBeenCalled();
    expect(harness.plugin.onInit).toHaveBeenLastCalledWith(
      expect.objectContaining({ preset: 'dev', level: 'debug' }),
    );
  });

  it('rejects invalid logging config update with validation error', async () => {
    vi.mocked(harness.plugin.onInit!).mockRejectedValueOnce(new Error('invalid config'));
    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/plugins/logging/config',
      payload: { preset: 'nonexistent' },
    });

    expect(res.statusCode).toBe(400);
  });

  it('sanitizes uncaught admin errors and logs the original error server-side', async () => {
    harness.admin.fastify.get('/__test/unhandled-error', async () => {
      const error = new Error('database password leaked');
      Object.assign(error, {
        statusCode: 418,
        internalField: 'super-secret',
      });
      throw error;
    });

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/__test/unhandled-error',
    });

    expect(res.statusCode).toBe(500);
    expectApiErrorResponse(res.json(), {
      code: 'internal_error',
      message: 'Internal server error',
    });
    expect(res.body).not.toContain('database password leaked');
    expect(res.body).not.toContain('super-secret');
    expect(res.body).not.toContain('internalField');
    expect(res.body).not.toContain('statusCode');

    expect(harness.adminLogger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        err: expect.objectContaining({
          message: 'database password leaked',
          statusCode: 418,
          internalField: 'super-secret',
        }),
        method: 'GET',
        route: '/__test/unhandled-error',
        url: '/__test/unhandled-error',
        requestId: expect.any(String),
      }),
      'Unhandled admin API error',
    );
  });
});
