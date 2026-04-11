import {
  normalizeOutputRouting,
} from './routing.js';
import {
  prepareTransportAuthHeaders,
} from './transport-auth.js';
import {
  prepareTransportTls,
} from './transport-security.js';
import {
  combineSecretComponentPostures,
} from './secret-posture.js';
import {
  listLoggingVendorProfileTypes,
} from './vendor-profiles.js';
import {
  assertValidCompression,
  assertValidHttpUrl,
  assertValidTimeout,
} from './delivery-utils.js';
import {
  isPlainObject,
} from './shared.js';
import type {
  HttpOutputConfig,
  HttpOutputFormat,
  HttpOutputProfile,
} from './transports.js';
import type { ResolvedHttpOutputConfig } from './http-delivery.js';

const DATADOG_ALLOWED_SITES = new Set([
  'datadoghq.com',
  'us3.datadoghq.com',
  'us5.datadoghq.com',
  'datadoghq.eu',
  'ap1.datadoghq.com',
  'ap2.datadoghq.com',
  'ddog-gov.com',
]);

export function resolveHttpOutput(config: HttpOutputConfig, index: number): ResolvedHttpOutputConfig {
  const profile = config.profile ?? 'generic';
  const enabled = config.enabled !== false;
  const profiles = listLoggingVendorProfileTypes();

  if (!profiles.builtIn.includes(profile) && !profiles.custom.includes(profile)) {
    throw new Error(`logging.outputs.http[${index}] references unknown vendor profile "${profile}"`);
  }

  if (profile === 'datadog') {
    return resolveDatadogOutput(config, index, enabled);
  }

  if (profile === 'splunk-hec') {
    return resolveSplunkHecOutput(config, index, enabled);
  }

  if (profile === 'elastic') {
    return resolveElasticOutput(config, index, enabled);
  }

  if (profile === 'loki') {
    return resolveLokiOutput(config, index, enabled);
  }

  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] requires "url" for the ${profile} profile`);
  }

  return resolveGenericHttpOutput(config, index, enabled, profile);
}

function resolveDatadogOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  const authConfig = resolveDatadogAuthConfig(config);
  if (!authConfig) {
    throw new Error(
      `logging.outputs.http[${index}] datadog profile requires auth or datadog.apiKey/datadog.apiKeyEnv`,
    );
  }

  const url = config.url ?? `https://http-intake.logs.${
    resolveDatadogSite(config.datadog?.site, `logging.outputs.http[${index}].datadog.site`)
  }/api/v2/logs`;
  const format = config.format ?? 'json-array';
  if (format !== 'json-array') {
    throw new Error(`logging.outputs.http[${index}] datadog profile only supports format "json-array"`);
  }

  const profileConfig = {
    source: config.datadog?.source ?? 'aetheros',
    service: config.datadog?.service,
    host: config.datadog?.host,
    tags: [...(config.datadog?.tags ?? [])],
    ...toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
  };

  return {
    ...resolveBaseHttpOutput(config, index, enabled, 'datadog', url, format, authConfig),
    id: config.id ?? `datadog-${index + 1}`,
    profile: 'datadog',
    datadog: {
      source: typeof profileConfig.source === 'string' ? profileConfig.source : 'aetheros',
      service: typeof profileConfig.service === 'string' ? profileConfig.service : undefined,
      host: typeof profileConfig.host === 'string' ? profileConfig.host : undefined,
      tags: Array.isArray(profileConfig.tags)
        ? profileConfig.tags.filter((tag): tag is string => typeof tag === 'string')
        : [],
    },
    profileConfig,
  };
}

function resolveSplunkHecOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] splunk-hec profile requires "url"`);
  }

  const format = config.format ?? 'ndjson';
  if (format !== 'ndjson') {
    throw new Error(`logging.outputs.http[${index}] splunk-hec profile only supports format "ndjson"`);
  }

  if (!config.auth && !hasAuthorizationHeader(config.headers)) {
    throw new Error(
      `logging.outputs.http[${index}] splunk-hec profile requires auth or an authorization header`,
    );
  }

  return {
    ...resolveBaseHttpOutput(config, index, enabled, 'splunk-hec', config.url, format, config.auth),
    id: config.id ?? `splunk-hec-${index + 1}`,
    profile: 'splunk-hec',
    profileConfig: {
      source: 'aetheros',
      sourcetype: '_json',
      ...toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
    },
  };
}

function resolveElasticOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] elastic profile requires "url"`);
  }

  const format = config.format ?? 'ndjson';
  if (format !== 'ndjson') {
    throw new Error(`logging.outputs.http[${index}] elastic profile only supports format "ndjson"`);
  }

  return {
    ...resolveBaseHttpOutput(config, index, enabled, 'elastic', config.url, format, config.auth),
    id: config.id ?? `elastic-${index + 1}`,
    profile: 'elastic',
    profileConfig: normalizeElasticProfileConfig(
      toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
      `logging.outputs.http[${index}].profileConfig`,
    ),
  };
}

function resolveLokiOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] loki profile requires "url"`);
  }

  const format = config.format ?? 'json';
  if (format !== 'json') {
    throw new Error(`logging.outputs.http[${index}] loki profile only supports format "json"`);
  }

  const profileConfig = normalizeLokiProfileConfig(
    toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
    `logging.outputs.http[${index}].profileConfig`,
  );
  const headers = profileConfig.tenantId && !hasHeader(config.headers, 'x-scope-orgid')
    ? {
      ...(config.headers ?? {}),
      'x-scope-orgid': profileConfig.tenantId,
    }
    : config.headers;

  return {
    ...resolveBaseHttpOutput(
      {
        ...config,
        headers,
      },
      index,
      enabled,
      'loki',
      config.url,
      format,
      config.auth,
    ),
    id: config.id ?? `loki-${index + 1}`,
    profile: 'loki',
    profileConfig,
  };
}

function resolveGenericHttpOutput(
  config: HttpOutputConfig,
  index: number,
  enabled: boolean,
  profile: HttpOutputProfile,
): ResolvedHttpOutputConfig {
  const format = config.format ?? 'json-array';
  if (format === 'json') {
    throw new Error(`logging.outputs.http[${index}].format "json" is reserved for partner profiles with custom batch serialization`);
  }

  return {
    ...resolveBaseHttpOutput(
      config,
      index,
      enabled,
      profile,
      config.url!,
      format,
      config.auth,
    ),
    id: config.id ?? `http-${index + 1}`,
    profile,
    profileConfig: toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
  };
}

function resolveBaseHttpOutput(
  config: HttpOutputConfig,
  index: number,
  enabled: boolean,
  profile: HttpOutputProfile,
  url: string,
  format: HttpOutputFormat,
  authConfig: HttpOutputConfig['auth'],
): Omit<ResolvedHttpOutputConfig, 'id' | 'profile' | 'profileConfig' | 'datadog'> {
  assertValidHttpFormat(format, `logging.outputs.http[${index}].format`);
  assertValidCompression(config.compression, `logging.outputs.http[${index}].compression`);
  assertValidTimeout(config.timeoutMs, `logging.outputs.http[${index}].timeoutMs`);

  assertValidHttpUrl(url, `logging.outputs.http[${index}].url`, {
    allowInternalTargets: config.allowInternalTargets,
    allowInternalTargetsLabel: `logging.outputs.http[${index}].allowInternalTargets`,
  });
  const authRequired = profile === 'datadog'
    || (profile === 'splunk-hec' && !hasAuthorizationHeader(config.headers));
  const resolvedTransport = prepareTransportAuthHeaders(
    config.headers,
    authConfig,
    `logging.outputs.http[${index}]`,
    { required: authRequired },
  );
  const resolvedTls = prepareTransportTls(url, config.tls, `logging.outputs.http[${index}]`, {
    allowInternalTargets: config.allowInternalTargets,
  });
  const secretPosture = combineSecretComponentPostures(
    resolvedTransport.posture,
    resolvedTls?.posture,
  );

  return {
    enabled,
    ruleOnly: config.__ruleOnly === true,
    template: config.__resolvedFrom?.template ?? config.template,
    defaultsApplied: config.__resolvedFrom?.defaultsApplied === true,
    routing: normalizeOutputRouting(config.routing),
    url,
    format,
    headers: resolvedTransport.headers,
    auth: resolvedTransport.auth,
    tls: resolvedTls?.summary,
    secretPosture,
    timeoutMs: config.timeoutMs ?? 5000,
    compression: config.compression ?? 'none',
    dispatcher: resolvedTls?.dispatcher,
    sanitizeErrorMessage: resolvedTransport.sanitizeErrorMessage,
  };
}

