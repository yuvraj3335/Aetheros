import {
  normalizeDeliveryConfig,
  resolveHttpOutputs,
} from './http-delivery.js';
import { resolveOtlpOutputs } from './otlp-delivery.js';
import {
  compileLoggingProcessors,
  isLoggingProcessorTemplateReference,
  type LoggingProcessorEntryConfig,
} from './processors.js';
import { validateLoggingSinkConfigs } from './sinks.js';
import { listLoggingVendorProfileTypes } from './vendor-profiles.js';
import { resolveReusableLoggingConfig } from './template-resolution.js';
import { resolveEnrichmentPipeline, type ScalarFieldValue } from './enrichment-resolution.js';
import {
  cloneTransportAuthConfig,
  sanitizeHeaderRecord,
  sanitizeTransportAuthConfig,
} from './transport-auth.js';
import {
  cloneTransportTlsConfig,
  sanitizeTransportTlsConfig,
} from './transport-security.js';
import {
  hasEnabledLocalOutputs,
  hasEnabledRemoteOutputs,
  type OutputConfig,
  type OutputRoutingConfig,
  readTransportAuthConfig,
  readTransportTlsConfig,
} from './transports.js';
import {
  resolvePrivacyPolicyConfig,
  validatePrivacyProfileTemplates,
} from './privacy-profiles.js';
import { cloneValue, deepMergeValues, isPlainObject, isStringRecord } from './shared.js';
import type {
  AuditConfig,
  LoggingConfig,
  LoggingPreset,
  RedactionProfile,
  ResolvedRedactionPolicy,
  RuntimeChannelPolicy,
  RuntimePolicy,
  SharedLoggingConfigShape,
} from './types.js';

const DEFAULT_TRACE_HEADER_PRIORITY = [
  'traceparent',
  'b3',
  'x-b3-traceid',
  'x-b3-spanid',
  'x-request-id',
  'x-correlation-id',
];

const DEFAULT_REDACT_HEADERS = ['authorization', 'cookie', 'set-cookie'];
const STRICT_REDACT_HEADERS = [
  'authorization',
  'cookie',
  'set-cookie',
  'proxy-authorization',
  'x-api-key',
  'api-key',
];
const STRICT_REDACT_QUERY_PARAMS = [
  'token',
  'secret',
  'password',
  'api_key',
  'api-key',
  'apikey',
  'access_token',
  'refresh_token',
  'code',
];
const STRICT_REDACT_BODY_FIELDS = [
  'password',
  'secret',
  'token',
  'api_key',
  'apiKey',
  'api-key',
  'accessToken',
  'refreshToken',
];
const COMPLIANCE_REDACT_HEADERS = [
  ...STRICT_REDACT_HEADERS,
  'x-auth-token',
  'x-session-id',
];
const COMPLIANCE_REDACT_QUERY_PARAMS = [
  ...STRICT_REDACT_QUERY_PARAMS,
  'ssn',
  'credit_card',
  'creditCard',
];
const COMPLIANCE_REDACT_BODY_FIELDS = [
  ...STRICT_REDACT_BODY_FIELDS,
  'ssn',
  'credit_card',
  'creditCard',
  'card_number',
  'cardNumber',
];

const DEFAULT_BODY_EXCLUDE_CONTENT_TYPES = ['image/', 'application/octet-stream'];
const RESERVED_LOG_FIELD_NAMES = new Set([
  'msg',
  'eventType',
  'channel',
  'outcome',
  'timestamp',
  'requestId',
  'correlationId',
  'traceId',
  'spanId',
  'method',
  'path',
  'url',
  'clientIp',
  'userAgent',
  'statusCode',
  'durationMs',
  'requestHeaders',
  'responseHeaders',
  'requestBody',
  'responseBody',
  'query',
  'error',
  'timing',
  'slow',
  'serviceName',
  'serviceVersion',
  'environment',
  'hostname',
]);
const LEGACY_FIELDS = new Set([
  'includeHeaders',
  'includeBody',
  'maxBodyLogSize',
  'format',
  'transports',
  'emit',
  'conditionalLogging',
  'pathLevels',
  'correlationHeaders',
  'redactHeaders',
  'staticFields',
]);
const REQUEST_SCOPED_RUNTIME_MANAGED_FIELDS = [
  'outputs',
  'delivery',
  'remoteDefaults',
  'templates',
] as const;

type RequestScopedRuntimeManagedField = (typeof REQUEST_SCOPED_RUNTIME_MANAGED_FIELDS)[number];

export interface RequestScopedLoggingOverrideRejection {
  path: string;
  message: string;
}

