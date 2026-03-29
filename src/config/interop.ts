import { dump, load } from 'js-yaml';
import type { LoggingConfig } from '../plugins/logging/types.js';
import type {
  HttpOutputConfig,
  OtlpOutputConfig,
  OutputConfig,
  TransportAuthConfig,
  TransportTlsConfig,
} from '../plugins/logging/transports.js';
import { getErrorMessage } from '../utils/errors.js';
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

type RecommendedSchemaProfile = 'ecs' | 'otel-flat';
type FluentBitBlockValue = string | string[];
type FluentBitBlock = Record<string, FluentBitBlockValue>;
type SecretReference = { env?: string; inline?: string };

const ENV_PLACEHOLDER_PATTERN = /^\$\{(?:env:)?([A-Za-z_][A-Za-z0-9_]*)\}$/;
const REDACTED_SECRET = '[REDACTED]';
const DEFAULT_IMPORT_PRESET: LoggingConfig['preset'] = 'service';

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

function importOtelCollectorConfig(
  content: string,
  warnings: string[],
): {
  config: LoggingConfig;
  summary: string;
} {
  const document = parseYamlDocument(content);
  if (!isPlainObject(document)) {
    throw new Error('OpenTelemetry Collector import expects a YAML mapping/object');
  }

  const exporters = isPlainObject(document.exporters) ? document.exporters : undefined;
  if (!exporters || Object.keys(exporters).length === 0) {
    throw new Error('OpenTelemetry Collector config must include an exporters section');
  }

  const exporterRefs = collectOtelLogExporterRefs(document, exporters, warnings);
  if (exporterRefs.length === 0) {
    throw new Error('OpenTelemetry Collector logs pipeline did not declare any readable exporters');
  }
  const outputs: OutputConfig = {};
  const recommendedProfiles = new Set<RecommendedSchemaProfile>();
  let translatedCount = 0;

  for (const exporterRef of exporterRefs) {
    const exporterConfig = exporters[exporterRef];
    if (!isPlainObject(exporterConfig)) {
      warnings.push(`Skipped exporter "${exporterRef}" because it is not a YAML object.`);
      continue;
    }

    let translated: ReturnType<typeof translateOtelExporter>;
    try {
      translated = translateOtelExporter(exporterRef, exporterConfig, warnings);
    } catch (error) {
      warnings.push(`Skipped exporter "${exporterRef}" because it could not be translated: ${getErrorMessage(error)}`);
      continue;
    }

    if (!translated) {
      continue;
    }

    if (translated.http) {
      outputs.http = [...(outputs.http ?? []), translated.http];
    }
    if (translated.otlp) {
      outputs.otlp = [...(outputs.otlp ?? []), translated.otlp];
    }
    if (translated.recommendedSchema) {
      recommendedProfiles.add(translated.recommendedSchema);
    }
    translatedCount += 1;
  }

  if (translatedCount === 0) {
    throw new Error('No supported log exporters could be translated from the OpenTelemetry Collector config');
  }

  const config = buildImportedLoggingConfig(outputs, recommendedProfiles, warnings);
  return {
    config,
    summary: `Imported ${countRemoteOutputs(outputs)} PlugCore destination${countRemoteOutputs(outputs) === 1 ? '' : 's'} from ${translatedCount} OpenTelemetry exporter${translatedCount === 1 ? '' : 's'}.`,
  };
}

function collectOtelLogExporterRefs(
  document: Record<string, unknown>,
  exporters: Record<string, unknown>,
  warnings: string[],
): string[] {
  const pipelines = isPlainObject(document.service)
    && isPlainObject(document.service.pipelines)
    ? document.service.pipelines
    : undefined;

  const logsPipelineRefs: string[] = [];
  let sawLogsPipeline = false;
  if (pipelines) {
    for (const [pipelineName, pipelineValue] of Object.entries(pipelines)) {
      if (pipelineName !== 'logs' && !pipelineName.startsWith('logs/')) {
        continue;
      }

      sawLogsPipeline = true;

      if (!isPlainObject(pipelineValue) || !Array.isArray(pipelineValue.exporters)) {
        continue;
      }

      for (const ref of pipelineValue.exporters) {
        if (typeof ref === 'string' && ref.trim().length > 0) {
          logsPipelineRefs.push(ref.trim());
        }
      }
    }
  }

  if (logsPipelineRefs.length === 0) {
    if (sawLogsPipeline) {
      warnings.push('A logs pipeline was declared in service.pipelines, but PlugCore could not read any exporter refs from it.');
      return [];
    }
    warnings.push('No logs pipeline was declared in service.pipelines, so PlugCore imported every exporter from the exporters section.');
    return Object.keys(exporters);
  }

  return [...new Set(logsPipelineRefs)];
}

