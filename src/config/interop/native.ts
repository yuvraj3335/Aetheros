import type { LoggingConfig } from '../../plugins/logging/types.js';
import {
  cloneValue,
  isPlainObject,
  parseJsonDocument,
  parseYamlDocument,
} from './shared.js';

export function importNativeConfig(
  content: string,
  parser: 'yaml' | 'json',
  warnings: string[],
): {
  config: LoggingConfig;
  summary: string;
} {
  const parsed = parser === 'yaml'
    ? parseYamlDocument(content)
    : parseJsonDocument(content);

  const extracted = extractNativeLoggingConfig(parsed, warnings);
  return {
    config: extracted,
    summary: `Loaded Aetheros logging config from ${parser.toUpperCase()}.`,
  };
}

function extractNativeLoggingConfig(
  value: unknown,
  warnings: string[],
): LoggingConfig {
  if (!isPlainObject(value)) {
    throw new Error('Aetheros config import expects a JSON/YAML object');
  }

  const plugins = isPlainObject(value.plugins) ? value.plugins : undefined;
  const loggingEntry = plugins && isPlainObject(plugins.logging) ? plugins.logging : undefined;
  if (loggingEntry) {
    const pluginKeys = Object.keys(loggingEntry);
    const ignoredPluginKeys = plugins
      ? Object.keys(plugins).filter((key) => key !== 'logging')
      : [];
    if (isPlainObject(loggingEntry.config)) {
      const ignoredKeys = Object.keys(value).filter((key) => key !== 'plugins');
      const ignoredParts: string[] = [];
      if (ignoredKeys.length > 0) {
        ignoredParts.push(`Ignored root keys: ${ignoredKeys.join(', ')}.`);
      }
      if (ignoredPluginKeys.length > 0) {
        ignoredParts.push(`Ignored sibling plugins: ${ignoredPluginKeys.join(', ')}.`);
      }
      if (ignoredParts.length > 0) {
        warnings.push(
          `Imported only plugins.logging.config from the full Aetheros config. ${ignoredParts.join(' ')}`,
        );
      }
      return cloneValue(loggingEntry.config) as LoggingConfig;
    }

    if (pluginKeys.length > 0) {
      warnings.push(
        [
          'Imported plugins.logging as a logging-config snippet. Add enabled/priority under plugins.logging if you need a full bootstrap config.',
          ignoredPluginKeys.length > 0
            ? `Ignored sibling plugins: ${ignoredPluginKeys.join(', ')}.`
            : '',
        ].filter(Boolean).join(' '),
      );
      return cloneValue(loggingEntry) as LoggingConfig;
    }
  }

  const rootLooksLikeBootstrapConfig = 'server' in value || 'proxy' in value || 'admin' in value || 'rules' in value;
  if (rootLooksLikeBootstrapConfig) {
    throw new Error('Could not find plugins.logging in the provided Aetheros bootstrap config');
  }

  return cloneValue(value) as LoggingConfig;
}