function resolveDatadogAuthConfig(config: HttpOutputConfig): HttpOutputConfig['auth'] | undefined {
  if (config.auth) {
    if (config.datadog?.apiKey || config.datadog?.apiKeyEnv) {
      throw new Error('logging.outputs.http datadog auth cannot combine auth with datadog.apiKey/datadog.apiKeyEnv');
    }

    return config.auth;
  }

  return {
    type: 'header',
    header: 'dd-api-key',
    value: config.datadog?.apiKey,
    valueEnv: config.datadog?.apiKeyEnv,
  };
}

function resolveDatadogSite(value: string | undefined, label: string): string {
  const site = value?.trim().toLowerCase() ?? 'datadoghq.com';
  if (DATADOG_ALLOWED_SITES.has(site)) {
    return site;
  }

  throw new Error(`${label} must be one of: ${[...DATADOG_ALLOWED_SITES].join(', ')}`);
}

function hasAuthorizationHeader(headers: Record<string, string> | undefined): boolean {
  return hasHeader(headers, 'authorization');
}

function hasHeader(headers: Record<string, string> | undefined, name: string): boolean {
  if (!headers) {
    return false;
  }

  return Object.keys(headers).some((header) => header.toLowerCase() === name.toLowerCase());
}

function assertValidHttpFormat(value: string | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (value !== 'json' && value !== 'json-array' && value !== 'ndjson') {
    throw new Error(`${label} must be "json", "json-array", or "ndjson"`);
  }
}

function normalizeElasticProfileConfig(
  value: Record<string, unknown>,
  label: string,
): {
  action: 'create' | 'index';
  index: string;
  pipeline?: string;
  dataStream?: {
    type: string;
    dataset: string;
    namespace: string;
  };
} {
  const action = value.action;
  if (action !== undefined && action !== 'create' && action !== 'index') {
    throw new Error(`${label}.action must be "create" or "index" when provided`);
  }

  const pipeline = value.pipeline;
  if (pipeline !== undefined && (typeof pipeline !== 'string' || pipeline.trim().length === 0)) {
    throw new Error(`${label}.pipeline must be a non-empty string when provided`);
  }

  const index = value.index;
  if (index !== undefined && (typeof index !== 'string' || index.trim().length === 0)) {
    throw new Error(`${label}.index must be a non-empty string when provided`);
  }

  const dataStream = value.dataStream;
  if (dataStream !== undefined && !isPlainObject(dataStream)) {
    throw new Error(`${label}.dataStream must be an object when provided`);
  }

  if (dataStream && index) {
    throw new Error(`${label} cannot set both "index" and "dataStream"`);
  }

  const normalizedDataStream = dataStream ? normalizeElasticDataStreamConfig(dataStream, `${label}.dataStream`) : undefined;

  return {
    action: action === 'index' ? 'index' : 'create',
    index: typeof index === 'string'
      ? index.trim()
      : normalizedDataStream
        ? `${normalizedDataStream.type}-${normalizedDataStream.dataset}-${normalizedDataStream.namespace}`
        : 'aetheros-logs',
    pipeline: typeof pipeline === 'string' ? pipeline.trim() : undefined,
    dataStream: normalizedDataStream,
  };
}

