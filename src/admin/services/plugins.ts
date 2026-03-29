import type { PluginServiceContext } from '../context.js';
import type { ConfigRevisionMetadata, PluginConfigRevision } from '../../plugins/config-revision-types.js';
import type {
  AnyPluginDetailResponse,
  PluginConfigHistoryApplyRequest,
  PluginConfigMutationResponse,
  PluginConfigRollbackRequest,
  PluginConfigRollbackResponse,
  PluginPreflightResponse,
  PluginsListResponse,
  PluginToggleResponse,
} from '../../shared/api-types.js';
import { getErrorMessage } from '../../utils/errors.js';
import { AdminServiceError } from './errors.js';
import type { ConfigHistoryService } from './config-history.js';
import { sanitizePluginConfigView } from './plugin-config-view.js';

export interface PluginService {
  listPlugins(): PluginsListResponse;
  getPluginDetail(name: string): AnyPluginDetailResponse;
  runRuntimeAction(name: string, action: string, payload?: Record<string, unknown>): Promise<Record<string, unknown>>;
  runPreflight(name: string, payload?: Record<string, unknown>): Promise<PluginPreflightResponse | Record<string, unknown>>;
  updatePluginConfig(
    name: string,
    config: Record<string, unknown>,
    metadata?: ConfigRevisionMetadata,
  ): Promise<PluginConfigMutationResponse>;
  applyConfigHistory(
    name: string,
    request: PluginConfigHistoryApplyRequest,
    authenticatedActor?: string,
  ): Promise<PluginConfigMutationResponse>;
  rollbackConfig(
    name: string,
    revisionId: string,
    request?: PluginConfigRollbackRequest,
    authenticatedActor?: string,
  ): Promise<PluginConfigRollbackResponse>;
  setEnabledState(name: string, enabled: boolean): Promise<PluginToggleResponse>;
}

