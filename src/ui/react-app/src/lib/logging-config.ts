import { dump } from 'js-yaml';
import type { LoggingPluginDetailResponse } from '../../../../shared/api-types.js';

export type LoggingConfig = LoggingPluginDetailResponse['config'];

export interface JsonParseResult<TValue> {
  ok: boolean;
  value?: TValue;
  error?: string;
}

export function cloneLoggingConfig(config: LoggingConfig | null | undefined): LoggingConfig {
  return JSON.parse(JSON.stringify(config ?? {})) as LoggingConfig;
}

export function parseJsonText<TValue>(text: string, label: string): JsonParseResult<TValue> {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      ok: true,
      value: undefined,
    };
  }

  try {
    return {
      ok: true,
      value: JSON.parse(trimmed) as TValue,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON';
    return {
      ok: false,
      error: `${label}: ${message}`,
    };
  }
}

export function parseCommaList(value: string): string[] | undefined {
  const next = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  return next.length > 0 ? next : undefined;
}

export function parseKeyValueRecord(value: string, delimiter = '='): Record<string, string> | undefined {
  const lines = value
    .split('\n')
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return undefined;
  }

  const next: Record<string, string> = {};
  for (const line of lines) {
    const separatorIndex = line.indexOf(delimiter);
    if (separatorIndex <= 0) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    const entryValue = line.slice(separatorIndex + delimiter.length).trim();
    if (key) {
      next[key] = entryValue;
    }
  }

  return Object.keys(next).length > 0 ? next : undefined;
}

export function downloadLoggingConfig(config: LoggingConfig, filename = 'plugcore-logging-config.yaml'): void {
  const yaml = dump({ plugins: { logging: config } }, { noRefs: true });
  downloadTextFile(yaml, filename, 'text/yaml;charset=utf-8');
}

export function downloadTextFile(
  content: string,
  filename: string,
  mediaType = 'text/plain;charset=utf-8',
): void {
  const blob = new Blob([content], { type: mediaType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