const PRESET_DEFAULTS: Record<LoggingPreset, LoggingConfig> = {
  dev: {
    preset: 'dev',
    level: 'debug',
    schemaProfile: 'aetheros',
    outputs: {
      stdout: {
        enabled: true,
        format: 'pretty',
      },
    },
    capture: {
      request: { enabled: true, headers: true, body: false },
      response: { enabled: true, headers: true, body: false },
      error: { enabled: true, includeStack: true },
      body: { maxSize: 32768, excludeContentTypes: DEFAULT_BODY_EXCLUDE_CONTENT_TYPES },
    },
    sampling: {
      successRate: 1,
      errorRate: 1,
      slowRequests: { thresholdMs: 3000, rate: 1, level: 'warn' },
    },
    redaction: {
      profile: 'default',
    },
    trace: {
      headerPriority: DEFAULT_TRACE_HEADER_PRIORITY,
    },
    enrichment: {
      staticFields: {},
    },
  },
  service: {
    preset: 'service',
    level: 'info',
    schemaProfile: 'aetheros',
    outputs: {
      stdout: {
        enabled: true,
        format: 'json',
      },
    },
    capture: {
      request: { enabled: false, headers: false, body: false },
      response: { enabled: true, headers: false, body: false },
      error: { enabled: true, includeStack: true },
      body: { maxSize: 32768, excludeContentTypes: DEFAULT_BODY_EXCLUDE_CONTENT_TYPES },
    },
    sampling: {
      successRate: 1,
      errorRate: 1,
      slowRequests: { thresholdMs: 3000, rate: 1, level: 'warn' },
    },
    redaction: {
      profile: 'strict',
    },
    trace: {
      headerPriority: DEFAULT_TRACE_HEADER_PRIORITY,
    },
    enrichment: {
      staticFields: {},
    },
  },
  'high-volume': {
    preset: 'high-volume',
    level: 'info',
    schemaProfile: 'aetheros',
    outputs: {
      stdout: {
        enabled: true,
        format: 'json',
      },
    },
    capture: {
      request: { enabled: false, headers: false, body: false },
      response: { enabled: true, headers: false, body: false },
      error: { enabled: true, includeStack: true },
      body: { maxSize: 32768, excludeContentTypes: DEFAULT_BODY_EXCLUDE_CONTENT_TYPES },
    },
    sampling: {
      successRate: 0.1,
      errorRate: 1,
      slowRequests: { thresholdMs: 3000, rate: 1, level: 'warn' },
    },
    redaction: {
      profile: 'strict',
    },
    trace: {
      headerPriority: DEFAULT_TRACE_HEADER_PRIORITY,
    },
    enrichment: {
      staticFields: {},
    },
  },
  compliance: {
    preset: 'compliance',
    level: 'info',
    schemaProfile: 'aetheros',
    outputs: {
      stdout: {
        enabled: true,
        format: 'json',
      },
    },
    capture: {
      request: { enabled: false, headers: false, body: false },
      response: { enabled: true, headers: false, body: false },
      error: { enabled: true, includeStack: true },
      body: { maxSize: 32768, excludeContentTypes: DEFAULT_BODY_EXCLUDE_CONTENT_TYPES },
    },
    sampling: {
      successRate: 1,
      errorRate: 1,
      slowRequests: { thresholdMs: 3000, rate: 1, level: 'warn' },
    },
    redaction: {
      profile: 'strict',
      headers: COMPLIANCE_REDACT_HEADERS,
      queryParams: COMPLIANCE_REDACT_QUERY_PARAMS,
      bodyFields: COMPLIANCE_REDACT_BODY_FIELDS,
    },
    trace: {
      headerPriority: DEFAULT_TRACE_HEADER_PRIORITY,
    },
    enrichment: {
      staticFields: {},
    },
  },
};

function assertNoLegacyFields(config: LoggingConfig): void {
  for (const field of Object.keys(config)) {
    if (LEGACY_FIELDS.has(field)) {
      throw new Error(`Legacy logging field "${field}" is not supported in logging v4`);
    }
  }
}

function assertValidLevel(level: string | undefined, label: string): void {
  if (!level) {
    return;
  }

  if (!['debug', 'info', 'warn', 'error'].includes(level)) {
    throw new Error(`Invalid ${label}: ${level}`);
  }
}

function assertValidRate(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${label} must be between 0 and 1`);
  }
}

function assertPositiveNumber(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be >= 0`);
  }
}

function assertStrictPositiveNumber(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value) || value < 1) {
    throw new Error(`${label} must be >= 1`);
  }
}

function assertNonNegativeInteger(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be an integer >= 0`);
  }
}

function assertStrictPositiveInteger(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 1) {
    throw new Error(`${label} must be an integer >= 1`);
  }
}

function assertValidHttpUrl(value: string | undefined, label: string): void {
  if (!value) {
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} must be a valid absolute http(s) URL`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label} must use http:// or https://`);
  }
}

function assertThresholdOrder(
  warning: number | undefined,
  critical: number | undefined,
  label: string,
): void {
  if (warning === undefined || critical === undefined) {
    return;
  }

  if (critical < warning) {
    throw new Error(`${label}.critical must be >= ${label}.warning`);
  }
}

function assertPercentThreshold(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`${label} must be between 0 and 100`);
  }
}

export function assertSafeLogFieldName(field: string, label: string): void {
  if (RESERVED_LOG_FIELD_NAMES.has(field)) {
    throw new Error(`${label} "${field}" conflicts with a reserved canonical log field`);
  }
}

function validateStaticFields(
  fields: Record<string, ScalarFieldValue> | undefined,
  label: string,
): void {
  if (!fields) {
    return;
  }

  for (const key of Object.keys(fields)) {
    assertSafeLogFieldName(key, label);
  }
}

export function cloneOutputRoutingConfig(config: OutputRoutingConfig | undefined): OutputRoutingConfig | undefined {
  if (!config) {
    return undefined;
  }

  return {
    channels: config.channels ? [...config.channels] : undefined,
    events: config.events ? [...config.events] : undefined,
    levels: config.levels ? [...config.levels] : undefined,
    outcomes: config.outcomes ? [...config.outcomes] : undefined,
  };
}