function normalizeElasticDataStreamConfig(
  value: Record<string, unknown>,
  label: string,
): {
  type: string;
  dataset: string;
  namespace: string;
} {
  const dataset = value.dataset;
  if (typeof dataset !== 'string' || dataset.trim().length === 0) {
    throw new Error(`${label}.dataset must be a non-empty string`);
  }

  const type = value.type;
  if (type !== undefined && (typeof type !== 'string' || type.trim().length === 0)) {
    throw new Error(`${label}.type must be a non-empty string when provided`);
  }

  const namespace = value.namespace;
  if (namespace !== undefined && (typeof namespace !== 'string' || namespace.trim().length === 0)) {
    throw new Error(`${label}.namespace must be a non-empty string when provided`);
  }

  return {
    type: typeof type === 'string' ? type.trim() : 'logs',
    dataset: dataset.trim(),
    namespace: typeof namespace === 'string' ? namespace.trim() : 'default',
  };
}

function normalizeLokiProfileConfig(
  value: Record<string, unknown>,
  label: string,
): {
  tenantId?: string;
  lineFormat: 'json' | 'message';
  includeDefaultLabels: boolean;
  labels?: Record<string, string | number | boolean>;
  labelFields?: Record<string, string>;
} {
  const tenantId = value.tenantId;
  if (tenantId !== undefined && (typeof tenantId !== 'string' || tenantId.trim().length === 0)) {
    throw new Error(`${label}.tenantId must be a non-empty string when provided`);
  }

  const lineFormat = value.lineFormat;
  if (lineFormat !== undefined && lineFormat !== 'json' && lineFormat !== 'message') {
    throw new Error(`${label}.lineFormat must be "json" or "message" when provided`);
  }

  const includeDefaultLabels = value.includeDefaultLabels;
  if (includeDefaultLabels !== undefined && typeof includeDefaultLabels !== 'boolean') {
    throw new Error(`${label}.includeDefaultLabels must be a boolean when provided`);
  }

  const labels = value.labels;
  if (labels !== undefined && !isPlainObject(labels)) {
    throw new Error(`${label}.labels must be an object of scalar values when provided`);
  }
  if (labels && !Object.values(labels).every((entry) => (
    typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean'
  ))) {
    throw new Error(`${label}.labels must be an object of scalar values when provided`);
  }

  const labelFields = value.labelFields;
  if (labelFields !== undefined && !isPlainObject(labelFields)) {
    throw new Error(`${label}.labelFields must be an object of source-field mappings when provided`);
  }

  if (labelFields) {
    for (const [sourceField, labelName] of Object.entries(labelFields)) {
      if (sourceField.trim().length === 0) {
        throw new Error(`${label}.labelFields cannot contain an empty source field`);
      }

      if (typeof labelName !== 'string' || labelName.trim().length === 0) {
        throw new Error(`${label}.labelFields.${sourceField} must be a non-empty label name`);
      }

      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(labelName.trim())) {
        throw new Error(`${label}.labelFields.${sourceField} must be a valid Loki label name`);
      }
    }
  }

  return {
    tenantId: typeof tenantId === 'string' ? tenantId.trim() : undefined,
    lineFormat: lineFormat === 'message' ? 'message' : 'json',
    includeDefaultLabels: includeDefaultLabels !== false,
    labels: labels ? Object.fromEntries(
      Object.entries(labels).map(([key, entry]) => [key, entry as string | number | boolean]),
    ) : undefined,
    labelFields: labelFields
      ? Object.fromEntries(Object.entries(labelFields).map(([sourceField, labelName]) => [sourceField.trim(), String(labelName).trim()]))
      : undefined,
  };
}

function toProfileConfig(value: Record<string, unknown> | undefined, label: string): Record<string, unknown> {
  if (value === undefined) {
    return {};
  }

  if (!isPlainObject(value)) {
    throw new Error(`${label} must be an object when provided`);
  }

  return { ...value };
}
