import { dump } from 'js-yaml';
import type { LoggingConfig } from '../../plugins/logging/types.js';
import { importFluentBitConfig } from './fluentbit.js';
import { importNativeConfig } from './native.js';
import { exportOtelCollectorConfig, importOtelCollectorConfig } from './otel.js';
import {
  maybeWarnAboutRedactedSecrets,
  validateLoggingConfigDraft,
} from './validation.js';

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