function validateRoutingDimension<T extends string>(
  values: T[] | undefined,
  label: string,
  allowed: readonly T[],
): void {
  if (values === undefined) {
    return;
  }

  if (!Array.isArray(values)) {
    throw new Error(`${label} must be an array when provided`);
  }

  const invalid = values.filter((value) => typeof value !== 'string' || !allowed.includes(value));
  if (invalid.length > 0) {
    throw new Error(`${label} contains unsupported values: ${invalid.join(', ')}`);
  }
}

function validateOutputRouting(routing: OutputRoutingConfig | undefined, label: string): void {
  validateRoutingDimension(routing?.channels, `${label}.channels`, ['http', 'audit']);
  validateRoutingDimension(routing?.events, `${label}.events`, ['http.request', 'http.response', 'http.error']);
  validateRoutingDimension(routing?.levels, `${label}.levels`, ['debug', 'info', 'warn', 'error']);
  validateRoutingDimension(routing?.outcomes, `${label}.outcomes`, ['received', 'success', 'failure']);
}

function withConfigPrefix(prefix: string, error: unknown): Error {
  if (!(error instanceof Error) || prefix.length === 0) {
    return error instanceof Error ? error : new Error(String(error));
  }

  const message = error.message.replace(/^logging\./, `logging.${prefix}`);
  return new Error(message);
}

function getRedactionDefaults(profile: RedactionProfile): Pick<ResolvedRedactionPolicy, 'headers' | 'queryParams' | 'bodyFields'> {
  if (profile === 'strict') {
    return {
      headers: STRICT_REDACT_HEADERS,
      queryParams: STRICT_REDACT_QUERY_PARAMS,
      bodyFields: STRICT_REDACT_BODY_FIELDS,
    };
  }

  return {
    headers: DEFAULT_REDACT_HEADERS,
    queryParams: [],
    bodyFields: [],
  };
}

function joinOverridePath(basePath: string, segment: string): string {
  if (basePath.length === 0) {
    return segment;
  }

  return `${basePath}/${segment}`;
}

function buildRequestScopedOverrideMessage(
  field: RequestScopedRuntimeManagedField,
  channel: 'default' | 'audit',
): string {
  const channelLabel = channel === 'audit' ? 'audit logging' : 'logging';
  const configLabel = channel === 'audit' ? 'base audit logging config' : 'base logging config';

  switch (field) {
    case 'outputs':
      return channel === 'audit'
        ? 'request-scoped audit logging overrides cannot change outputs. Use rule.delivery.outputs with channel "audit" to target existing audit destinations/templates, or update the base audit logging config for output topology changes.'
        : 'request-scoped logging overrides cannot change outputs. Use rule.delivery.outputs to target existing destinations/templates, or update the base logging config for output topology changes.';
    case 'delivery':
      return `request-scoped ${channelLabel} overrides cannot change delivery queue, batch, retry, spillover, or threshold settings. Update the ${configLabel} instead.`;
    case 'remoteDefaults':
      return `request-scoped ${channelLabel} overrides cannot redefine reusable remote defaults. Update the ${configLabel} instead.`;
    case 'templates':
      return `request-scoped ${channelLabel} overrides cannot redefine reusable templates. Update the ${configLabel} instead.`;
  }
}

function collectRequestScopedOverrideRejections(
  target: Record<string, unknown>,
  basePath: string,
  channel: 'default' | 'audit',
  rejected: RequestScopedLoggingOverrideRejection[],
): void {
  for (const field of REQUEST_SCOPED_RUNTIME_MANAGED_FIELDS) {
    if (field in target) {
      rejected.push({
        path: joinOverridePath(basePath, field),
        message: buildRequestScopedOverrideMessage(field, channel),
      });
    }
  }
}

export function inspectRequestScopedLoggingConfigOverride(
  config: LoggingConfig | undefined,
  basePath = '',
): RequestScopedLoggingOverrideRejection[] {
  if (!isPlainObject(config)) {
    return [];
  }

  const rejected: RequestScopedLoggingOverrideRejection[] = [];
  collectRequestScopedOverrideRejections(config, basePath, 'default', rejected);

  if (isPlainObject(config.audit)) {
    collectRequestScopedOverrideRejections(
      config.audit,
      joinOverridePath(basePath, 'audit'),
      'audit',
      rejected,
    );
  }

  return rejected;
}

function deleteRequestScopedRuntimeManagedFields(target: Record<string, unknown>): void {
  for (const field of REQUEST_SCOPED_RUNTIME_MANAGED_FIELDS) {
    delete target[field];
  }
}

export function sanitizeRequestScopedLoggingConfigOverride(config: LoggingConfig | undefined): {
  sanitized: LoggingConfig | undefined;
  rejected: RequestScopedLoggingOverrideRejection[];
} {
  if (!isPlainObject(config)) {
    return {
      sanitized: config,
      rejected: [],
    };
  }

  const sanitized = cloneValue(config);
  const rejected = inspectRequestScopedLoggingConfigOverride(sanitized);

  if (rejected.length === 0) {
    return {
      sanitized,
      rejected,
    };
  }

  deleteRequestScopedRuntimeManagedFields(sanitized);

  if (isPlainObject(sanitized.audit)) {
    deleteRequestScopedRuntimeManagedFields(sanitized.audit);
    if (Object.keys(sanitized.audit).length === 0) {
      delete sanitized.audit;
    }
  }

  return {
    sanitized,
    rejected,
  };
}

