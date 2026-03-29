import { dump } from 'js-yaml';
import type { LoggingConfig } from '../plugins/logging/types.js';
import type {
  HttpOutputConfig,
  OutputConfig,
  TransportAuthConfig,
  TransportTlsConfig,
} from '../plugins/logging/transports.js';
import { getErrorMessage } from '../utils/errors.js';
import { exportOtelCollectorConfig, importOtelCollectorConfig } from './interop/otel.js';
import {
  buildImportedLoggingConfig,
  cloneValue,
  compactObject,
  countRemoteOutputs,
  isPlainObject,
  normalizeId,
  parseJsonDocument,
  parseYamlDocument,
  readBooleanish,
  readSecretReference,
  type RecommendedSchemaProfile,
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

type FluentBitBlockValue = string | string[];
type FluentBitBlock = Record<string, FluentBitBlockValue>;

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

function importFluentBitConfig(
  content: string,
  warnings: string[],
): {
  config: LoggingConfig;
  summary: string;
} {
  const blocks = parseFluentBitOutputBlocks(content, warnings);
  if (blocks.length === 0) {
    throw new Error('Fluent Bit import requires at least one output block');
  }

  const outputs: OutputConfig = {};
  const recommendedProfiles = new Set<RecommendedSchemaProfile>();
  let translatedCount = 0;

  for (const [index, block] of blocks.entries()) {
    const name = readFluentBitString(block, 'name')?.toLowerCase();
    if (!name) {
      warnings.push('Skipped a Fluent Bit output block without a Name entry.');
      continue;
    }

    let translated: ReturnType<typeof translateFluentBitOutput>;
    try {
      translated = translateFluentBitOutput(block, index, warnings);
    } catch (error) {
      warnings.push(`Skipped Fluent Bit output "${name}" because it could not be translated: ${getErrorMessage(error)}`);
      continue;
    }

    if (!translated) {
      continue;
    }

    if (translated.http) {
      outputs.http = [...(outputs.http ?? []), translated.http];
    }
    if (translated.recommendedSchema) {
      recommendedProfiles.add(translated.recommendedSchema);
    }
    translatedCount += 1;
  }

  if (translatedCount === 0) {
    throw new Error('No supported Fluent Bit outputs could be translated into PlugCore destinations');
  }

  const config = buildImportedLoggingConfig(outputs, recommendedProfiles, warnings);
  return {
    config,
    summary: `Imported ${countRemoteOutputs(outputs)} PlugCore destination${countRemoteOutputs(outputs) === 1 ? '' : 's'} from ${translatedCount} Fluent Bit output block${translatedCount === 1 ? '' : 's'}.`,
  };
}

function parseFluentBitOutputBlocks(
  content: string,
  warnings: string[],
): FluentBitBlock[] {
  const yamlDocument = tryParseYamlDocument(content);
  const yamlBlocks = yamlDocument ? parseFluentBitYamlOutputs(yamlDocument, warnings) : [];
  if (yamlBlocks.length > 0) {
    return yamlBlocks;
  }

  return parseFluentBitClassicOutputs(content);
}

function tryParseYamlDocument(content: string): Record<string, unknown> | null {
  try {
    const parsed = parseYamlDocument(content);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function parseFluentBitYamlOutputs(
  document: Record<string, unknown>,
  warnings: string[],
): FluentBitBlock[] {
  const outputs = Array.isArray(document.outputs)
    ? document.outputs
    : isPlainObject(document.pipeline) && Array.isArray(document.pipeline.outputs)
      ? document.pipeline.outputs
      : [];

  const blocks: FluentBitBlock[] = [];
  for (const output of outputs) {
    if (!isPlainObject(output)) {
      warnings.push('Skipped a Fluent Bit YAML output entry because it was not an object.');
      continue;
    }

    const normalized: FluentBitBlock = {};
    for (const [key, value] of Object.entries(output)) {
      if (Array.isArray(value)) {
        const items = value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
        if (items.length > 0) {
          normalized[key.toLowerCase()] = items;
        }
        continue;
      }

      if (value !== undefined && value !== null && typeof value !== 'object') {
        normalized[key.toLowerCase()] = String(value);
      }
    }
    blocks.push(normalized);
  }

  return blocks;
}

function parseFluentBitClassicOutputs(content: string): FluentBitBlock[] {
  const outputs: FluentBitBlock[] = [];
  let currentSection: string | null = null;
  let currentBlock: FluentBitBlock | null = null;

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';')) {
      continue;
    }

    const sectionMatch = trimmed.match(/^\[([A-Za-z0-9_]+)\]$/);
    if (sectionMatch) {
      if (currentSection === 'output' && currentBlock) {
        outputs.push(currentBlock);
      }
      currentSection = sectionMatch[1].toLowerCase();
      currentBlock = currentSection === 'output' ? {} : null;
      continue;
    }

    if (currentSection !== 'output' || !currentBlock) {
      continue;
    }

    const keyValueMatch = rawLine.match(/^\s*([A-Za-z0-9_.-]+)\s+(.+?)\s*$/);
    if (!keyValueMatch) {
      continue;
    }

    const key = keyValueMatch[1].toLowerCase();
    const value = keyValueMatch[2].trim();
    appendFluentBitValue(currentBlock, key, value);
  }

  if (currentSection === 'output' && currentBlock) {
    outputs.push(currentBlock);
  }

  return outputs;
}

