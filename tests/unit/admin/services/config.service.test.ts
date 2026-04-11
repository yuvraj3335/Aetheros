import { load } from 'js-yaml';
import { describe, expect, it, vi } from 'vitest';
import {
  buildRuntimeConfigUpdateRequest,
  createConfigService,
  resolveConfigExportFormat,
  resolveConfigImportRequest,
  resolveRuntimeConfigUpdate,
} from '../../../../src/admin/services/config.js';
import { MAX_PROXY_TIMEOUT_MS } from '../../../../src/config/schema.js';
import { createBaseConfig, createMockPluginCatalog, createPluginCatalogWithLogging } from './helpers.js';

describe('config service', () => {
  it('returns a merged config snapshot with public plugin config views', () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    plugin.getPublicConfig = vi.fn(() => ({
      token: '[REDACTED]',
    }));

    const service = createConfigService({
      plugins,
      config: createBaseConfig(),
      getRules: () => [],
      proxyConfigUpdater: vi.fn(),
    });

    expect(service.getConfig()).toMatchObject({
      proxy: {
        allowInternalTargets: false,
      },
      plugins: {
        logging: {
          config: {
            token: '[REDACTED]',
          },
        },
      },
    });
  });

  it('redacts stored logging config even when the runtime plugin is unavailable', () => {
    const config = createBaseConfig();
    config.plugins.logging = {
      enabled: true,
      priority: 90,
      config: {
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
      },
    };

    const service = createConfigService({
      plugins: createMockPluginCatalog([]),
      config,
      getRules: () => [],
      proxyConfigUpdater: vi.fn(),
    });

    expect(service.getConfig()).toMatchObject({
      plugins: {
        logging: {
          config: {
            outputs: {
              http: [
                {
                  auth: {
                    token: '[REDACTED]',
                  },
                },
              ],
            },
          },
        },
      },
    });
  });

  it('updates proxy timeout through the injected runtime updater', async () => {
    const { plugins } = createPluginCatalogWithLogging();
    const config = createBaseConfig();
    const proxyConfigUpdater = vi.fn().mockResolvedValue(undefined);
    const service = createConfigService({
      plugins,
      config,
      getRules: () => [],
      proxyConfigUpdater,
    });

    await expect(service.updateRuntimeConfig({ timeout: 5000 })).resolves.toMatchObject({
      ok: true,
      config: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(proxyConfigUpdater).toHaveBeenCalledWith({ timeout: 5000 });
    expect(config.proxy.timeout).toBe(5000);
  });

  it('shares the runtime config path rule with the CLI helper', () => {
    const body = buildRuntimeConfigUpdateRequest('proxy.timeout', '5000');
    expect(resolveRuntimeConfigUpdate(body)).toEqual({ timeout: 5000 });
    expect(() => resolveRuntimeConfigUpdate({
      proxy: {
        timeout: MAX_PROXY_TIMEOUT_MS + 1,
      },
    })).toThrow(`proxy.timeout must be an integer between 0 and ${MAX_PROXY_TIMEOUT_MS}`);
    expect(() => buildRuntimeConfigUpdateRequest('plugins.logging.level', 'debug')).toThrow(
      'Only proxy.timeout can be updated at runtime',
    );
  });

  it('validates import/export request payloads with friendly errors', () => {
    expect(resolveConfigImportRequest({
      format: 'otel',
      content: 'exporters: {}',
    })).toEqual({
      format: 'otel',
      content: 'exporters: {}',
    });
    expect(resolveConfigExportFormat('yaml')).toBe('yaml');
    expect(() => resolveConfigImportRequest({ format: 'toml', content: 'x' })).toThrow(
      'format must be one of: otel, fluentbit, yaml, json',
    );
    expect(() => resolveConfigImportRequest({ format: 'json', content: '   ' })).toThrow(
      'content must be a non-empty string',
    );
    expect(() => resolveConfigExportFormat('toml')).toThrow(
      'format must be one of: otel, yaml, json',
    );
  });

  it('imports external configs into Aetheros logging drafts through the config service', () => {
    const { plugins } = createPluginCatalogWithLogging();
    const service = createConfigService({
      plugins,
      config: createBaseConfig(),
      getRules: () => [],
      proxyConfigUpdater: vi.fn(),
    });

    const imported = service.importConfig({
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
    });

    expect(imported).toMatchObject({
      format: 'otel',
      config: {
        preset: 'service',
        schemaProfile: 'otel-flat',
        outputs: {
          otlp: [
            {
              id: 'otlphttp-main',
              url: 'https://otel.example.com/v1/logs',
            },
          ],
        },
      },
    });
  });

  it('exports the current logging config through the config service', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    await plugin.updateConfig({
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

    const service = createConfigService({
      plugins,
      config: createBaseConfig(),
      getRules: () => [],
      proxyConfigUpdater: vi.fn(),
    });

    const exported = service.exportConfig('otel');
    const parsed = load(exported.content) as {
      exporters: Record<string, { api?: { key?: string } }>;
    };

    expect(exported.format).toBe('otel');
    expect(parsed.exporters['datadog/datadog-main']).toMatchObject({
      api: {
        key: '${env:DD_API_KEY}',
      },
    });
  });

  it('exports the raw logging config instead of the redacted public view', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    await plugin.updateConfig({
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
    plugin.getPublicConfig = vi.fn(() => ({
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

    const service = createConfigService({
      plugins,
      config: createBaseConfig(),
      getRules: () => [],
      proxyConfigUpdater: vi.fn(),
    });

    const exported = service.exportConfig('json');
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

  it('exports the stored logging config when the runtime plugin is unavailable', () => {
    const config = createBaseConfig();
    config.plugins.logging = {
      enabled: true,
      priority: 90,
      config: {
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
      },
    };

    const service = createConfigService({
      plugins: createMockPluginCatalog([]),
      config,
      getRules: () => [],
      proxyConfigUpdater: vi.fn(),
    });

    const exported = service.exportConfig('json');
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
  });

  it('returns structured validation diagnostics for logging drafts', () => {
    const { plugins } = createPluginCatalogWithLogging();
    const service = createConfigService({
      plugins,
      config: createBaseConfig(),
      getRules: () => [],
      proxyConfigUpdater: vi.fn(),
    });

    const validation = service.validateConfigDraft({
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
    });

    expect(validation.valid).toBe(false);
    expect(validation.summary.errorCount).toBeGreaterThan(0);
    expect(validation.groups).toEqual(expect.arrayContaining([
      expect.objectContaining({
        title: 'HTTP output #1',
        diagnostics: expect.arrayContaining([
          expect.objectContaining({
            suggestion: 'Did you mean "splunk-hec"?',
          }),
        ]),
      }),
    ]));
  });
});
