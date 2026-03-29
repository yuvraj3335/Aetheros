import type { LoggingPluginRuntimeState } from '../../shared/api-types.js';
import type { ConfigRevisionMetadata, PluginConfigRevision } from '../../plugins/config-revision-types.js';
import type { PluginConfig, PluginMetadata } from '../../plugins/plugin.interface.js';

export interface IPluginRuntime {
  readonly metadata: PluginMetadata;
  isEnabled(): boolean;
  getConfig(): PluginConfig;
  getPublicConfig(config?: PluginConfig): Record<string, unknown>;
  getRuntimeState(): Record<string, unknown> | undefined;
  supportsRuntimeControl(): boolean;
  controlRuntime(action: string, payload?: Record<string, unknown>): Promise<Record<string, unknown>>;
  updateConfig(config: PluginConfig, metadata?: ConfigRevisionMetadata): Promise<PluginConfigRevision>;
  setEnabledState(enabled: boolean): Promise<void>;
  getConfigHistory(): PluginConfigRevision[];
  getConfigRevision(revisionId: string): PluginConfigRevision | null;
  getCurrentConfigRevision(): PluginConfigRevision | null;
}

export interface ILoggingPluginRuntime extends IPluginRuntime {
  getRuntimeState(): LoggingPluginRuntimeState | undefined;
}

export interface IPluginCatalog {
  list(): IPluginRuntime[];
  get(name: string): IPluginRuntime | null;
  count(): number;
  getConfigHistoryLimit(): number;
}

export function asLoggingPluginRuntime(plugin: IPluginRuntime | null): ILoggingPluginRuntime | null {
  return plugin?.metadata.name === 'logging' ? plugin as ILoggingPluginRuntime : null;
}