function appendFluentBitValue(
  block: FluentBitBlock,
  key: string,
  value: string,
): void {
  const current = block[key];
  if (current === undefined) {
    block[key] = value;
    return;
  }

  block[key] = Array.isArray(current)
    ? [...current, value]
    : [current, value];
}

function translateFluentBitOutput(
  block: FluentBitBlock,
  index: number,
  warnings: string[],
): {
  http?: HttpOutputConfig;
  recommendedSchema?: RecommendedSchemaProfile;
} | null {
  const pluginName = readFluentBitString(block, 'name')?.toLowerCase();
  if (!pluginName) {
    return null;
  }

  const outputId = normalizeId(readFluentBitString(block, 'alias') ?? `${pluginName}-${index + 1}`);
  switch (pluginName) {
    case 'datadog':
      return {
        http: translateFluentBitDatadog(block, outputId, warnings),
        recommendedSchema: 'ecs',
      };
    case 'es':
    case 'elasticsearch':
      return {
        http: translateFluentBitElastic(block, outputId, warnings),
      };
    case 'loki':
      return {
        http: translateFluentBitLoki(block, outputId, warnings),
      };
    case 'splunk':
      return {
        http: translateFluentBitSplunk(block, outputId, warnings),
      };
    case 'http':
      return {
        http: translateFluentBitHttp(block, outputId, warnings),
      };
    default:
      warnings.push(`Skipped Fluent Bit output "${pluginName}" because PlugCore only imports Datadog, Elasticsearch, Loki, Splunk, and generic HTTP outputs.`);
      return null;
  }
}

function translateFluentBitDatadog(
  block: FluentBitBlock,
  outputId: string,
  warnings: string[],
): HttpOutputConfig {
  const apiKey = readSecretReference(readFluentBitString(block, 'apikey'));
  if (!apiKey) {
    throw new Error(`Fluent Bit Datadog output "${outputId}" is missing Apikey`);
  }

  const headers = parseFluentBitHeaders(block, warnings, outputId);
  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'datadog',
    url: buildFluentBitUrl(block, { defaultPath: '/api/v2/logs', defaultScheme: 'https' }),
    ...(readFluentBitString(block, 'compress')?.toLowerCase() === 'gzip' ? { compression: 'gzip' } : {}),
    ...(headers && Object.keys(headers).length > 0 ? { headers } : {}),
    datadog: compactObject({
      ...(apiKey.env ? { apiKeyEnv: apiKey.env } : { apiKey: apiKey.inline }),
      source: readFluentBitString(block, 'dd_source'),
      service: readFluentBitString(block, 'dd_service'),
      host: readFluentBitString(block, 'dd_hostname'),
      tags: splitCommaList(readFluentBitString(block, 'dd_tags')),
    }),
  };

  const tls = mapFluentBitTlsConfig(block);
  if (tls) {
    output.tls = tls;
  }

  const provider = readFluentBitString(block, 'provider');
  if (provider && provider.toLowerCase() !== 'ecs') {
    warnings.push(`Fluent Bit Datadog output "${outputId}" set provider=${provider}, which PlugCore did not translate directly.`);
  }

  return output;
}