function normalizeProcessorConfigs(processors: LoggingProcessorEntryConfig[] | undefined): LoggingProcessorEntryConfig[] {
  if (!Array.isArray(processors)) {
    return [];
  }

  return processors.map((processor) => {
    if (isLoggingProcessorTemplateReference(processor)) {
      return {
        ...processor,
      };
    }

    return {
      ...processor,
      __resolvedFrom: processor.__resolvedFrom
        ? {
          enrichmentProfile: processor.__resolvedFrom.enrichmentProfile,
          templateChain: processor.__resolvedFrom.templateChain
            ? [...processor.__resolvedFrom.templateChain]
            : undefined,
        }
        : undefined,
      channels: processor.channels ? [...processor.channels] : undefined,
      events: processor.events ? [...processor.events] : undefined,
      config: processor.config ? cloneValue(processor.config) : undefined,
    };
  });
}

function validateSharedConfig(config: SharedLoggingConfigShape, prefix = ''): void {
  const allowedProfiles = new Set([
    ...listLoggingVendorProfileTypes().builtIn,
    ...listLoggingVendorProfileTypes().custom,
  ]);
  const configPrefix = `logging.${prefix}`.replace(/\.$/, '');
  validatePrivacyProfileTemplates(config.templates, configPrefix);
  const resolvedReusableConfig = resolveReusableLoggingConfig({
    outputs: config.outputs,
    delivery: config.delivery,
    remoteDefaults: config.remoteDefaults,
    templates: config.templates,
  }, configPrefix);
  const resolvedEnrichment = resolveEnrichmentPipeline({
    enrichment: config.enrichment,
    processors: normalizeProcessorConfigs(config.processors),
    templates: config.templates,
  }, configPrefix);
  resolvePrivacyPolicyConfig(
    config.redaction,
    config.templates,
    getRedactionDefaults,
    configPrefix,
  );
  const resolvedOutputs = resolvedReusableConfig.outputs;
  const resolvedDelivery = resolvedReusableConfig.delivery;
  const thresholdPolicy = resolvedDelivery?.thresholds;

  if (config.preset && !(config.preset in PRESET_DEFAULTS)) {
    throw new Error(`Invalid ${prefix}logging preset: ${config.preset}`);
  }

  if (config.schemaProfile && !['aetheros', 'ecs', 'otel-flat'].includes(config.schemaProfile)) {
    throw new Error(`Invalid ${prefix}schema profile: ${config.schemaProfile}`);
  }

  assertValidLevel(config.level, `${prefix}log level`);
  assertValidLevel(config.outputs?.stdout?.level, `${prefix}stdout level`);
  assertValidLevel(config.outputs?.file?.level, `${prefix}file level`);
  assertValidLevel(config.outputs?.errorFile?.level, `${prefix}error file level`);

  if (config.outputs?.stdout?.format && !['json', 'pretty'].includes(config.outputs.stdout.format)) {
    throw new Error(`Invalid ${prefix}stdout format: ${config.outputs.stdout.format}`);
  }

  for (const [index, output] of (resolvedOutputs?.http ?? []).entries()) {
    if (output.profile && !allowedProfiles.has(output.profile)) {
      throw new Error(`Invalid HTTP output profile at ${prefix}outputs.http[${index}]: ${output.profile}`);
    }

    if (output.compression && !['none', 'gzip'].includes(output.compression)) {
      throw new Error(`Invalid HTTP output compression at ${prefix}outputs.http[${index}]: ${output.compression}`);
    }

    assertPositiveNumber(output.timeoutMs, `${prefix}outputs.http[${index}].timeoutMs`);
    validateOutputRouting(output.routing, `${prefix}outputs.http[${index}].routing`);
  }

  for (const [index, output] of (resolvedOutputs?.otlp ?? []).entries()) {
    if (!output.url) {
      throw new Error(`${prefix}outputs.otlp[${index}] requires "url"`);
    }

    assertValidHttpUrl(output.url, `${prefix}outputs.otlp[${index}].url`);

    if (output.protocol && output.protocol !== 'http/json') {
      throw new Error(`Invalid OTLP output protocol at ${prefix}outputs.otlp[${index}]: ${output.protocol}`);
    }

    if (output.compression && !['none', 'gzip'].includes(output.compression)) {
      throw new Error(`Invalid OTLP output compression at ${prefix}outputs.otlp[${index}]: ${output.compression}`);
    }

    assertPositiveNumber(output.timeoutMs, `${prefix}outputs.otlp[${index}].timeoutMs`);
    validateOutputRouting(output.routing, `${prefix}outputs.otlp[${index}].routing`);
  }

  for (const [index, sink] of (resolvedOutputs?.sinks ?? []).entries()) {
    validateOutputRouting(sink.routing, `${prefix}outputs.sinks[${index}].routing`);
  }

  assertValidRate(config.sampling?.successRate, `${prefix}sampling.successRate`);
  assertValidRate(config.sampling?.errorRate, `${prefix}sampling.errorRate`);
  assertValidRate(config.sampling?.slowRequests?.rate, `${prefix}sampling.slowRequests.rate`);

  assertNonNegativeInteger(config.capture?.body?.maxSize, `${prefix}capture.body.maxSize`);

  assertStrictPositiveNumber(resolvedDelivery?.queue?.maxItems, `${prefix}delivery.queue.maxItems`);
  assertStrictPositiveNumber(resolvedDelivery?.queue?.maxBytes, `${prefix}delivery.queue.maxBytes`);
  assertPositiveNumber(resolvedDelivery?.queue?.blockTimeoutMs, `${prefix}delivery.queue.blockTimeoutMs`);
  assertStrictPositiveNumber(resolvedDelivery?.batch?.maxItems, `${prefix}delivery.batch.maxItems`);
  assertStrictPositiveNumber(resolvedDelivery?.batch?.maxBytes, `${prefix}delivery.batch.maxBytes`);
  assertPositiveNumber(resolvedDelivery?.batch?.flushIntervalMs, `${prefix}delivery.batch.flushIntervalMs`);
  assertPositiveNumber(resolvedDelivery?.shutdownFlushTimeoutMs, `${prefix}delivery.shutdownFlushTimeoutMs`);
  assertStrictPositiveNumber(resolvedDelivery?.retry?.maxAttempts, `${prefix}delivery.retry.maxAttempts`);
  assertStrictPositiveNumber(resolvedDelivery?.retry?.maxFailures, `${prefix}delivery.retry.maxFailures`);
  assertPositiveNumber(resolvedDelivery?.retry?.initialDelayMs, `${prefix}delivery.retry.initialDelayMs`);
  assertPositiveNumber(resolvedDelivery?.retry?.maxDelayMs, `${prefix}delivery.retry.maxDelayMs`);
  assertStrictPositiveNumber(resolvedDelivery?.spillover?.maxItems, `${prefix}delivery.spillover.maxItems`);
  assertStrictPositiveNumber(resolvedDelivery?.spillover?.maxBytes, `${prefix}delivery.spillover.maxBytes`);
  if (
    resolvedDelivery?.spillover?.path !== undefined
    && (typeof resolvedDelivery.spillover.path !== 'string' || resolvedDelivery.spillover.path.trim().length === 0)
  ) {
    throw new Error(`${prefix}delivery.spillover.path must be a non-empty string when provided`);
  }
  assertPercentThreshold(thresholdPolicy?.queueDepthPct?.warning, `${prefix}delivery.thresholds.queueDepthPct.warning`);
  assertPercentThreshold(thresholdPolicy?.queueDepthPct?.critical, `${prefix}delivery.thresholds.queueDepthPct.critical`);
  assertThresholdOrder(
    thresholdPolicy?.queueDepthPct?.warning,
    thresholdPolicy?.queueDepthPct?.critical,
    `${prefix}delivery.thresholds.queueDepthPct`,
  );
  assertPercentThreshold(
    thresholdPolicy?.spilloverDepthPct?.warning,
    `${prefix}delivery.thresholds.spilloverDepthPct.warning`,
  );
  assertPercentThreshold(
    thresholdPolicy?.spilloverDepthPct?.critical,
    `${prefix}delivery.thresholds.spilloverDepthPct.critical`,
  );
  assertThresholdOrder(
    thresholdPolicy?.spilloverDepthPct?.warning,
    thresholdPolicy?.spilloverDepthPct?.critical,
    `${prefix}delivery.thresholds.spilloverDepthPct`,
  );
  assertPositiveNumber(
    thresholdPolicy?.consecutiveFailures?.warning,
    `${prefix}delivery.thresholds.consecutiveFailures.warning`,
  );
  assertPositiveNumber(
    thresholdPolicy?.consecutiveFailures?.critical,
    `${prefix}delivery.thresholds.consecutiveFailures.critical`,
  );
  assertThresholdOrder(
    thresholdPolicy?.consecutiveFailures?.warning,
    thresholdPolicy?.consecutiveFailures?.critical,
    `${prefix}delivery.thresholds.consecutiveFailures`,
  );
  assertPercentThreshold(thresholdPolicy?.dropRatePct?.warning, `${prefix}delivery.thresholds.dropRatePct.warning`);
  assertPercentThreshold(thresholdPolicy?.dropRatePct?.critical, `${prefix}delivery.thresholds.dropRatePct.critical`);
  assertThresholdOrder(
    thresholdPolicy?.dropRatePct?.warning,
    thresholdPolicy?.dropRatePct?.critical,
    `${prefix}delivery.thresholds.dropRatePct`,
  );
  assertStrictPositiveNumber(
    thresholdPolicy?.dropRatePct?.minEvents,
    `${prefix}delivery.thresholds.dropRatePct.minEvents`,
  );
  assertPositiveNumber(thresholdPolicy?.replayLagMs?.warning, `${prefix}delivery.thresholds.replayLagMs.warning`);
  assertPositiveNumber(thresholdPolicy?.replayLagMs?.critical, `${prefix}delivery.thresholds.replayLagMs.critical`);
  assertThresholdOrder(
    thresholdPolicy?.replayLagMs?.warning,
    thresholdPolicy?.replayLagMs?.critical,
    `${prefix}delivery.thresholds.replayLagMs`,
  );
  assertPositiveNumber(
    thresholdPolicy?.degradedDestinations?.warning,
    `${prefix}delivery.thresholds.degradedDestinations.warning`,
  );
  assertPositiveNumber(
    thresholdPolicy?.degradedDestinations?.critical,
    `${prefix}delivery.thresholds.degradedDestinations.critical`,
  );
  assertThresholdOrder(
    thresholdPolicy?.degradedDestinations?.warning,
    thresholdPolicy?.degradedDestinations?.critical,
    `${prefix}delivery.thresholds.degradedDestinations`,
  );

  validateStaticFields(config.enrichment?.staticFields, `${prefix}enrichment.staticFields`);
  for (const [profileName, profile] of Object.entries(config.templates?.enrichmentProfiles ?? {})) {
    validateStaticFields(
      profile.staticFields,
      `${prefix}templates.enrichmentProfiles.${profileName}.staticFields`,
    );
  }
  validateStaticFields(resolvedEnrichment.staticFields, `${prefix}enrichment.staticFields`);
  compileLoggingProcessors(resolvedEnrichment.processors, `${prefix}processors`);
  try {
    resolveHttpOutputs(resolvedOutputs?.http);
  } catch (error) {
    throw withConfigPrefix(prefix, error);
  }

  try {
    resolveOtlpOutputs(resolvedOutputs?.otlp);
  } catch (error) {
    throw withConfigPrefix(prefix, error);
  }

  validateLoggingSinkConfigs(resolvedOutputs?.sinks, `${prefix}outputs.sinks`);
}