function translateOtelExporter(
  exporterRef: string,
  config: Record<string, unknown>,
  warnings: string[],
): {
  http?: HttpOutputConfig;
  otlp?: OtlpOutputConfig;
  recommendedSchema?: RecommendedSchemaProfile;
} | null {
  const type = normalizeOtelExporterType(exporterRef);
  const outputId = normalizeId(exporterRef);

  switch (type) {
    case 'otlp_http':
      return {
        otlp: translateOtelHttpExporter(outputId, config, warnings),
        recommendedSchema: 'otel-flat',
      };
    case 'otlp':
      return {
        otlp: translateLegacyOtelExporter(outputId, config, warnings),
        recommendedSchema: 'otel-flat',
      };
    case 'datadog':
      return {
        http: translateOtelDatadogExporter(outputId, config, warnings),
        recommendedSchema: 'ecs',
      };
    case 'splunk_hec':
      return {
        http: translateOtelSplunkExporter(outputId, config, warnings),
      };
    case 'elasticsearch':
      return {
        http: translateOtelElasticExporter(outputId, config, warnings),
      };
    case 'loki':
      return {
        http: translateOtelLokiExporter(outputId, config, warnings),
      };
    default:
      warnings.push(`Skipped exporter "${exporterRef}" because PlugCore only imports OTLP/HTTP, Datadog, Splunk HEC, Elasticsearch, and Loki log exporters.`);
      return null;
  }
}

function normalizeOtelExporterType(exporterRef: string): string {
  const base = exporterRef.split('/')[0]?.trim().toLowerCase() ?? '';
  if (base === 'otlphttp') {
    return 'otlp_http';
  }
  return base;
}

function translateOtelHttpExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): OtlpOutputConfig {
  const url = resolveOtelLogsEndpoint(config);
  if (!url) {
    throw new Error(`OTLP/HTTP exporter "${outputId}" is missing endpoint or logs_endpoint`);
  }

  const { headers, auth } = extractHeaderAndAuthConfig(
    readStringRecord(config.headers),
  );
  const compression = normalizeCompression(config.compression, warnings, `exporter "${outputId}"`);

  const output: OtlpOutputConfig = {
    id: outputId,
    url,
    protocol: 'http/json',
    ...(headers ? { headers } : {}),
    ...(auth ? { auth } : {}),
    ...(compression ? { compression } : {}),
  };

  const tls = mapOtelTlsConfig(config.tls);
  if (tls) {
    output.tls = tls;
  }

  if (typeof config.auth === 'string' || typeof config.authenticator === 'string') {
    warnings.push(`OTLP exporter "${outputId}" references an authenticator extension that PlugCore could not import automatically. Review auth before applying.`);
  }

  return output;
}

function translateLegacyOtelExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): OtlpOutputConfig {
  const url = resolveOtelLogsEndpoint(config);
  if (!url) {
    warnings.push(`Skipped exporter "${outputId}" because the legacy otlp exporter did not expose an HTTP logs endpoint PlugCore can use.`);
    throw new Error(`Legacy otlp exporter "${outputId}" is missing an HTTP logs endpoint`);
  }

  warnings.push(`Importer treated OpenTelemetry exporter "${outputId}" as OTLP/HTTP. Review the collector protocol because legacy otlp exporters often default to gRPC.`);
  return translateOtelHttpExporter(outputId, config, warnings);
}

function translateOtelDatadogExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): HttpOutputConfig {
  const api = isPlainObject(config.api) ? config.api : undefined;
  if (!api) {
    throw new Error(`Datadog exporter "${outputId}" is missing its api configuration`);
  }

  const apiKeyReference = readSecretReference(api.key);
  if (!apiKeyReference) {
    throw new Error(`Datadog exporter "${outputId}" is missing api.key`);
  }

  const site = typeof api.site === 'string' && api.site.trim().length > 0
    ? api.site.trim()
    : 'datadoghq.com';

  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'datadog',
    url: `https://http-intake.logs.${site}/api/v2/logs`,
    compression: 'gzip',
    datadog: {
      ...(apiKeyReference.env ? { apiKeyEnv: apiKeyReference.env } : { apiKey: apiKeyReference.inline }),
      ...(typeof config.hostname === 'string' && config.hostname.trim().length > 0 ? { host: config.hostname.trim() } : {}),
    },
  };

  const tls = mapOtelTlsConfig(api.tls ?? config.tls);
  if (tls) {
    output.tls = tls;
  }

  if (config.sending_queue !== undefined) {
    warnings.push(`Datadog exporter "${outputId}" used collector sending_queue settings that PlugCore did not translate. Review delivery queue defaults before applying.`);
  }

  return output;
}

function translateOtelSplunkExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): HttpOutputConfig {
  const endpoint = readTrimmedString(config.endpoint);
  if (!endpoint) {
    throw new Error(`Splunk HEC exporter "${outputId}" is missing endpoint`);
  }

  const tokenReference = readSecretReference(config.token);
  if (!tokenReference) {
    throw new Error(`Splunk HEC exporter "${outputId}" is missing token`);
  }

  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'splunk-hec',
    url: endpoint,
    auth: {
      type: 'header',
      header: 'authorization',
      scheme: 'Splunk',
      ...(tokenReference.env ? { valueEnv: tokenReference.env } : { value: tokenReference.inline }),
    },
    ...(config.disable_compression === true ? { compression: 'none' } : { compression: 'gzip' }),
    profileConfig: compactObject({
      source: readTrimmedString(config.source),
      sourcetype: readTrimmedString(config.sourcetype),
      index: readTrimmedString(config.index),
    }),
  };

  const tls = mapSplunkTlsConfig(config, warnings, outputId);
  if (tls) {
    output.tls = tls;
  }

  return output;
}

function translateOtelElasticExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): HttpOutputConfig {
  const endpoint = resolveElasticEndpoint(config, warnings, outputId);
  if (!endpoint) {
    throw new Error(`Elasticsearch exporter "${outputId}" is missing endpoint`);
  }
  const compression = normalizeCompression(config.compression, warnings, `exporter "${outputId}"`);

  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'elastic',
    url: ensurePathSuffix(endpoint, '/_bulk'),
    compression: compression ?? 'gzip',
    profileConfig: compactObject({
      pipeline: readTrimmedString(config.pipeline),
      index: readTrimmedString(config.logs_index),
    }),
  };

  const auth = mapElasticAuthConfig(config, warnings, outputId);
  if (auth) {
    output.auth = auth;
  }

  const tls = mapOtelTlsConfig(config.tls);
  if (tls) {
    output.tls = tls;
  }

  if (config.cloudid !== undefined || config.cloud_id !== undefined) {
    warnings.push(`Elasticsearch exporter "${outputId}" uses cloud-id settings that PlugCore did not translate. Review the destination URL manually before applying.`);
  }

  return output;
}

function translateOtelLokiExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): HttpOutputConfig {
  const endpoint = readTrimmedString(config.endpoint);
  if (!endpoint) {
    throw new Error(`Loki exporter "${outputId}" is missing endpoint`);
  }

  const rawHeaders = readStringRecord(config.headers);
  const headers = rawHeaders ? { ...rawHeaders } : undefined;
  const tenantHeader = headers ? takeHeaderValue(headers, ['x-scope-orgid']) : undefined;

  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'loki',
    url: endpoint,
    ...(headers && Object.keys(headers).length > 0 ? { headers } : {}),
    profileConfig: compactObject({
      ...(tenantHeader ? { tenantId: tenantHeader } : {}),
    }),
  };

  const authExtract = extractHeaderAndAuthConfig(headers);
  if (authExtract.auth) {
    output.auth = authExtract.auth;
  }
  if (authExtract.headers && Object.keys(authExtract.headers).length > 0) {
    output.headers = authExtract.headers;
  } else if (!output.headers || Object.keys(output.headers).length === 0) {
    delete output.headers;
  }

  if (config.default_labels_enabled !== undefined) {
    warnings.push(`Loki exporter "${outputId}" configures default_labels_enabled, which PlugCore could not translate directly from the exporter settings alone.`);
  }

  return output;
}