function translateFluentBitElastic(
  block: FluentBitBlock,
  outputId: string,
  warnings: string[],
): HttpOutputConfig {
  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'elastic',
    url: buildFluentBitUrl(block, { defaultPath: '/_bulk', defaultScheme: 'http' }),
    profileConfig: compactObject({
      index: readFluentBitString(block, 'index') ?? readFluentBitString(block, 'logstash_prefix'),
      pipeline: readFluentBitString(block, 'pipeline'),
    }),
  };

  const auth = mapFluentBitElasticAuth(block);
  if (auth) {
    output.auth = auth;
  }

  const tls = mapFluentBitTlsConfig(block);
  if (tls) {
    output.tls = tls;
  }

  if (readFluentBitString(block, 'cloud_id') || readFluentBitString(block, 'cloud_auth')) {
    warnings.push(`Fluent Bit Elasticsearch output "${outputId}" uses cloud auth fields that PlugCore could not translate automatically.`);
  }

  return output;
}

function translateFluentBitLoki(
  block: FluentBitBlock,
  outputId: string,
  warnings: string[],
): HttpOutputConfig {
  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'loki',
    url: buildFluentBitUrl(block, { defaultPath: '/loki/api/v1/push', defaultScheme: 'http' }),
    profileConfig: compactObject({
      tenantId: readFluentBitString(block, 'tenant_id'),
      lineFormat: normalizeLokiLineFormat(readFluentBitString(block, 'line_format')),
      labels: parseStaticLokiLabels(readFluentBitString(block, 'labels'), warnings, outputId),
    }),
  };

  const auth = mapFluentBitBasicAuth(block);
  if (auth) {
    output.auth = auth;
  }

  const headers = parseFluentBitHeaders(block, warnings, outputId);
  if (headers && Object.keys(headers).length > 0) {
    output.headers = headers;
  }

  const tls = mapFluentBitTlsConfig(block);
  if (tls) {
    output.tls = tls;
  }

  if (readFluentBitString(block, 'label_keys') || readFluentBitString(block, 'label_map_path') || readFluentBitString(block, 'auto_kubernetes_labels')) {
    warnings.push(`Fluent Bit Loki output "${outputId}" used dynamic label settings that PlugCore could not translate from the output block alone.`);
  }

  return output;
}

function translateFluentBitSplunk(
  block: FluentBitBlock,
  outputId: string,
  warnings: string[],
): HttpOutputConfig {
  const token = readSecretReference(readFluentBitString(block, 'splunk_token'));
  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'splunk-hec',
    url: buildFluentBitUrl(
      block,
      {
        defaultPath: readBooleanish(readFluentBitString(block, 'splunk_send_raw'))
          ? '/services/collector/raw'
          : '/services/collector/event',
        defaultScheme: 'https',
      },
    ),
    ...(readFluentBitString(block, 'compress')?.toLowerCase() === 'gzip' ? { compression: 'gzip' } : {}),
    profileConfig: compactObject({
      source: readFluentBitString(block, 'event_source'),
      sourcetype: readFluentBitString(block, 'event_sourcetype'),
      index: readFluentBitString(block, 'event_index'),
    }),
  };

  if (token) {
    output.auth = {
      type: 'header',
      header: 'authorization',
      scheme: 'Splunk',
      ...(token.env ? { valueEnv: token.env } : { value: token.inline }),
    };
  } else {
    const basicAuth = mapFluentBitBasicAuth(block);
    if (basicAuth) {
      output.auth = basicAuth;
      warnings.push(`Fluent Bit Splunk output "${outputId}" did not include splunk_token, so PlugCore preserved only the basic-auth settings.`);
    } else {
      throw new Error(`Fluent Bit Splunk output "${outputId}" is missing splunk_token`);
    }
  }

  const headers = parseFluentBitHeaders(block, warnings, outputId) ?? {};
  const channel = readFluentBitString(block, 'channel');
  if (channel) {
    headers['x-splunk-request-channel'] = channel;
  }
  if (Object.keys(headers).length > 0) {
    output.headers = headers;
  }

  const tls = mapFluentBitTlsConfig(block);
  if (tls) {
    output.tls = tls;
  }

  return output;
}