function validateAuditConfig(config: LoggingConfig): void {
  if (!config.audit) {
    return;
  }

  assertNoLegacyFields(config.audit as LoggingConfig);
  const mergedAuditConfig = mergeLoggingConfig(
    stripAuditConfig(config),
    toAuditLoggingConfig(config.audit),
  );
  validateSharedConfig(mergedAuditConfig, 'audit.');
}

export function validateLoggingConfig(config: LoggingConfig): void {
  assertNoLegacyFields(config);
  validateSharedConfig(config);
  assertStrictPositiveInteger(config.inspector?.bufferSize, 'inspector.bufferSize');
  validateAuditConfig(config);
}

function normalizeOutputs(outputs: OutputConfig | undefined): OutputConfig {
  return {
    stdout: {
      enabled: outputs?.stdout?.enabled ?? true,
      format: outputs?.stdout?.format ?? 'json',
      level: outputs?.stdout?.level,
    },
    file: outputs?.file ? { ...outputs.file } : undefined,
    errorFile: outputs?.errorFile ? { ...outputs.errorFile } : undefined,
    http: outputs?.http ? outputs.http.map((output) => ({
      ...output,
      routing: cloneOutputRoutingConfig(output.routing),
      headers: output.headers ? { ...output.headers } : undefined,
      auth: cloneTransportAuthConfig(output.auth),
      tls: cloneTransportTlsConfig(output.tls),
      profileConfig: output.profileConfig ? cloneValue(output.profileConfig) : undefined,
      datadog: output.datadog ? {
        ...output.datadog,
        tags: output.datadog.tags ? [...output.datadog.tags] : undefined,
      } : undefined,
    })) : undefined,
    otlp: outputs?.otlp ? outputs.otlp.map((output) => ({
      ...output,
      routing: cloneOutputRoutingConfig(output.routing),
      headers: output.headers ? { ...output.headers } : undefined,
      auth: cloneTransportAuthConfig(output.auth),
      tls: cloneTransportTlsConfig(output.tls),
      resourceAttributes: output.resourceAttributes ? { ...output.resourceAttributes } : undefined,
    })) : undefined,
    sinks: outputs?.sinks ? outputs.sinks.map((sink) => ({
      ...sink,
      routing: cloneOutputRoutingConfig(sink.routing),
      config: sink.config ? cloneValue(sink.config) : undefined,
    })) : undefined,
  };
}