function resolveElasticEndpoint(
  config: Record<string, unknown>,
  warnings: string[],
  outputId: string,
): string | null {
  const endpoint = readTrimmedString(config.endpoint);
  if (endpoint) {
    return endpoint;
  }

  if (Array.isArray(config.endpoints)) {
    const first = config.endpoints.find((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
    if (first) {
      if (config.endpoints.length > 1) {
        warnings.push(`Elasticsearch exporter "${outputId}" declared multiple endpoints. PlugCore imported only the first endpoint.`);
      }
      return first.trim();
    }
  }

  return null;
}

function mapElasticAuthConfig(
  config: Record<string, unknown>,
  warnings: string[],
  outputId: string,
): TransportAuthConfig | null {
  const username = readSecretReference(config.user);
  const password = readSecretReference(config.password);
  if (username && password) {
    return {
      type: 'basic',
      ...(username.env ? { usernameEnv: username.env } : { username: username.inline }),
      ...(password.env ? { passwordEnv: password.env } : { password: password.inline }),
    };
  }

  if (username || password) {
    warnings.push(`Elasticsearch exporter "${outputId}" only partially defined basic auth. PlugCore skipped the incomplete credentials.`);
  }

  const apiKey = readSecretReference(config.api_key);
  if (apiKey) {
    return {
      type: 'header',
      header: 'authorization',
      scheme: 'ApiKey',
      ...(apiKey.env ? { valueEnv: apiKey.env } : { value: apiKey.inline }),
    };
  }

  return null;
}

function mapSplunkTlsConfig(
  config: Record<string, unknown>,
  warnings: string[],
  outputId: string,
): TransportTlsConfig | undefined {
  const tls = mapOtelTlsConfig({
    insecure_skip_verify: config.insecure_skip_verify,
    ca_file: config.ca_file,
    cert_file: config.cert_file,
    key_file: config.key_file,
  });

  if (config.max_content_length_logs !== undefined) {
    warnings.push(`Splunk exporter "${outputId}" uses payload-size settings that PlugCore did not import. Review delivery batching after import.`);
  }

  return tls;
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

function exportOtelCollectorConfig(
  config: LoggingConfig,
  warnings: string[],
): Record<string, unknown> {
  const exporters: Record<string, unknown> = {};
  const exporterOrder: string[] = [];

  for (const output of config.outputs?.otlp ?? []) {
    if (output.enabled === false) {
      continue;
    }

    const exporterName = `otlp_http/${normalizeId(output.id ?? 'otlp')}`;
    const tls = buildOtelTlsExport(output.tls);
    const exporter = compactObject({
      logs_endpoint: output.url,
      headers: buildOtelHeaderExport(output.headers, output.auth, warnings, exporterName),
      compression: output.compression,
      tls,
    });

    exporters[exporterName] = exporter;
    exporterOrder.push(exporterName);
  }

  for (const output of config.outputs?.http ?? []) {
    if (output.enabled === false) {
      continue;
    }

    const profile = (output.profile ?? 'generic').toLowerCase();
    const exporterName = buildOtelExporterName(profile, output.id);
    const exporter = exportHttpOutputToOtel(profile, exporterName, output, warnings);
    if (!exporter) {
      continue;
    }

    exporters[exporterName] = exporter;
    exporterOrder.push(exporterName);
  }

  if (exporterOrder.length === 0) {
    throw new Error('The current logging config does not include any outputs that PlugCore can export as an OpenTelemetry Collector fragment');
  }

  if (Array.isArray(config.outputs?.sinks) && config.outputs.sinks.some((sink) => sink.enabled !== false)) {
    warnings.push('PlugCore sink outputs were omitted from the OTel export because Collector exporter equivalents are not available for sink-backed delivery.');
  }

  return {
    exporters,
    service: {
      pipelines: {
        logs: {
          exporters: exporterOrder,
        },
      },
    },
  };
}

function buildOtelExporterName(profile: string, outputId: string | undefined): string {
  const normalizedId = normalizeId(outputId ?? profile);
  switch (profile) {
    case 'datadog':
      return `datadog/${normalizedId}`;
    case 'splunk-hec':
      return `splunk_hec/${normalizedId}`;
    case 'elastic':
      return `elasticsearch/${normalizedId}`;
    case 'loki':
      return `loki/${normalizedId}`;
    default:
      return `${profile}/${normalizedId}`;
  }
}

function exportHttpOutputToOtel(
  profile: string,
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> | null {
  switch (profile) {
    case 'datadog':
      return exportDatadogOutputToOtel(exporterName, output, warnings);
    case 'splunk-hec':
      return exportSplunkOutputToOtel(exporterName, output, warnings);
    case 'elastic':
      return exportElasticOutputToOtel(exporterName, output, warnings);
    case 'loki':
      return exportLokiOutputToOtel(exporterName, output, warnings);
    default:
      warnings.push(`Skipped HTTP output "${output.id ?? exporterName}" in the OTel export because PlugCore's generic/custom HTTP profiles do not have a standard Collector exporter equivalent.`);
      return null;
  }
}

function exportDatadogOutputToOtel(
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> | null {
  const apiKey = buildSecretReference(output.datadog?.apiKeyEnv, output.datadog?.apiKey);
  if (!apiKey) {
    warnings.push(`Datadog output "${output.id ?? exporterName}" is missing an API key reference, so the exported Collector fragment does not include api.key.`);
  }

  const siteFromUrl = resolveDatadogSite(output.url);
  if (readTrimmedString(output.url) && !siteFromUrl) {
    warnings.push(`Datadog output "${output.id ?? exporterName}" uses a custom URL that the Collector export could not reproduce, so PlugCore omitted that exporter rather than exporting a misleading default Datadog site.`);
    return null;
  }

  const site = siteFromUrl ?? readTrimmedString(output.datadog?.site);
  const api = compactObject({
    ...(apiKey
      ? { key: renderSecretReference(apiKey) }
      : {}),
    ...(site ? { site } : {}),
  });

  maybeWarnAboutRouting(output, warnings, exporterName);

  return compactObject({
    ...(Object.keys(api).length > 0 ? { api } : {}),
  });
}

function exportSplunkOutputToOtel(
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> {
  const token = resolveSplunkToken(output.auth);
  if (!token) {
    warnings.push(`Splunk HEC output "${output.id ?? exporterName}" does not expose a token in a directly exportable form. Review the exported token manually.`);
  }
  const tls = buildSplunkTlsExport(output.tls);

  maybeWarnAboutRouting(output, warnings, exporterName);

  return compactObject({
    endpoint: output.url,
    ...(token ? { token: renderSecretReference(token) } : {}),
    ...(output.profileConfig && isPlainObject(output.profileConfig) ? {
      source: readTrimmedString(output.profileConfig.source),
      sourcetype: readTrimmedString(output.profileConfig.sourcetype),
      index: readTrimmedString(output.profileConfig.index),
    } : {}),
    ...(output.compression === 'none' ? { disable_compression: true } : {}),
    ...(tls ? { tls } : {}),
  });
}

function exportElasticOutputToOtel(
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> {
  maybeWarnAboutRouting(output, warnings, exporterName);

  const profileConfig = isPlainObject(output.profileConfig) ? output.profileConfig : undefined;
  const auth = exportElasticAuth(output.auth, warnings, exporterName);
  const tls = buildOtelTlsExport(output.tls);

  if (profileConfig?.dataStream) {
    warnings.push(`Elastic output "${output.id ?? exporterName}" uses PlugCore dataStream routing. The Collector export keeps the endpoint/auth settings but does not fully reproduce PlugCore's data-stream shaping semantics.`);
  }

  return compactObject({
    endpoint: stripBulkPath(output.url),
    ...(profileConfig ? {
      pipeline: readTrimmedString(profileConfig.pipeline),
      logs_index: readTrimmedString(profileConfig.index),
    } : {}),
    ...(output.compression ? { compression: output.compression } : {}),
    ...auth,
    ...(tls ? { tls } : {}),
  });
}

function exportLokiOutputToOtel(
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> {
  maybeWarnAboutRouting(output, warnings, exporterName);

  const headers = buildOtelHeaderExport(output.headers, output.auth, warnings, exporterName);
  const profileConfig = isPlainObject(output.profileConfig) ? output.profileConfig : undefined;

  if (profileConfig?.labels || profileConfig?.labelFields) {
    warnings.push(`Loki output "${output.id ?? exporterName}" uses PlugCore label settings that were not fully exported because Collector Loki label promotion relies on processors and attribute hints.`);
  }

  if (profileConfig?.tenantId && (!headers || !('X-Scope-OrgID' in headers))) {
    const nextHeaders = { ...(headers ?? {}), 'X-Scope-OrgID': String(profileConfig.tenantId) };
    return compactObject({
      endpoint: output.url,
      headers: nextHeaders,
    });
  }

  return compactObject({
    endpoint: output.url,
    ...(headers ? { headers } : {}),
  });
}

function exportElasticAuth(
  auth: HttpOutputConfig['auth'],
  warnings: string[],
  exporterName: string,
): Record<string, unknown> {
  if (!auth) {
    return {};
  }

  if (auth.type === 'basic') {
    const username = buildSecretReference(auth.usernameEnv, auth.username);
    const password = buildSecretReference(auth.passwordEnv, auth.password);
    if (!username || !password) {
      warnings.push(`Elastic output "${exporterName}" has incomplete basic auth, so the Collector export omitted those credentials.`);
      return {};
    }

    return {
      user: renderSecretReference(username),
      password: renderSecretReference(password),
    };
  }

  if (auth.type === 'header' && auth.header.toLowerCase() === 'authorization' && (auth.scheme ?? '').toLowerCase() === 'apikey') {
    const value = buildSecretReference(auth.valueEnv, auth.value);
    return value ? { api_key: renderSecretReference(value) } : {};
  }

  warnings.push(`Elastic output "${exporterName}" uses auth settings that the Collector export could not express directly. Review the destination credentials manually.`);
  return {};
}

function buildImportedLoggingConfig(
  outputs: OutputConfig,
  recommendedProfiles: Set<RecommendedSchemaProfile>,
  warnings: string[],
): LoggingConfig {
  const config: LoggingConfig = {
    preset: DEFAULT_IMPORT_PRESET,
    outputs: compactOutputConfig(outputs),
  };

  if (recommendedProfiles.size === 1) {
    config.schemaProfile = [...recommendedProfiles][0];
  } else if (recommendedProfiles.size > 1) {
    warnings.push('PlugCore did not auto-select a schemaProfile because the imported destinations prefer different event shapes. Review schemaProfile before applying.');
  }

  return config;
}

function compactOutputConfig(outputs: OutputConfig): OutputConfig {
  return compactObject({
    stdout: outputs.stdout,
    file: outputs.file,
    errorFile: outputs.errorFile,
    http: outputs.http && outputs.http.length > 0 ? outputs.http : undefined,
    otlp: outputs.otlp && outputs.otlp.length > 0 ? outputs.otlp : undefined,
    sinks: outputs.sinks && outputs.sinks.length > 0 ? outputs.sinks : undefined,
  });
}

function countRemoteOutputs(outputs: OutputConfig): number {
  return (outputs.http?.length ?? 0) + (outputs.otlp?.length ?? 0) + (outputs.sinks?.length ?? 0);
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

function maybeWarnAboutRouting(
  output: HttpOutputConfig,
  warnings: string[],
  exporterName: string,
): void {
  if (output.routing) {
    warnings.push(`Output "${output.id ?? exporterName}" has PlugCore routing filters that were not exported because Collector routing requires separate processors/connectors.`);
  }
}

function buildOtelHeaderExport(
  headers: Record<string, string> | undefined,
  auth: HttpOutputConfig['auth'] | OtlpOutputConfig['auth'],
  warnings: string[],
  exporterName: string,
): Record<string, string> | undefined {
  const nextHeaders = headers ? { ...headers } : {};

  if (auth?.type === 'bearer') {
    const token = buildSecretReference(auth.tokenEnv, auth.token);
    if (token) {
      nextHeaders[auth.header ?? 'Authorization'] = `${auth.scheme ?? 'Bearer'} ${renderSecretReference(token)}`.trim();
    } else {
      warnings.push(`Output "${exporterName}" used bearer auth, but the token could not be exported cleanly.`);
    }
  } else if (auth?.type === 'header') {
    const value = buildSecretReference(auth.valueEnv, auth.value);
    if (value) {
      nextHeaders[auth.header] = auth.scheme
        ? `${auth.scheme} ${renderSecretReference(value)}`.trim()
        : renderSecretReference(value);
    } else {
      warnings.push(`Output "${exporterName}" used header auth, but the header value could not be exported cleanly.`);
    }
  } else if (auth?.type === 'basic') {
    warnings.push(`Output "${exporterName}" used basic auth. The OTel export omitted it because Collector basic-auth export requires a separate extension definition.`);
  }

  return Object.keys(nextHeaders).length > 0 ? nextHeaders : undefined;
}

function buildOtelTlsExport(tls: TransportTlsConfig | undefined): Record<string, unknown> | undefined {
  if (!tls) {
    return undefined;
  }

  return compactObject({
    ...(tls.verify === false ? { insecure_skip_verify: true } : {}),
    ca_file: tls.caFile,
    cert_file: tls.certFile,
    key_file: tls.keyFile,
    server_name_override: tls.serverName,
  });
}

function buildSplunkTlsExport(tls: TransportTlsConfig | undefined): Record<string, unknown> | undefined {
  if (!tls) {
    return undefined;
  }

  return compactObject({
    insecure_skip_verify: tls.verify === false ? true : undefined,
    ca_file: tls.caFile,
    cert_file: tls.certFile,
    key_file: tls.keyFile,
  });
}

function resolveDatadogSite(url: string | undefined): string | undefined {
  if (!url) {
    return undefined;
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    if (host.startsWith('http-intake.logs.')) {
      return host.slice('http-intake.logs.'.length);
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function resolveSplunkToken(auth: HttpOutputConfig['auth']): { env?: string; inline?: string } | null {
  if (!auth || auth.type !== 'header' || auth.header.toLowerCase() !== 'authorization' || (auth.scheme ?? '').toLowerCase() !== 'splunk') {
    return null;
  }

  return buildSecretReference(auth.valueEnv, auth.value);
}

function stripBulkPath(url: string | undefined): string | undefined {
  if (!url) {
    return url;
  }

  try {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith('/_bulk')) {
      parsed.pathname = parsed.pathname.slice(0, -'/_bulk'.length) || '/';
    }
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return url;
  }
}

function resolveOtelLogsEndpoint(config: Record<string, unknown>): string | null {
  const logsEndpoint = readTrimmedString(config.logs_endpoint);
  if (logsEndpoint) {
    return logsEndpoint;
  }

  const baseEndpoint = readTrimmedString(config.endpoint);
  if (!baseEndpoint) {
    return null;
  }

  return ensurePathSuffix(baseEndpoint, '/v1/logs');
}

function ensurePathSuffix(url: string, pathSuffix: string): string {
  try {
    const parsed = new URL(url);
    if (!parsed.pathname.endsWith(pathSuffix)) {
      const basePath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '');
      parsed.pathname = `${basePath}${pathSuffix}`;
    }
    return parsed.toString();
  } catch {
    return url.endsWith(pathSuffix) ? url : `${url.replace(/\/$/, '')}${pathSuffix}`;
  }
}

function mapOtelTlsConfig(tls: unknown): TransportTlsConfig | undefined {
  if (!isPlainObject(tls)) {
    return undefined;
  }

  return compactObject({
    verify: readBooleanish(tls.insecure_skip_verify) === true || readBooleanish(tls.insecure) === true ? false : undefined,
    serverName: readTrimmedString(tls.server_name_override),
    caFile: readTrimmedString(tls.ca_file),
    certFile: readTrimmedString(tls.cert_file),
    keyFile: readTrimmedString(tls.key_file),
  });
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

function normalizeCompression(
  value: unknown,
  warnings: string[],
  label: string,
): HttpOutputConfig['compression'] | undefined {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'gzip') {
    return 'gzip';
  }
  if (normalized === 'none') {
    return 'none';
  }

  warnings.push(`${label} declared compression=${value}, which PlugCore did not recognize. Review compression manually.`);
  return undefined;
}

function extractHeaderAndAuthConfig(
  rawHeaders: Record<string, string> | undefined,
): {
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
} {
  if (!rawHeaders || Object.keys(rawHeaders).length === 0) {
    return {};
  }

  const headers = { ...rawHeaders };
  const authorization = takeHeaderValue(headers, ['authorization']);
  if (!authorization) {
    return {
      headers,
    };
  }

  const bearerMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch) {
    const tokenReference = readSecretReference(bearerMatch[1]);
    if (tokenReference) {
      return {
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        auth: {
          type: 'bearer',
          ...(tokenReference.env ? { tokenEnv: tokenReference.env } : { token: tokenReference.inline }),
        },
      };
    }
  }

  const prefixedAuthorizationMatch = authorization.match(/^(\S+)\s+(.+)$/);
  if (prefixedAuthorizationMatch) {
    const [, scheme, value] = prefixedAuthorizationMatch;
    const valueReference = readSecretReference(value);
    if (valueReference) {
      return {
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        auth: {
          type: 'header',
          header: 'authorization',
          scheme,
          ...(valueReference.env ? { valueEnv: valueReference.env } : { value: valueReference.inline }),
        },
      };
    }
  }

  const authorizationReference = readSecretReference(authorization);
  if (authorizationReference) {
    return {
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
      auth: {
        type: 'header',
        header: 'authorization',
        ...(authorizationReference.env
          ? { valueEnv: authorizationReference.env }
          : { value: authorizationReference.inline }),
      },
    };
  }

  headers.authorization = authorization;
  return { headers };
}

function takeHeaderValue(
  headers: Record<string, string>,
  keys: string[],
): string | undefined {
  for (const [headerKey, headerValue] of Object.entries(headers)) {
    if (keys.includes(headerKey.toLowerCase())) {
      delete headers[headerKey];
      return headerValue;
    }
  }

  return undefined;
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

function readSecretReference(value: unknown): { env?: string; inline?: string } | null {
  const asString = typeof value === 'string' ? value.trim() : '';
  if (!asString) {
    return null;
  }

  const envMatch = asString.match(ENV_PLACEHOLDER_PATTERN);
  if (envMatch) {
    return { env: envMatch[1] };
  }

  return { inline: asString };
}

function buildSecretReference(envValue: string | undefined, inlineValue: string | undefined): SecretReference | null {
  if (typeof envValue === 'string' && envValue.trim().length > 0) {
    return { env: envValue.trim() };
  }

  if (typeof inlineValue === 'string' && inlineValue.trim().length > 0) {
    return { inline: inlineValue.trim() };
  }

  return null;
}

function renderSecretReference(reference: SecretReference): string {
  if (reference.env) {
    return `\${env:${reference.env}}`;
  }
  return reference.inline ?? '';
}

function parseYamlDocument(content: string): unknown {
  const parsed = load(content);
  if (parsed === undefined) {
    return {};
  }
  return parsed;
}

function parseJsonDocument(content: string): unknown {
  try {
    return JSON.parse(content) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON';
    throw new Error(`JSON parse failed: ${message}`, { cause: error });
  }
}

function readStringRecord(value: unknown): Record<string, string> | undefined {
  if (!isPlainObject(value)) {
    return undefined;
  }

  const result = Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => typeof entry === 'string' && entry.trim().length > 0)
      .map(([key, entry]) => [key, (entry as string).trim()]),
  );

  return Object.keys(result).length > 0 ? result : undefined;
}

function readTrimmedString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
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

function normalizeId(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || 'imported-output';
}

function readBooleanish(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === 'on' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === 'off' || normalized === 'no') {
    return false;
  }

  return undefined;
}

function compactObject<TValue extends Record<string, unknown>>(value: TValue): TValue {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => {
      if (entry === undefined || entry === null) {
        return false;
      }
      if (Array.isArray(entry)) {
        return entry.length > 0;
      }
      if (typeof entry === 'object') {
        return Object.keys(entry).length > 0;
      }
      return true;
    }),
  ) as TValue;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneValue<TValue>(value: TValue): TValue {
  return JSON.parse(JSON.stringify(value)) as TValue;
}
