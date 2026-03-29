import { dump } from 'js-yaml';
import type { LoggingConfig } from '../plugins/logging/types.js';
import { importFluentBitConfig } from './interop/fluentbit.js';
import { exportOtelCollectorConfig, importOtelCollectorConfig } from './interop/otel.js';
import {
  cloneValue,
  isPlainObject,
  parseJsonDocument,
  parseYamlDocument,
} from './interop/shared.js';
import { validatePluginConfig } from './validator.js';

export type ConfigImportFormat = 'otel' | 'fluentbit' | 'yaml' | 'json';
export type ConfigExportFormat = 'otel' | 'yaml' | 'json';

export interface ImportedLoggingConfig {
  format: ConfigImportFormat;
  summary: string;
  warnings: string[];
  config: LoggingConfig;
}

export interface ExportedLoggingConfig {
  format: ConfigExportFormat;
  warnings: string[];
  fileName: string;
  mediaType: string;
  content: string;
}

const REDACTED_SECRET = '[REDACTED]';

export function importLoggingConfig(
  format: ConfigImportFormat,
  content: string,
): ImportedLoggingConfig {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Config content must not be empty');
  }

  const warnings: string[] = [];
  let translated: {
    config: LoggingConfig;
    summary: string;
  };

  switch (format) {
    case 'otel':
      translated = importOtelCollectorConfig(trimmed, warnings);
      break;
    case 'fluentbit':
      translated = importFluentBitConfig(trimmed, warnings);
      break;
    case 'yaml':
      translated = importNativeConfig(trimmed, 'yaml', warnings);
      break;
    case 'json':
      translated = importNativeConfig(trimmed, 'json', warnings);
      break;
    default:
      throw new Error(`Unsupported import format "${format}"`);
  }

  validateLoggingConfigDraft(translated.config, format);

  return {
    format,
    summary: translated.summary,
    warnings,
    config: translated.config,
  };
}

export function exportLoggingConfig(
  format: ConfigExportFormat,
  config: LoggingConfig,
): ExportedLoggingConfig {
  const warnings: string[] = [];

  if (format === 'json') {
    const content = `${JSON.stringify(config, null, 2)}\n`;
    maybeWarnAboutRedactedSecrets(content, warnings);
    return {
      format,
      warnings,
      fileName: 'plugcore-logging-config.json',
      mediaType: 'application/json;charset=utf-8',
      content,
    };
  }

  if (format === 'yaml') {
    const content = dump(config, { noRefs: true, lineWidth: -1 });
    maybeWarnAboutRedactedSecrets(content, warnings);
    return {
      format,
      warnings,
      fileName: 'plugcore-logging-config.yaml',
      mediaType: 'text/yaml;charset=utf-8',
      content,
    };
  }

  if (format === 'otel') {
    const exported = exportOtelCollectorConfig(config, warnings);
    return {
      format,
      warnings,
      fileName: 'plugcore-otel-exporters.yaml',
      mediaType: 'text/yaml;charset=utf-8',
      content: dump(exported, { noRefs: true, lineWidth: -1 }),
    };
  }

  throw new Error(`Unsupported export format "${format}"`);
}

function importNativeConfig(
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
    summary: `Loaded PlugCore logging config from ${parser.toUpperCase()}.`,
  };
}

function extractNativeLoggingConfig(
  value: unknown,
  warnings: string[],
): LoggingConfig {
  if (!isPlainObject(value)) {
    throw new Error('PlugCore config import expects a JSON/YAML object');
  }

  const plugins = isPlainObject(value.plugins) ? value.plugins : undefined;
  const loggingEntry = plugins && isPlainObject(plugins.logging) ? plugins.logging : undefined;
  if (loggingEntry) {
    const pluginKeys = Object.keys(loggingEntry);
    if (isPlainObject(loggingEntry.config)) {
      const ignoredKeys = Object.keys(value).filter((key) => key !== 'plugins');
      if (ignoredKeys.length > 0) {
        warnings.push(
          `Imported only plugins.logging.config from the full PlugCore config. Ignored root keys: ${ignoredKeys.join(', ')}.`,
        );
      }
      return cloneValue(loggingEntry.config) as LoggingConfig;
    }

    if (pluginKeys.length > 0) {
      warnings.push(
        'Imported plugins.logging as a logging-config snippet. Add enabled/priority under plugins.logging if you need a full bootstrap config.',
      );
      return cloneValue(loggingEntry) as LoggingConfig;
    }
  }

  const rootLooksLikeBootstrapConfig = 'server' in value || 'proxy' in value || 'admin' in value || 'rules' in value;
  if (rootLooksLikeBootstrapConfig) {
    throw new Error('Could not find plugins.logging in the provided PlugCore bootstrap config');
  }

  return cloneValue(value) as LoggingConfig;
}

function validateLoggingConfigDraft(
  config: LoggingConfig,
  format: ConfigImportFormat,
): void {
  const validation = validatePluginConfig('logging', config);
  if (validation.valid) {
    return;
  }

  const details = validation.errors
    .map((error) => `${error.path}: ${error.message}`)
    .join('; ');
  throw new Error(`${format.toUpperCase()} import produced an invalid PlugCore logging config: ${details}`);
}

function maybeWarnAboutRedactedSecrets(content: string, warnings: string[]): void {
  if (content.includes(REDACTED_SECRET)) {
    warnings.push('Inline secret values are redacted in admin export output. Replace [REDACTED] values or prefer env/file references before reuse.');
  }
}
