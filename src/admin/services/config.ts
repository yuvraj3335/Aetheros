import type { ConfigServiceContext } from '../context.js';
import type {
  ConfigExportResponse,
  ConfigGetResponse,
  ConfigImportRequest,
  ConfigImportResponse,
  ConfigValidateRequest,
  ConfigValidationResponse,
  ConfigSnapshotResponse,
  ConfigUpdateRequest,
  ConfigUpdateResponse,
  ConfigUnavailableResponse,
} from '../../shared/api-types.js';
import type { ConfigExportFormat, ConfigImportFormat } from '../../config/interop.js';
import { exportLoggingConfig, importLoggingConfig } from '../../config/interop.js';
import { getConfigDiagnostics, type ConfigValidationScope } from '../../config/diagnostics.js';
import { MAX_PROXY_TIMEOUT_MS } from '../../config/schema.js';
import { sanitizeLoggingConfigView } from '../../plugins/logging/config-resolution.js';
import type { LoggingConfig } from '../../plugins/logging/types.js';
import { getErrorMessage } from '../../utils/errors.js';
import { sanitizeAdminConfigView } from '../auth.js';
import { AdminServiceError } from './errors.js';
import { sanitizePluginConfigView } from './plugin-config-view.js';

export interface RuntimeConfigUpdate {
  timeout: number;
}

export interface RuntimeConfigValidation {
  scope: ConfigValidationScope;
  config: Record<string, unknown>;
}

const CONFIG_IMPORT_FORMATS: readonly ConfigImportFormat[] = ['otel', 'fluentbit', 'yaml', 'json'];
const CONFIG_EXPORT_FORMATS: readonly ConfigExportFormat[] = ['otel', 'yaml', 'json'];
const CONFIG_VALIDATE_SCOPES: readonly ConfigValidationScope[] = ['bootstrap', 'logging'];

export interface ConfigService {
  getConfig(): ConfigGetResponse;
  updateRuntimeConfig(update: RuntimeConfigUpdate): Promise<ConfigUpdateResponse>;
  importConfig(request: ConfigImportRequest): ConfigImportResponse;
  exportConfig(format: ConfigExportFormat): ConfigExportResponse;
  validateConfigDraft(request: RuntimeConfigValidation): ConfigValidationResponse;
}

export function buildRuntimeConfigUpdateRequest(path: string, value: string): ConfigUpdateRequest {
  if (path !== 'proxy.timeout') {
    throw new AdminServiceError(400, 'Only proxy.timeout can be updated at runtime');
  }

  const body: Record<string, unknown> = {};
  let current: Record<string, unknown> = body;
  const parts = path.split('.');

  for (let index = 0; index < parts.length - 1; index += 1) {
    const nested: Record<string, unknown> = {};
    current[parts[index]] = nested;
    current = nested;
  }

  let parsed: unknown = value;
  if (value === 'true') {
    parsed = true;
  } else if (value === 'false') {
    parsed = false;
  } else {
    const numeric = Number(value);
    if (value.trim() !== '' && Number.isFinite(numeric)) {
      parsed = numeric;
    }
  }

  current[parts[parts.length - 1]] = parsed;
  return body as ConfigUpdateRequest;
}

export function resolveRuntimeConfigUpdate(body: unknown): RuntimeConfigUpdate {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AdminServiceError(400, 'Request body must be a JSON object');
  }

  const bodyRecord = body as Record<string, unknown>;
  const topLevelKeys = Object.keys(bodyRecord);
  if (topLevelKeys.length !== 1 || topLevelKeys[0] !== 'proxy') {
    throw new AdminServiceError(400, 'Only proxy.timeout can be updated at runtime');
  }

  const proxyUpdate = bodyRecord.proxy;
  if (!proxyUpdate || typeof proxyUpdate !== 'object' || Array.isArray(proxyUpdate)) {
    throw new AdminServiceError(400, 'proxy must be a JSON object');
  }

  const proxyKeys = Object.keys(proxyUpdate);
  if (proxyKeys.length !== 1 || proxyKeys[0] !== 'timeout') {
    throw new AdminServiceError(400, 'Only proxy.timeout can be updated at runtime');
  }

  const timeout = (proxyUpdate as Record<string, unknown>).timeout;
  if (
    !Number.isInteger(timeout)
    || (timeout as number) < 0
    || (timeout as number) > MAX_PROXY_TIMEOUT_MS
  ) {
    throw new AdminServiceError(
      400,
      `proxy.timeout must be an integer between 0 and ${MAX_PROXY_TIMEOUT_MS}`,
    );
  }

  return {
    timeout: timeout as number,
  };
}

export function resolveConfigImportRequest(body: unknown): ConfigImportRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AdminServiceError(400, 'Request body must be a JSON object');
  }

  const format = typeof (body as { format?: unknown }).format === 'string'
    ? (body as { format: string }).format.trim().toLowerCase()
    : '';
  if (!CONFIG_IMPORT_FORMATS.includes(format as ConfigImportFormat)) {
    throw new AdminServiceError(400, `format must be one of: ${CONFIG_IMPORT_FORMATS.join(', ')}`);
  }

  const content = typeof (body as { content?: unknown }).content === 'string'
    ? (body as { content: string }).content
    : '';
  if (!content.trim()) {
    throw new AdminServiceError(400, 'content must be a non-empty string');
  }

  return {
    format: format as ConfigImportFormat,
    content,
  };
}

