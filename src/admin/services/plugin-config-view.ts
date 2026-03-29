import type { PluginConfig } from '../../plugins/plugin.interface.js';
import type { PluginRegistry } from '../../plugins/registry.js';

export function sanitizePluginConfigView(
  registry: PluginRegistry,
  name: string,
  config?: PluginConfig,
): Record<string, unknown> {
  const plugin = registry.get(name);
  const rawConfig = (config ?? registry.getConfig(name)) as Record<string, unknown>;
  return plugin?.getPublicConfig ? plugin.getPublicConfig(rawConfig) : rawConfig;
}
