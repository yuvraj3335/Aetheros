import type { IPluginRuntime } from '../interfaces/plugins.js';
import type { PluginConfig } from '../../plugins/plugin.interface.js';

export function sanitizePluginConfigView(
  plugin: Pick<IPluginRuntime, 'getPublicConfig'> | null,
  config?: PluginConfig,
): Record<string, unknown> {
  const rawConfig = (config ?? {}) as Record<string, unknown>;
  return plugin ? plugin.getPublicConfig(rawConfig) : rawConfig;
}