function hasEnabledOutputs(outputs: OutputConfig): boolean {
  return hasEnabledLocalOutputs(outputs) || hasEnabledRemoteOutputs(outputs);
}

export function requiresDedicatedLogger(outputs: OutputConfig): boolean {
  return outputs.stdout?.enabled === false
    || outputs.stdout?.format === 'pretty'
    || outputs.stdout?.level !== undefined
    || outputs.file?.enabled === true
    || outputs.errorFile?.enabled === true;
}

export function mergeLoggingConfig(base: LoggingConfig, override: LoggingConfig = {}): LoggingConfig {
  return deepMergeValues(base, override) as LoggingConfig;
}

function stripAuditConfig(config: LoggingConfig): Omit<LoggingConfig, 'audit'> {
  const rest = { ...config };
  delete rest.audit;
  return rest;
}

function toAuditLoggingConfig(config: AuditConfig | undefined): LoggingConfig {
  if (!config) {
    return {};
  }

  const rest = { ...config };
  delete rest.enabled;
  delete rest.include;
  return rest;
}

function buildRuntimeChannelPolicy(
  config: LoggingConfig,
  prefix = 'logging',
): RuntimeChannelPolicy {
  const reusableConfig = resolveReusableLoggingConfig({
    outputs: config.outputs,
    delivery: config.delivery,
    remoteDefaults: config.remoteDefaults,
    templates: config.templates,
  });
  const resolvedEnrichment = resolveEnrichmentPipeline({
    enrichment: config.enrichment,
    processors: normalizeProcessorConfigs(config.processors),
    templates: config.templates,
  }, prefix);
  const outputs = normalizeOutputs(reusableConfig.outputs);
  const localOutputsEnabled = hasEnabledLocalOutputs(outputs);
  const remoteHttpEnabled = Array.isArray(outputs.http) && outputs.http.some((output) => output.enabled !== false);
  const remoteOtlpEnabled = Array.isArray(outputs.otlp) && outputs.otlp.some((output) => output.enabled !== false);
  const remoteOutputsEnabled = hasEnabledRemoteOutputs(outputs);
  const resolvedPrivacy = resolvePrivacyPolicyConfig(
    config.redaction,
    config.templates,
    getRedactionDefaults,
    prefix,
  );

  return {
    preset: config.preset ?? 'service',
    level: config.level ?? 'info',
    schemaProfile: config.schemaProfile ?? 'aetheros',
    outputs,
    delivery: normalizeDeliveryConfig(reusableConfig.delivery),
    deliveryTemplate: reusableConfig.delivery?.__resolvedFrom?.template,
    outputsMuted: !hasEnabledOutputs(outputs),
    localOutputsEnabled,
    remoteHttpEnabled,
    remoteOtlpEnabled,
    remoteOutputsEnabled,
    capture: {
      request: {
        enabled: config.capture?.request?.enabled ?? false,
        headers: config.capture?.request?.headers ?? false,
        body: config.capture?.request?.body ?? false,
      },
      response: {
        enabled: config.capture?.response?.enabled ?? true,
        headers: config.capture?.response?.headers ?? false,
        body: config.capture?.response?.body ?? false,
      },
      error: {
        enabled: config.capture?.error?.enabled ?? true,
        includeStack: config.capture?.error?.includeStack ?? true,
      },
      body: {
        maxSize: config.capture?.body?.maxSize ?? 32768,
        excludeContentTypes: config.capture?.body?.excludeContentTypes ?? DEFAULT_BODY_EXCLUDE_CONTENT_TYPES,
      },
    },
    sampling: {
      successRate: config.sampling?.successRate ?? 1,
      errorRate: config.sampling?.errorRate ?? 1,
      slowRequests: {
        thresholdMs: config.sampling?.slowRequests?.thresholdMs ?? 3000,
        rate: config.sampling?.slowRequests?.rate ?? 1,
        level: config.sampling?.slowRequests?.level ?? 'warn',
      },
    },
    redaction: resolvedPrivacy,
    traceHeaderPriority: config.trace?.headerPriority ?? DEFAULT_TRACE_HEADER_PRIORITY,
    service: config.service,
    enrichmentProfiles: resolvedEnrichment.profiles,
    processorTemplates: resolvedEnrichment.processorTemplates,
    staticFields: resolvedEnrichment.staticFields,
    processors: resolvedEnrichment.processors,
  };
}

