import type { PlugCoreConfig } from '../../config/schema.js';
import type { PluginRegistry } from '../registry.js';

export function getLoggingBaseConfig(
  registry: PluginRegistry,
  config?: PlugCoreConfig,
): Record<string, unknown> {
  if (registry.get('logging')) {
    return registry.getConfig('logging') as Record<string, unknown>;
  }

  const loggingConfig = config?.plugins.logging?.config;
  return loggingConfig && typeof loggingConfig === 'object' ? { ...loggingConfig } : {};
}
