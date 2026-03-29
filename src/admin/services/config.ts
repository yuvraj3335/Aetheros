import type { ConfigServiceContext } from '../context.js';
import type {
  ConfigGetResponse,
  ConfigSnapshotResponse,
  ConfigUpdateRequest,
  ConfigUpdateResponse,
  ConfigUnavailableResponse,
} from '../../shared/api-types.js';
import { getErrorMessage } from '../../utils/errors.js';
import { sanitizeAdminConfigView } from '../auth.js';
import { AdminServiceError } from './errors.js';
import { sanitizePluginConfigView } from './plugin-config-view.js';

export interface RuntimeConfigUpdate {
  timeout: number;
}

export interface ConfigService {
  getConfig(): ConfigGetResponse;
  updateRuntimeConfig(update: RuntimeConfigUpdate): Promise<ConfigUpdateResponse>;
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
  if (!Number.isInteger(timeout) || (timeout as number) < 0) {
    throw new AdminServiceError(400, 'proxy.timeout must be an integer >= 0');
  }

  return {
    timeout: timeout as number,
  };
}

export function createConfigService(ctx: ConfigServiceContext): ConfigService {
  function buildPluginConfigView(): ConfigSnapshotResponse['plugins'] {
    if (!ctx.config) {
      return {};
    }

    const pluginNames = new Set([
      ...Object.keys(ctx.config.plugins),
      ...ctx.registry.getAll().map((plugin) => plugin.metadata.name),
    ]);

    return Object.fromEntries(
      Array.from(pluginNames).map((name) => {
        const plugin = ctx.registry.get(name);
        const configured = ctx.config!.plugins[name as keyof typeof ctx.config.plugins];

        return [
          name,
          {
            enabled: plugin ? ctx.registry.isEnabled(name) : configured?.enabled ?? false,
            priority: plugin?.metadata.priority ?? configured?.priority ?? 0,
            config: plugin
              ? sanitizePluginConfigView(ctx.registry, name, ctx.registry.getConfig(name))
              : configured?.config ?? {},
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
  };
}