function translateFluentBitHttp(
  block: FluentBitBlock,
  outputId: string,
  warnings: string[],
): HttpOutputConfig {
  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'generic',
    url: buildFluentBitUrl(block, { defaultPath: '/', defaultScheme: 'http' }),
  };

  const format = normalizeFluentBitHttpFormat(readFluentBitString(block, 'format'), warnings, outputId);
  if (format) {
    output.format = format;
  }

  const headers = parseFluentBitHeaders(block, warnings, outputId);
  if (headers && Object.keys(headers).length > 0) {
    output.headers = headers;
  }

  const auth = mapFluentBitBasicAuth(block);
  if (auth) {
    output.auth = auth;
  }

  const tls = mapFluentBitTlsConfig(block);
  if (tls) {
    output.tls = tls;
  }

  if (readFluentBitString(block, 'compress')?.toLowerCase() === 'gzip') {
    output.compression = 'gzip';
  }

  return output;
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

function mapFluentBitTlsConfig(block: FluentBitBlock): TransportTlsConfig | undefined {
  const tlsEnabled = readBooleanish(readFluentBitString(block, 'tls'));
  const verifySetting = readBooleanish(readFluentBitString(block, 'tls.verify'));
  const tls = compactObject({
    verify: tlsEnabled === true && verifySetting === false ? false : undefined,
    caFile: readFluentBitString(block, 'tls.ca_file'),
    certFile: readFluentBitString(block, 'tls.crt_file') ?? readFluentBitString(block, 'tls.cert_file'),
    keyFile: readFluentBitString(block, 'tls.key_file'),
  });

  return Object.keys(tls).length > 0 ? tls : undefined;
}

function mapFluentBitElasticAuth(block: FluentBitBlock): TransportAuthConfig | undefined {
  const username = readSecretReference(readFluentBitString(block, 'http_user'));
  const password = readSecretReference(readFluentBitString(block, 'http_passwd'));
  if (username && password) {
    return {
      type: 'basic',
      ...(username.env ? { usernameEnv: username.env } : { username: username.inline }),
      ...(password.env ? { passwordEnv: password.env } : { password: password.inline }),
    };
  }

  const apiKey = readSecretReference(readFluentBitString(block, 'http_api_key'));
  if (apiKey) {
    return {
      type: 'header',
      header: 'authorization',
      scheme: 'ApiKey',
      ...(apiKey.env ? { valueEnv: apiKey.env } : { value: apiKey.inline }),
    };
  }

  return undefined;
}

function mapFluentBitBasicAuth(block: FluentBitBlock): TransportAuthConfig | undefined {
  const username = readSecretReference(
    readFluentBitString(block, 'http_user')
      ?? readFluentBitString(block, 'http_username'),
  );
  const password = readSecretReference(
    readFluentBitString(block, 'http_passwd')
      ?? readFluentBitString(block, 'http_password'),
  );
  if (!username || !password) {
    return undefined;
  }

  return {
    type: 'basic',
    ...(username.env ? { usernameEnv: username.env } : { username: username.inline }),
    ...(password.env ? { passwordEnv: password.env } : { password: password.inline }),
  };
}

function parseFluentBitHeaders(
  block: FluentBitBlock,
  warnings: string[],
  outputId: string,
): Record<string, string> | undefined {
  const values = readFluentBitStrings(block, 'header');
  if (values.length === 0) {
    return undefined;
  }

  const headers: Record<string, string> = {};
  for (const value of values) {
    const match = value.trim().match(/^(\S+)\s+(.+)$/);
    if (!match) {
      warnings.push(`Fluent Bit output "${outputId}" declared a malformed Header entry: ${value}`);
      continue;
    }
    headers[match[1]] = match[2];
  }

  return Object.keys(headers).length > 0 ? headers : undefined;
}