export function createPluginService(
  ctx: PluginServiceContext,
  configHistory: ConfigHistoryService,
): PluginService {
  let mutationChain = Promise.resolve();

  function ensurePlugin(name: string) {
    const plugin = ctx.plugins.get(name);
    if (!plugin) {
      throw new AdminServiceError(404, `Plugin "${name}" not found`);
    }
    return plugin;
  }

  function getPluginConfigView(name: string): Record<string, unknown> {
    const plugin = ensurePlugin(name);
    return sanitizePluginConfigView(plugin, plugin.getConfig());
  }

  function syncBootstrapPluginState(
    name: string,
    patch: Partial<{ enabled: boolean; priority: number; config: Record<string, unknown> }>,
  ): void {
    if (!ctx.config) {
      return;
    }

    const existing = ctx.config.plugins[name as keyof typeof ctx.config.plugins];
    const plugin = ctx.plugins.get(name);
    ctx.config.plugins[name as keyof typeof ctx.config.plugins] = {
      enabled: patch.enabled ?? existing?.enabled ?? plugin?.isEnabled() ?? false,
      priority: patch.priority ?? existing?.priority ?? plugin?.metadata.priority ?? 0,
      config: patch.config ?? existing?.config ?? plugin?.getConfig() ?? {},
    };
  }

  async function applyConfigUpdate(
    name: string,
    config: Record<string, unknown>,
    metadata?: ConfigRevisionMetadata,
  ): Promise<PluginConfigRevision> {
    const plugin = ensurePlugin(name);
    const revision = await plugin.updateConfig(config, metadata);
    syncBootstrapPluginState(name, { config: plugin.getConfig() as Record<string, unknown> });
    return revision;
  }

  async function withMutationLock<T>(operation: () => Promise<T>): Promise<T> {
    const previous = mutationChain;
    let release!: () => void;
    mutationChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;

    try {
      return await operation();
    } finally {
      release();
    }
  }

  return {
    listPlugins(): PluginsListResponse {
      return ctx.plugins.list().map((plugin) => ({
        name: plugin.metadata.name,
        version: plugin.metadata.version,
        description: plugin.metadata.description ?? '',
        priority: plugin.metadata.priority,
        enabled: plugin.isEnabled(),
      }));
    },

    getPluginDetail(name: string): AnyPluginDetailResponse {
      const plugin = ensurePlugin(name);

      return {
        name: plugin.metadata.name,
        version: plugin.metadata.version,
        description: plugin.metadata.description ?? '',
        priority: plugin.metadata.priority,
        enabled: plugin.isEnabled(),
        config: getPluginConfigView(name),
        runtime: plugin.getRuntimeState() as Record<string, unknown> | undefined,
        configHistory: configHistory.getSummary(name),
      };
    },

    async runRuntimeAction(
      name: string,
      action: string,
      payload?: Record<string, unknown>,
    ): Promise<Record<string, unknown>> {
      const plugin = ensurePlugin(name);
      if (!plugin.supportsRuntimeControl()) {
        throw new AdminServiceError(400, `Plugin "${name}" does not expose runtime controls`);
      }

      try {
        return await plugin.controlRuntime(action, payload);
      } catch (error) {
        throw new AdminServiceError(400, `Failed to execute runtime action: ${getErrorMessage(error)}`);
      }
    },

    async runPreflight(
      name: string,
      payload?: Record<string, unknown>,
    ): Promise<PluginPreflightResponse | Record<string, unknown>> {
      const plugin = ensurePlugin(name);
      if (!plugin.supportsRuntimeControl()) {
        throw new AdminServiceError(400, `Plugin "${name}" does not expose readiness checks`);
      }

      try {
        return await plugin.controlRuntime('preflight', payload);
      } catch (error) {
        throw new AdminServiceError(400, `Failed to run preflight checks: ${getErrorMessage(error)}`);
      }
    },

    async updatePluginConfig(
      name: string,
      config: Record<string, unknown>,
      metadata: ConfigRevisionMetadata = { source: 'admin-api' },
    ): Promise<PluginConfigMutationResponse> {
      return withMutationLock(async () => {
        ensurePlugin(name);

        try {
          const revision = await applyConfigUpdate(name, config, metadata);
          return {
            ok: true,
            name,
            config: getPluginConfigView(name),
            revision: configHistory.summarizeRevision(name, revision),
            configHistory: configHistory.getSummary(name),
          };
        } catch (error) {
          throw new AdminServiceError(400, `Failed to update config: ${getErrorMessage(error)}`);
        }
      });
    },

    async applyConfigHistory(
      name: string,
      request: PluginConfigHistoryApplyRequest,
      authenticatedActor?: string,
    ): Promise<PluginConfigMutationResponse> {
      return withMutationLock(async () => {
        ensurePlugin(name);

        if (!request.config || typeof request.config !== 'object' || Array.isArray(request.config)) {
          throw new AdminServiceError(400, 'Body must include a "config" object');
        }

        try {
          const revision = await applyConfigUpdate(name, request.config, {
            source: typeof request.actor === 'string' && request.actor.trim() === 'operator-ui' ? 'operator-ui' : 'admin-api',
            actor: authenticatedActor ?? (typeof request.actor === 'string' ? request.actor : undefined),
            changeSummary: typeof request.changeSummary === 'string' ? request.changeSummary : undefined,
          });

          return {
            ok: true,
            name,
            config: getPluginConfigView(name),
            revision: configHistory.summarizeRevision(name, revision),
            configHistory: configHistory.getSummary(name),
          };
        } catch (error) {
          throw new AdminServiceError(400, `Failed to apply config revision: ${getErrorMessage(error)}`);
        }
      });
    },

    async rollbackConfig(
      name: string,
      revisionId: string,
      request?: PluginConfigRollbackRequest,
      authenticatedActor?: string,
    ): Promise<PluginConfigRollbackResponse> {
      return withMutationLock(async () => {
        ensurePlugin(name);
        const targetRevision = configHistory.getRevisionRecord(name, revisionId);
        if (configHistory.getCurrentRevision(name)?.id === revisionId) {
          throw new AdminServiceError(400, `Config revision "${revisionId}" is already current`);
        }

        try {
          const revision = await applyConfigUpdate(name, targetRevision.config as Record<string, unknown>, {
            source: 'rollback',
            actor: authenticatedActor ?? (typeof request?.actor === 'string' ? request.actor : undefined),
            changeSummary: typeof request?.changeSummary === 'string' ? request.changeSummary : undefined,
            rollbackTargetId: revisionId,
          });

          return {
            ok: true,
            name,
            rolledBackToRevisionId: revisionId,
            config: getPluginConfigView(name),
            revision: configHistory.summarizeRevision(name, revision),
            configHistory: configHistory.getSummary(name),
          };
        } catch (error) {
          throw new AdminServiceError(400, `Failed to roll back config: ${getErrorMessage(error)}`);
        }
      });
    },

    async setEnabledState(name: string, enabled: boolean): Promise<PluginToggleResponse> {
      return withMutationLock(async () => {
        ensurePlugin(name);

        try {
          await ensurePlugin(name).setEnabledState(enabled);
        } catch (error) {
          throw new AdminServiceError(
            500,
            `Failed to ${enabled ? 'enable' : 'disable'} plugin: ${getErrorMessage(error)}`,
          );
        }

        syncBootstrapPluginState(name, { enabled });
        return {
          ok: true,
          name,
          enabled,
        };
      });
    },
  };
}