export function normalizeConfig(config: LoggingConfig): RuntimePolicy {
  validateLoggingConfig(config);

  const preset = config.preset ?? 'service';
  const merged = mergeLoggingConfig(PRESET_DEFAULTS[preset], config);
  const mainConfig = stripAuditConfig(merged) as LoggingConfig;
  const basePolicy = buildRuntimeChannelPolicy(mainConfig, 'logging');
  const auditConfig = mergeLoggingConfig(mainConfig, toAuditLoggingConfig(merged.audit));
  const auditPolicy = buildRuntimeChannelPolicy(auditConfig, 'logging.audit');

  return {
    ...basePolicy,
    audit: {
      ...auditPolicy,
      enabled: merged.audit?.enabled ?? false,
      include: {
        request: merged.audit?.include?.request ?? false,
        response: merged.audit?.include?.response ?? true,
        error: merged.audit?.include?.error ?? true,
      },
    },
  };
}

export function shouldBufferRequestBody(config: LoggingConfig): boolean {
  const policy = normalizeConfig(config);
  return (policy.capture.request.enabled && policy.capture.request.body)
    || (
      policy.audit.enabled
      && policy.audit.include.request
      && policy.audit.capture.request.enabled
      && policy.audit.capture.request.body
    );
}

function sanitizeHttpOutputView<T extends Record<string, unknown>>(output: T): T {
  const auth = readTransportAuthConfig(output.auth);
  const tls = readTransportTlsConfig(output.tls);
  return {
    ...cloneValue(output),
    headers: sanitizeHeaderRecord(isStringRecord(output.headers) ? output.headers : undefined),
    auth: auth ? sanitizeTransportAuthConfig(auth) : isPlainObject(output.auth) ? cloneValue(output.auth) : undefined,
    tls: tls ? sanitizeTransportTlsConfig(tls) : isPlainObject(output.tls) ? cloneValue(output.tls) : undefined,
    profileConfig: isPlainObject(output.profileConfig) ? cloneValue(output.profileConfig) : output.profileConfig,
    datadog: isPlainObject(output.datadog) ? {
      ...cloneValue(output.datadog),
      apiKey: typeof output.datadog.apiKey === 'string' ? '[REDACTED]' : undefined,
      tags: Array.isArray(output.datadog.tags) ? [...output.datadog.tags] : output.datadog.tags,
    } : output.datadog,
  } as T;
}

function sanitizeOtlpOutputView<T extends Record<string, unknown>>(output: T): T {
  const auth = readTransportAuthConfig(output.auth);
  const tls = readTransportTlsConfig(output.tls);
  return {
    ...cloneValue(output),
    headers: sanitizeHeaderRecord(isStringRecord(output.headers) ? output.headers : undefined),
    auth: auth ? sanitizeTransportAuthConfig(auth) : isPlainObject(output.auth) ? cloneValue(output.auth) : undefined,
    tls: tls ? sanitizeTransportTlsConfig(tls) : isPlainObject(output.tls) ? cloneValue(output.tls) : undefined,
    resourceAttributes: isPlainObject(output.resourceAttributes)
      ? cloneValue(output.resourceAttributes)
      : output.resourceAttributes,
  } as T;
}