function normalizeFluentBitHttpFormat(
  format: string | undefined,
  warnings: string[],
  outputId: string,
): HttpOutputConfig['format'] | undefined {
  if (!format) {
    return 'json-array';
  }

  const normalized = format.trim().toLowerCase();
  if (normalized === 'json') {
    return 'json-array';
  }
  if (normalized === 'json_lines' || normalized === 'json_stream') {
    return 'ndjson';
  }

  warnings.push(`Fluent Bit HTTP output "${outputId}" used format=${format}, which PlugCore could not translate directly. Review the HTTP format manually.`);
  return undefined;
}

function normalizeLokiLineFormat(value: string | undefined): 'json' | 'message' | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'json') {
    return 'json';
  }
  if (normalized === 'key_value' || normalized === 'message') {
    return 'message';
  }

  return undefined;
}

function parseStaticLokiLabels(
  value: string | undefined,
  warnings: string[],
  outputId: string,
): Record<string, string> | undefined {
  if (!value) {
    return undefined;
  }

  const labels: Record<string, string> = {};
  for (const rawEntry of value.split(',')) {
    const entry = rawEntry.trim();
    if (!entry) {
      continue;
    }

    const separatorIndex = entry.indexOf('=');
    if (separatorIndex <= 0) {
      warnings.push(`Fluent Bit Loki output "${outputId}" used a dynamic label entry (${entry}) that PlugCore did not translate automatically.`);
      continue;
    }

    const key = entry.slice(0, separatorIndex).trim();
    const labelValue = entry.slice(separatorIndex + 1).trim();
    if (!key || !labelValue || labelValue.includes('$')) {
      warnings.push(`Fluent Bit Loki output "${outputId}" used a dynamic label entry (${entry}) that PlugCore did not translate automatically.`);
      continue;
    }

    labels[key] = labelValue;
  }

  return Object.keys(labels).length > 0 ? labels : undefined;
}

function buildFluentBitUrl(
  block: FluentBitBlock,
  options: {
    defaultPath: string;
    defaultScheme: 'http' | 'https';
  },
): string {
  const host = readFluentBitString(block, 'host');
  if (!host) {
    throw new Error('Fluent Bit output is missing Host');
  }

  const tlsEnabled = readBooleanish(readFluentBitString(block, 'tls'));
  const scheme = tlsEnabled === true
    ? 'https'
    : tlsEnabled === false
      ? 'http'
      : options.defaultScheme;
  const port = readFluentBitString(block, 'port')
    ?? (scheme === 'https' ? '443' : '80');
  const path = readFluentBitString(block, 'uri')
    ?? readFluentBitString(block, 'path')
    ?? options.defaultPath;
  const normalizedHost = host.includes(':') && !/^\[[^\]]+\]$/.test(host)
    ? `[${host.trim()}]`
    : host.trim();
  return `${scheme}://${normalizedHost}:${port.trim()}${path.startsWith('/') ? path : `/${path}`}`;
}

function readFluentBitString(block: FluentBitBlock, key: string): string | undefined {
  const value = block[key.toLowerCase()];
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  if (Array.isArray(value)) {
    const first = value.find((entry) => entry.trim().length > 0);
    return first?.trim();
  }
  return undefined;
}

function readFluentBitStrings(block: FluentBitBlock, key: string): string[] {
  const value = block[key.toLowerCase()];
  if (typeof value === 'string') {
    return value.trim().length > 0 ? [value.trim()] : [];
  }
  if (Array.isArray(value)) {
    return value.map((entry) => entry.trim()).filter(Boolean);
  }
  return [];
}

function splitCommaList(value: string | undefined): string[] | undefined {
  if (!value) {
    return undefined;
  }

  const items = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  return items.length > 0 ? items : undefined;
}