export function resolveConfigExportFormat(value: string): ConfigExportFormat {
  const format = value.trim().toLowerCase();
  if (!CONFIG_EXPORT_FORMATS.includes(format as ConfigExportFormat)) {
    throw new AdminServiceError(400, `format must be one of: ${CONFIG_EXPORT_FORMATS.join(', ')}`);
  }

  return format as ConfigExportFormat;
}

export function resolveConfigValidationRequest(body: unknown): ConfigValidateRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AdminServiceError(400, 'Request body must be a JSON object');
  }

  const scope = typeof (body as { scope?: unknown }).scope === 'string'
    ? (body as { scope: string }).scope.trim().toLowerCase()
    : '';
  if (!CONFIG_VALIDATE_SCOPES.includes(scope as ConfigValidationScope)) {
    throw new AdminServiceError(400, `scope must be one of: ${CONFIG_VALIDATE_SCOPES.join(', ')}`);
  }

  const config = (body as { config?: unknown }).config;
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new AdminServiceError(400, 'config must be a JSON object');
  }

  return {
    scope: scope as ConfigValidationScope,
    config: config as Record<string, unknown>,
  };
}

export function createConfigService(ctx: ConfigServiceContext): ConfigService {
  function sanitizeStoredPluginConfig(name: string, config: Record<string, unknown> | undefined): Record<string, unknown> {
    if (!config) {
      return {};
    }

    if (name === 'logging') {
      return sanitizeLoggingConfigView(config as LoggingConfig) as Record<string, unknown>;
    }

    return config;
  }

  function getLoggingConfigForExport(): LoggingConfig {
    const plugin = ctx.plugins.get('logging');
    if (plugin) {
      return structuredClone(plugin.getConfig()) as LoggingConfig;
    }

    const storedConfig = ctx.config?.plugins.logging?.config;
    if (storedConfig && typeof storedConfig === 'object' && !Array.isArray(storedConfig)) {
      return structuredClone(storedConfig) as LoggingConfig;
    }

    throw new AdminServiceError(404, 'Logging plugin not found');
  }

  function buildPluginConfigView(): ConfigSnapshotResponse['plugins'] {
    if (!ctx.config) {
      return {};
    }

    const pluginNames = new Set([
      ...Object.keys(ctx.config.plugins),
      ...ctx.plugins.list().map((plugin) => plugin.metadata.name),
    ]);

    return Object.fromEntries(
      Array.from(pluginNames).map((name) => {
        const plugin = ctx.plugins.get(name);
        const configured = ctx.config!.plugins[name as keyof typeof ctx.config.plugins];

        return [
          name,
          {
            enabled: plugin ? plugin.isEnabled() : configured?.enabled ?? false,
            priority: plugin?.metadata.priority ?? configured?.priority ?? 0,
            config: plugin
              ? sanitizePluginConfigView(plugin, plugin.getConfig())
              : sanitizeStoredPluginConfig(name, configured?.config),
          },
        ];
      }),
    );
  }

  return {
    getConfig(): ConfigGetResponse {
      if (!ctx.config) {
        return {
          message: 'No bootstrap config loaded (server started programmatically)',
        } satisfies ConfigUnavailableResponse;
      }

      return {
        server: ctx.config.server,
        proxy: {
          target: ctx.config.proxy.target,
          timeout: ctx.config.proxy.timeout,
          changeOrigin: ctx.config.proxy.changeOrigin,
          xfwd: ctx.config.proxy.xfwd,
          allowInternalTargets: ctx.config.proxy.allowInternalTargets === true,
        },
        admin: sanitizeAdminConfigView(ctx.config.admin),
        plugins: buildPluginConfigView(),
        rules: ctx.getRules(),
      } satisfies ConfigSnapshotResponse;
    },

    async updateRuntimeConfig(update: RuntimeConfigUpdate): Promise<ConfigUpdateResponse> {
      if (!ctx.config) {
        throw new AdminServiceError(400, 'No bootstrap config loaded; cannot update global config');
      }

      if (!ctx.proxyConfigUpdater) {
        throw new AdminServiceError(501, 'Runtime proxy config updates are not enabled for this admin server');
      }

      try {
        await ctx.proxyConfigUpdater({ timeout: update.timeout });
        ctx.config.proxy.timeout = update.timeout;
        ctx.runtimeMetrics?.recordConfigMutation('runtime-update');
      } catch (error) {
        throw new AdminServiceError(500, `Failed to apply proxy config: ${getErrorMessage(error)}`);
      }

      return {
        ok: true,
        config: {
          proxy: {
            timeout: ctx.config.proxy.timeout,
          },
        },
      };
    },

    importConfig(request: ConfigImportRequest): ConfigImportResponse {
      try {
        return importLoggingConfig(request.format, request.content);
      } catch (error) {
        throw new AdminServiceError(400, `Failed to import config: ${getErrorMessage(error)}`);
      }
    },

    exportConfig(format: ConfigExportFormat): ConfigExportResponse {
      try {
        return exportLoggingConfig(format, getLoggingConfigForExport());
      } catch (error) {
        if (error instanceof AdminServiceError) {
          throw error;
        }
        throw new AdminServiceError(400, `Failed to export config: ${getErrorMessage(error)}`);
      }
    },

    validateConfigDraft(request: RuntimeConfigValidation): ConfigValidationResponse {
      const diagnostics = getConfigDiagnostics(request.scope, request.config, {
        resolveSecretReferences: false,
      });
      ctx.runtimeMetrics?.recordValidationErrors(request.scope, diagnostics.summary.errorCount);
      return diagnostics;
    },
  };
}