function sanitizeSinkConfigView(
  config: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!config) {
    return undefined;
  }

  const sanitized = cloneValue(config);
  if (isPlainObject(sanitized.auth)) {
    const auth = readTransportAuthConfig(sanitized.auth);
    sanitized.auth = auth ? sanitizeTransportAuthConfig(auth) : sanitized.auth;
  }

  if (isPlainObject(sanitized.tls)) {
    const tls = readTransportTlsConfig(sanitized.tls);
    sanitized.tls = tls ? sanitizeTransportTlsConfig(tls) : sanitized.tls;
  }

  if (isStringRecord(sanitized.headers)) {
    sanitized.headers = sanitizeHeaderRecord(sanitized.headers);
  }

  return sanitized;
}

function sanitizeSinkOutputView<T extends Record<string, unknown>>(sink: T): T {
  return {
    ...cloneValue(sink),
    config: sanitizeSinkConfigView(isPlainObject(sink.config) ? sink.config : undefined),
  } as T;
}

function sanitizeOutputConfigView(outputs: OutputConfig | undefined): OutputConfig | undefined {
  if (!outputs) {
    return undefined;
  }

  return {
    stdout: outputs.stdout ? { ...outputs.stdout } : undefined,
    file: outputs.file ? { ...outputs.file } : undefined,
    errorFile: outputs.errorFile ? { ...outputs.errorFile } : undefined,
    http: outputs.http?.map((output) => ({
      ...output,
      headers: sanitizeHeaderRecord(output.headers),
      auth: sanitizeTransportAuthConfig(output.auth),
      tls: sanitizeTransportTlsConfig(output.tls),
      profileConfig: output.profileConfig ? cloneValue(output.profileConfig) : undefined,
      datadog: output.datadog ? {
        ...output.datadog,
        apiKey: output.datadog.apiKey ? '[REDACTED]' : undefined,
        tags: output.datadog.tags ? [...output.datadog.tags] : undefined,
      } : undefined,
    })),
    otlp: outputs.otlp?.map((output) => ({
      ...output,
      headers: sanitizeHeaderRecord(output.headers),
      auth: sanitizeTransportAuthConfig(output.auth),
      tls: sanitizeTransportTlsConfig(output.tls),
      resourceAttributes: output.resourceAttributes ? { ...output.resourceAttributes } : undefined,
    })),
    sinks: outputs.sinks?.map((sink) => ({
      ...sink,
      config: sanitizeSinkConfigView(sink.config),
    })),
  };
}

function sanitizeRemoteDefaultsView(
  remoteDefaults: LoggingConfig['remoteDefaults'],
): LoggingConfig['remoteDefaults'] {
  if (!remoteDefaults) {
    return undefined;
  }

  return {
    http: remoteDefaults.http ? sanitizeHttpOutputView(remoteDefaults.http) : undefined,
    otlp: remoteDefaults.otlp ? sanitizeOtlpOutputView(remoteDefaults.otlp) : undefined,
    sinks: remoteDefaults.sinks
      ? Object.fromEntries(Object.entries(remoteDefaults.sinks).map(([type, config]) => [
        type,
        sanitizeSinkOutputView(config),
      ]))
      : undefined,
  };
}

function sanitizeTemplatesView(
  templates: LoggingConfig['templates'],
): LoggingConfig['templates'] {
  if (!templates) {
    return undefined;
  }

  return {
    delivery: templates.delivery ? cloneValue(templates.delivery) : undefined,
    redactionProfiles: templates.redactionProfiles
      ? cloneValue(templates.redactionProfiles)
      : undefined,
    maskingProfiles: templates.maskingProfiles
      ? cloneValue(templates.maskingProfiles)
      : undefined,
    enrichmentProfiles: templates.enrichmentProfiles
      ? cloneValue(templates.enrichmentProfiles)
      : undefined,
    processors: templates.processors
      ? cloneValue(templates.processors)
      : undefined,
    outputs: templates.outputs ? {
      http: templates.outputs.http
        ? Object.fromEntries(Object.entries(templates.outputs.http).map(([name, config]) => [
          name,
          sanitizeHttpOutputView(config),
        ]))
        : undefined,
      otlp: templates.outputs.otlp
        ? Object.fromEntries(Object.entries(templates.outputs.otlp).map(([name, config]) => [
          name,
          sanitizeOtlpOutputView(config),
        ]))
        : undefined,
      sinks: templates.outputs.sinks
        ? Object.fromEntries(Object.entries(templates.outputs.sinks).map(([name, config]) => [
          name,
          sanitizeSinkOutputView(config),
        ]))
        : undefined,
    } : undefined,
  };
}

export function sanitizeLoggingConfigView(config: LoggingConfig): LoggingConfig {
  return {
    ...cloneValue(config),
    outputs: sanitizeOutputConfigView(config.outputs),
    remoteDefaults: sanitizeRemoteDefaultsView(config.remoteDefaults),
    templates: sanitizeTemplatesView(config.templates),
    audit: config.audit ? {
      ...cloneValue(config.audit),
      outputs: sanitizeOutputConfigView(config.audit.outputs),
      remoteDefaults: sanitizeRemoteDefaultsView(config.audit.remoteDefaults),
      templates: sanitizeTemplatesView(config.audit.templates),
    } : undefined,
  };
}
