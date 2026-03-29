import type { IPluginCatalog, IPluginRuntime } from '../admin/interfaces/plugins.js';
import type { ConfigRevisionMetadata, PluginConfigRevision } from './config-revision-types.js';
import type { Plugin, PluginConfig } from './plugin.interface.js';

export interface PluginRuntimeSource {
  get(name: string): Plugin | undefined;
  getAll(): Plugin[];
  isEnabled(name: string): boolean;
  getConfig(name: string): PluginConfig;
  updateConfig(
    name: string,
    config: PluginConfig,
    metadata?: ConfigRevisionMetadata,
  ): Promise<PluginConfigRevision>;
  setEnabledState(name: string, enabled: boolean): Promise<void>;
  getConfigHistory(name: string): PluginConfigRevision[];
  getConfigRevision(name: string, revisionId: string): PluginConfigRevision | null;
  getCurrentConfigRevision(name: string): PluginConfigRevision | null;
  getConfigHistoryLimit(): number;
}

class RegistryBackedPluginRuntime implements IPluginRuntime {
  constructor(
    private readonly registry: PluginRuntimeSource,
    private readonly name: string,
  ) {}

  get metadata() {
    return this.requirePlugin().metadata;
  }

  isEnabled(): boolean {
    return this.registry.isEnabled(this.name);
  }

  getConfig(): PluginConfig {
    const plugin = this.findPlugin();
    return plugin ? this.registry.getConfig(this.name) : {};
  }

  getPublicConfig(config = this.getConfig()): Record<string, unknown> {
    const plugin = this.findPlugin();
    return plugin?.getPublicConfig ? plugin.getPublicConfig(config) : config as Record<string, unknown>;
  }

  getRuntimeState(): Record<string, unknown> | undefined {
    return this.findPlugin()?.getRuntimeState?.();
  }

  supportsRuntimeControl(): boolean {
    return typeof this.findPlugin()?.controlRuntime === 'function';
  }

  async controlRuntime(action: string, payload?: Record<string, unknown>): Promise<Record<string, unknown>> {
    const plugin = this.findPlugin();
    if (!plugin?.controlRuntime) {
      throw new Error(`Plugin "${this.name}" does not expose runtime controls`);
    }

    if (payload === undefined) {
      return plugin.controlRuntime(action);
    }

    return plugin.controlRuntime(action, payload);
  }

  updateConfig(config: PluginConfig, metadata?: ConfigRevisionMetadata): Promise<PluginConfigRevision> {
    return this.registry.updateConfig(this.name, config, metadata);
  }

  setEnabledState(enabled: boolean): Promise<void> {
    return this.registry.setEnabledState(this.name, enabled);
  }

  getConfigHistory(): PluginConfigRevision[] {
    return this.registry.getConfigHistory(this.name);
  }

  getConfigRevision(revisionId: string): PluginConfigRevision | null {
    return this.registry.getConfigRevision(this.name, revisionId);
  }

  getCurrentConfigRevision(): PluginConfigRevision | null {
    return this.registry.getCurrentConfigRevision(this.name);
  }

  private findPlugin(): Plugin | null {
    return this.registry.get(this.name) ?? null;
  }

  private requirePlugin(): Plugin {
    const plugin = this.findPlugin();
    if (!plugin) {
      throw new Error(`Plugin "${this.name}" is not registered`);
    }
    return plugin;
  }
}

export function createAdminPluginCatalog(
  registry: PluginRuntimeSource,
): IPluginCatalog {
  return {
    list(): IPluginRuntime[] {
      return registry.getAll().map((plugin) => new RegistryBackedPluginRuntime(registry, plugin.metadata.name));
    },

    get(name: string): IPluginRuntime | null {
      return registry.get(name) ? new RegistryBackedPluginRuntime(registry, name) : null;
    },

    count(): number {
      return registry.getAll().length;
    },

    getConfigHistoryLimit(): number {
      return registry.getConfigHistoryLimit();
    },
  };
}
