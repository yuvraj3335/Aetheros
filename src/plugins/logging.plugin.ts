import os from 'node:os';
import pino, { Logger } from 'pino';
import type { PlugContext } from '../core/context.js';
import type { Plugin, PluginConfig } from './plugin.interface.js';
import { createMasker, type Masker, type MaskingConfig } from './logging/masking.js';
import { HttpDeliveryManager, normalizeDeliveryConfig, type ResolvedDeliveryConfig } from './logging/http-delivery.js';
import { OtlpDeliveryManager } from './logging/otlp-delivery.js';
import {
  buildTransportConfig,
  hasEnabledLocalOutputs,
  hasEnabledRemoteOutputs,
  type DeliveryConfig,
  type OutputConfig,
} from './logging/transports.js';
import {
  compileLoggingProcessors,
  describeLoggingProcessors,
  listLoggingProcessorTypes,
  registerLoggingProcessor,
  resetLoggingProcessorRegistry,
  unregisterLoggingProcessor,
  type CompiledLoggingProcessor,
  type LoggingProcessorConfig,
  type LoggingProcessorRuntimeState,
} from './logging/processors.js';
import { SUPPORTED_DELIVERY_ACTIONS, type DeliveryControlAction } from './logging/delivery-controls.js';
import {
  compileLoggingSinks,
  createBufferedHttpLoggingSink,
  describeLoggingSinks,
  listLoggingSinkTypes,
  registerLoggingSink,
  resetLoggingSinkRegistry,
  unregisterLoggingSink,
  validateLoggingSinkConfigs,
  type CompiledLoggingSink,
  type LoggingSinkEvent,
  type LoggingSinkRuntimeState,
} from './logging/sinks.js';
import {
  listLoggingVendorProfileTypes,
  registerLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
  unregisterLoggingVendorProfile,
} from './logging/vendor-profiles.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LoggingPreset = 'dev' | 'service' | 'high-volume' | 'compliance';
export type SchemaProfile = 'plugcore' | 'ecs' | 'otel-flat';
export type RedactionProfile = 'default' | 'strict';

export interface ServiceConfig {
  name?: string;
  version?: string;
  environment?: string;
  hostname?: string;
}

export interface CaptureEventConfig {
  enabled?: boolean;
  headers?: boolean;
  body?: boolean;
}

export interface CaptureErrorConfig {
  enabled?: boolean;
  includeStack?: boolean;
}

export interface BodyCaptureConfig {
  maxSize?: number;
  excludeContentTypes?: string[];
}

export interface CaptureConfig {
  request?: CaptureEventConfig;
  response?: CaptureEventConfig;
  error?: CaptureErrorConfig;
  body?: BodyCaptureConfig;
}

export interface SlowRequestSamplingConfig {
  thresholdMs?: number;
  rate?: number;
  level?: 'warn' | 'error';
}

export interface SamplingConfig {
  successRate?: number;
  errorRate?: number;
  slowRequests?: SlowRequestSamplingConfig;
}

export interface RedactionConfig {
  profile?: RedactionProfile;
  headers?: string[];
  queryParams?: string[];
  bodyFields?: string[];
  masking?: MaskingConfig;
}

export interface TraceConfig {
  headerPriority?: string[];
}

export interface EnrichmentConfig {
  staticFields?: Record<string, string | number | boolean>;
}

export interface AuditIncludeConfig {
  request?: boolean;
  response?: boolean;
  error?: boolean;
}

export interface AuditConfig extends PluginConfig {
  enabled?: boolean;
  include?: AuditIncludeConfig;
  preset?: LoggingPreset;
  level?: LogLevel;
  schemaProfile?: SchemaProfile;
  outputs?: OutputConfig;
  delivery?: DeliveryConfig;
  capture?: CaptureConfig;
  sampling?: SamplingConfig;
  redaction?: RedactionConfig;
  trace?: TraceConfig;
  service?: ServiceConfig;
  enrichment?: EnrichmentConfig;
  processors?: LoggingProcessorConfig[];
}

export interface LoggingConfig extends PluginConfig {
  preset?: LoggingPreset;
  level?: LogLevel;
  schemaProfile?: SchemaProfile;
  outputs?: OutputConfig;
  delivery?: DeliveryConfig;
  capture?: CaptureConfig;
  sampling?: SamplingConfig;
  redaction?: RedactionConfig;
  trace?: TraceConfig;
  service?: ServiceConfig;
  enrichment?: EnrichmentConfig;
  processors?: LoggingProcessorConfig[];
  audit?: AuditConfig;
}

interface SharedLoggingConfigShape {
  preset?: LoggingPreset;
  level?: LogLevel;
  schemaProfile?: SchemaProfile;
  outputs?: OutputConfig;
  delivery?: DeliveryConfig;
  capture?: CaptureConfig;
  sampling?: SamplingConfig;
  redaction?: RedactionConfig;
  trace?: TraceConfig;
  service?: ServiceConfig;
  enrichment?: EnrichmentConfig;
  processors?: LoggingProcessorConfig[];
}

interface ResolvedCaptureEventPolicy {
  enabled: boolean;
  headers: boolean;
  body: boolean;
}

interface ResolvedCaptureErrorPolicy {
  enabled: boolean;
  includeStack: boolean;
}

interface ResolvedBodyCapturePolicy {
  maxSize: number;
  excludeContentTypes: string[];
}

interface ResolvedCapturePolicy {
  request: ResolvedCaptureEventPolicy;
  response: ResolvedCaptureEventPolicy;
  error: ResolvedCaptureErrorPolicy;
  body: ResolvedBodyCapturePolicy;
}

interface ResolvedSlowRequestSamplingPolicy {
  thresholdMs: number;
  rate: number;
  level: 'warn' | 'error';
}

interface ResolvedSamplingPolicy {
  successRate: number;
  errorRate: number;
  slowRequests: ResolvedSlowRequestSamplingPolicy;
}

interface ResolvedRedactionPolicy {
  profile: RedactionProfile;
  headers: string[];
  queryParams: string[];
  bodyFields: string[];
  masking?: MaskingConfig;
}

interface RuntimeChannelPolicy {
  preset: LoggingPreset;
  level: LogLevel;
  schemaProfile: SchemaProfile;
  outputs: OutputConfig;
  delivery: ResolvedDeliveryConfig;
  outputsMuted: boolean;
  localOutputsEnabled: boolean;
  remoteHttpEnabled: boolean;
  remoteOtlpEnabled: boolean;
  remoteOutputsEnabled: boolean;
  capture: ResolvedCapturePolicy;
  sampling: ResolvedSamplingPolicy;
  redaction: ResolvedRedactionPolicy;
  traceHeaderPriority: string[];
  service: ServiceConfig | undefined;
  staticFields: Record<string, string | number | boolean>;
  processors: LoggingProcessorConfig[];
}

interface RuntimeAuditPolicy extends RuntimeChannelPolicy {
  enabled: boolean;
  include: {
    request: boolean;
    response: boolean;
    error: boolean;
  };
}

interface RuntimePolicy extends RuntimeChannelPolicy {
  audit: RuntimeAuditPolicy;
}

type EventType = 'http.request' | 'http.response' | 'http.error';
type EventOutcome = 'received' | 'success' | 'failure';
type LogEvent = Record<string, unknown>;

interface ChannelRuntime {
  logger: Logger | null;
  httpDeliveryManager: HttpDeliveryManager | null;
  otlpDeliveryManager: OtlpDeliveryManager | null;
  sinks: CompiledLoggingSink[];
}

type LoggingRuntimeChannelName = 'default' | 'audit';
type LoggingRuntimeTransportName = 'http' | 'otlp';

export interface CanonicalLogEvent {
  eventType: EventType;
  channel: 'http' | 'audit';
  outcome: EventOutcome;
  message: string;
  level: LogLevel;
  timestamp: string;
  requestId: string;
  correlationId: string;
  traceId?: string;
  spanId?: string;
  method: string;
  path: string;
  url: string;
  clientIp: string;
  userAgent?: string;
  statusCode?: number;
  durationMs?: number;
  query?: Record<string, string | string[]>;
  requestHeaders?: Record<string, string | string[]>;
  responseHeaders?: Record<string, string | string[]>;
  requestBody?: string;
  responseBody?: string;
  service: Record<string, string>;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
  timing?: {
    proxyDurationMs: number;
    totalDurationMs: number;
    pluginDurations: Record<string, number>;
  };
  slow?: boolean;
  enrichments?: Record<string, unknown>;
  staticFields?: Record<string, string | number | boolean>;
}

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

const PRESET_DEFAULTS: Record<LoggingPreset, LoggingConfig> = {
  dev: {
    preset: 'dev',
    level: 'debug',
    schemaProfile: 'plugcore',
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
    schemaProfile: 'plugcore',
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
    schemaProfile: 'plugcore',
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
    schemaProfile: 'plugcore',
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

const TEXT_CONTENT_TYPES = [
  'application/json',
  'text/',
  'application/xml',
  'application/x-www-form-urlencoded',
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = cloneValue(entry);
    }
    return result as T;
  }

  return value;
}

function deepMergeValues(base: unknown, override: unknown): unknown {
  if (override === undefined) {
    return cloneValue(base);
  }

  if (Array.isArray(override)) {
    return cloneValue(override);
  }

  if (isPlainObject(base) && isPlainObject(override)) {
    const result: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(base), ...Object.keys(override)]);

    for (const key of keys) {
      result[key] = deepMergeValues(base[key], override[key]);
    }

    return result;
  }

  return cloneValue(override);
}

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

  if (value < 0 || value > 1) {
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

function validateSharedConfig(config: SharedLoggingConfigShape, prefix = ''): void {
  if (config.preset && !(config.preset in PRESET_DEFAULTS)) {
    throw new Error(`Invalid ${prefix}logging preset: ${config.preset}`);
  }

  if (config.schemaProfile && !['plugcore', 'ecs', 'otel-flat'].includes(config.schemaProfile)) {
    throw new Error(`Invalid ${prefix}schema profile: ${config.schemaProfile}`);
  }

  assertValidLevel(config.level, `${prefix}log level`);
  assertValidLevel(config.outputs?.stdout?.level, `${prefix}stdout level`);
  assertValidLevel(config.outputs?.file?.level, `${prefix}file level`);
  assertValidLevel(config.outputs?.errorFile?.level, `${prefix}error file level`);

  if (config.outputs?.stdout?.format && !['json', 'pretty'].includes(config.outputs.stdout.format)) {
    throw new Error(`Invalid ${prefix}stdout format: ${config.outputs.stdout.format}`);
  }

  for (const [index, output] of (config.outputs?.http ?? []).entries()) {
    if (output.profile && !['generic', 'datadog'].includes(output.profile)) {
      throw new Error(`Invalid HTTP output profile at ${prefix}outputs.http[${index}]: ${output.profile}`);
    }

    if (output.format && !['json-array', 'ndjson'].includes(output.format)) {
      throw new Error(`Invalid HTTP output format at ${prefix}outputs.http[${index}]: ${output.format}`);
    }

    if (output.compression && !['none', 'gzip'].includes(output.compression)) {
      throw new Error(`Invalid HTTP output compression at ${prefix}outputs.http[${index}]: ${output.compression}`);
    }

    assertPositiveNumber(output.timeoutMs, `${prefix}outputs.http[${index}].timeoutMs`);
  }

  for (const [index, output] of (config.outputs?.otlp ?? []).entries()) {
    if (output.protocol && output.protocol !== 'http/json') {
      throw new Error(`Invalid OTLP output protocol at ${prefix}outputs.otlp[${index}]: ${output.protocol}`);
    }

    if (output.compression && !['none', 'gzip'].includes(output.compression)) {
      throw new Error(`Invalid OTLP output compression at ${prefix}outputs.otlp[${index}]: ${output.compression}`);
    }

    assertPositiveNumber(output.timeoutMs, `${prefix}outputs.otlp[${index}].timeoutMs`);
  }

  assertValidRate(config.sampling?.successRate, `${prefix}sampling.successRate`);
  assertValidRate(config.sampling?.errorRate, `${prefix}sampling.errorRate`);
  assertValidRate(config.sampling?.slowRequests?.rate, `${prefix}sampling.slowRequests.rate`);

  if (config.capture?.body?.maxSize !== undefined && config.capture.body.maxSize < 0) {
    throw new Error(`${prefix}capture.body.maxSize must be >= 0`);
  }

  assertPositiveNumber(config.delivery?.queue?.maxItems, `${prefix}delivery.queue.maxItems`);
  assertPositiveNumber(config.delivery?.queue?.maxBytes, `${prefix}delivery.queue.maxBytes`);
  assertPositiveNumber(config.delivery?.queue?.blockTimeoutMs, `${prefix}delivery.queue.blockTimeoutMs`);
  assertPositiveNumber(config.delivery?.batch?.maxItems, `${prefix}delivery.batch.maxItems`);
  assertPositiveNumber(config.delivery?.batch?.maxBytes, `${prefix}delivery.batch.maxBytes`);
  assertPositiveNumber(config.delivery?.batch?.flushIntervalMs, `${prefix}delivery.batch.flushIntervalMs`);
  assertPositiveNumber(config.delivery?.retry?.maxAttempts, `${prefix}delivery.retry.maxAttempts`);
  assertPositiveNumber(config.delivery?.retry?.initialDelayMs, `${prefix}delivery.retry.initialDelayMs`);
  assertPositiveNumber(config.delivery?.retry?.maxDelayMs, `${prefix}delivery.retry.maxDelayMs`);

  compileLoggingProcessors(config.processors, `${prefix}processors`);
  validateLoggingSinkConfigs(config.outputs?.sinks, `${prefix}outputs.sinks`);
}

function validateAuditConfig(config: AuditConfig | undefined): void {
  if (!config) {
    return;
  }

  assertNoLegacyFields(config as LoggingConfig);
  validateSharedConfig(config, 'audit.');
}

function validateConfig(config: LoggingConfig): void {
  assertNoLegacyFields(config);
  validateSharedConfig(config);
  validateAuditConfig(config.audit);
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
      headers: output.headers ? { ...output.headers } : undefined,
      datadog: output.datadog ? {
        ...output.datadog,
        tags: output.datadog.tags ? [...output.datadog.tags] : undefined,
      } : undefined,
    })) : undefined,
    otlp: outputs?.otlp ? outputs.otlp.map((output) => ({
      ...output,
      headers: output.headers ? { ...output.headers } : undefined,
      resourceAttributes: output.resourceAttributes ? { ...output.resourceAttributes } : undefined,
    })) : undefined,
    sinks: outputs?.sinks ? outputs.sinks.map((sink) => ({
      ...sink,
      config: sink.config ? cloneValue(sink.config) : undefined,
    })) : undefined,
  };
}

function normalizeProcessorConfigs(processors: LoggingProcessorConfig[] | undefined): LoggingProcessorConfig[] {
  if (!Array.isArray(processors)) {
    return [];
  }

  return processors.map((processor) => ({
    ...processor,
    channels: processor.channels ? [...processor.channels] : undefined,
    events: processor.events ? [...processor.events] : undefined,
    config: processor.config ? cloneValue(processor.config) : undefined,
  }));
}

function hasEnabledOutputs(outputs: OutputConfig): boolean {
  return hasEnabledLocalOutputs(outputs) || hasEnabledRemoteOutputs(outputs);
}

function requiresDedicatedLogger(outputs: OutputConfig): boolean {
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

function buildRuntimeChannelPolicy(config: LoggingConfig): RuntimeChannelPolicy {
  const outputs = normalizeOutputs(config.outputs);
  const localOutputsEnabled = hasEnabledLocalOutputs(outputs);
  const remoteHttpEnabled = Array.isArray(outputs.http) && outputs.http.some((output) => output.enabled !== false);
  const remoteOtlpEnabled = Array.isArray(outputs.otlp) && outputs.otlp.some((output) => output.enabled !== false);
  const remoteOutputsEnabled = hasEnabledRemoteOutputs(outputs);
  const profile = config.redaction?.profile ?? 'default';
  const redactionDefaults = getRedactionDefaults(profile);

  return {
    preset: config.preset ?? 'service',
    level: config.level ?? 'info',
    schemaProfile: config.schemaProfile ?? 'plugcore',
    outputs,
    delivery: normalizeDeliveryConfig(config.delivery),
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
    redaction: {
      profile,
      headers: config.redaction?.headers ?? redactionDefaults.headers,
      queryParams: config.redaction?.queryParams ?? redactionDefaults.queryParams,
      bodyFields: config.redaction?.bodyFields ?? redactionDefaults.bodyFields,
      masking: config.redaction?.masking,
    },
    traceHeaderPriority: config.trace?.headerPriority ?? DEFAULT_TRACE_HEADER_PRIORITY,
    service: config.service,
    staticFields: config.enrichment?.staticFields ?? {},
    processors: normalizeProcessorConfigs(config.processors),
  };
}

export function normalizeConfig(config: LoggingConfig): RuntimePolicy {
  assertNoLegacyFields(config);

  const preset = config.preset ?? 'service';
  const merged = mergeLoggingConfig(PRESET_DEFAULTS[preset], config);
  const mainConfig = stripAuditConfig(merged) as LoggingConfig;
  const basePolicy = buildRuntimeChannelPolicy(mainConfig);
  const auditConfig = mergeLoggingConfig(mainConfig, toAuditLoggingConfig(merged.audit));
  const auditPolicy = buildRuntimeChannelPolicy(auditConfig);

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

function isTextContentType(contentType: string | undefined): boolean {
  if (!contentType) {
    return true;
  }

  const lower = contentType.toLowerCase();
  return TEXT_CONTENT_TYPES.some((type) => lower.includes(type));
}

function truncateStringToBytes(value: string, maxBytes: number): string {
  const buf = Buffer.from(value, 'utf-8');
  if (buf.length <= maxBytes) {
    return value;
  }

  return buf.subarray(0, maxBytes).toString('utf-8') + `... [truncated, ${buf.length} bytes total]`;
}

function sanitizeHeaders(
  headers: Record<string, string | string[] | undefined>,
  redactHeaders: string[],
): Record<string, string | string[]> {
  const normalized = new Set(redactHeaders.map((header) => header.toLowerCase()));
  const sanitized: Record<string, string | string[]> = {};

  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }

    sanitized[key] = normalized.has(key.toLowerCase()) ? '[REDACTED]' : value;
  }

  return sanitized;
}

function redactQueryParams(
  query: Record<string, string | string[]>,
  redactKeys: string[],
): Record<string, string | string[]> | undefined {
  if (Object.keys(query).length === 0) {
    return undefined;
  }

  const normalized = new Set(redactKeys.map((key) => key.toLowerCase()));
  const result: Record<string, string | string[]> = {};

  for (const [key, value] of Object.entries(query)) {
    result[key] = normalized.has(key.toLowerCase()) ? '[REDACTED]' : value;
  }

  return result;
}

function redactParsedBody(value: unknown, fieldSet: Set<string>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactParsedBody(item, fieldSet));
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (fieldSet.has(key.toLowerCase())) {
        result[key] = '[REDACTED]';
      } else {
        result[key] = redactParsedBody(entry, fieldSet);
      }
    }
    return result;
  }

  return value;
}

function redactBodyFields(bodyValue: string, redactKeys: string[]): string {
  if (redactKeys.length === 0) {
    return bodyValue;
  }

  try {
    const parsed = JSON.parse(bodyValue);
    const redacted = redactParsedBody(parsed, new Set(redactKeys.map((key) => key.toLowerCase())));
    return JSON.stringify(redacted);
  } catch {
    return bodyValue;
  }
}

function processBody(
  body: Buffer | null,
  contentType: string | undefined,
  bodyConfig: ResolvedBodyCapturePolicy,
  masker: Masker | null,
  redactBodyFieldsList: string[],
): { value?: string; error?: string } {
  if (!body) {
    return {};
  }

  if (contentType) {
    const lower = contentType.toLowerCase();
    if (bodyConfig.excludeContentTypes.some((excluded) => lower.includes(excluded.toLowerCase()))) {
      return {};
    }
  }

  if (!isTextContentType(contentType)) {
    return { value: `<binary, ${body.length} bytes>` };
  }

  try {
    let result = body.toString('utf-8');
    result = redactBodyFields(result, redactBodyFieldsList);
    if (masker) {
      result = masker.mask(result);
    }
    result = truncateStringToBytes(result, bodyConfig.maxSize);
    return { value: result };
  } catch (error) {
    return {
      value: '<unable to parse>',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function deterministicSample(requestId: string, rate: number): boolean {
  if (rate >= 1) {
    return true;
  }

  if (rate <= 0) {
    return false;
  }

  let hash = 0;
  for (let index = 0; index < requestId.length; index += 1) {
    hash = ((hash << 5) - hash) + requestId.charCodeAt(index);
    hash |= 0;
  }

  const normalized = (Math.abs(hash) % 10000) / 10000;
  return normalized < rate;
}

function shouldLogResponse(
  policy: RuntimeChannelPolicy,
  statusCode: number,
  durationMs: number,
  requestId: string,
): { shouldLog: boolean; level: LogLevel; slow: boolean } {
  const isSlow = durationMs >= policy.sampling.slowRequests.thresholdMs;
  if (isSlow && deterministicSample(requestId, policy.sampling.slowRequests.rate)) {
    return {
      shouldLog: true,
      level: policy.sampling.slowRequests.level,
      slow: true,
    };
  }

  const isErrorStatus = statusCode >= 400;
  if (isErrorStatus) {
    return {
      shouldLog: deterministicSample(requestId, policy.sampling.errorRate),
      level: statusCode >= 500 ? 'error' : 'warn',
      slow: false,
    };
  }

  if (!policy.capture.response.enabled) {
    return { shouldLog: false, level: policy.level, slow: false };
  }

  return {
    shouldLog: deterministicSample(requestId, policy.sampling.successRate),
    level: policy.level,
    slow: false,
  };
}

function collectLogEnrichments(
  state: Map<string, unknown>,
  masker: Masker | null,
  prefixes: string[] = ['_log.'],
): Record<string, unknown> | undefined {
  const enrichments: Record<string, unknown> = {};

  for (const [key, value] of state.entries()) {
    for (const prefix of prefixes) {
      if (key.startsWith(prefix)) {
        enrichments[key.slice(prefix.length)] = value;
      }
    }
  }

  if (Object.keys(enrichments).length === 0) {
    return undefined;
  }

  return masker ? masker.maskObject(enrichments) as Record<string, unknown> : enrichments;
}

function resolveServiceMetadata(config: ServiceConfig | undefined): Record<string, string> {
  return {
    serviceName: config?.name ?? process.env.OTEL_SERVICE_NAME ?? process.env.SERVICE_NAME ?? 'plugcore',
    serviceVersion: config?.version ?? '1.0.0',
    environment: config?.environment ?? process.env.NODE_ENV ?? 'development',
    hostname: config?.hostname ?? os.hostname(),
  };
}

function toPlugcoreSchema(event: CanonicalLogEvent): LogEvent {
  const flattened: LogEvent = {
    msg: event.message,
    eventType: event.eventType,
    channel: event.channel,
    outcome: event.outcome,
    timestamp: event.timestamp,
    requestId: event.requestId,
    correlationId: event.correlationId,
    method: event.method,
    path: event.path,
    url: event.url,
    clientIp: event.clientIp,
    userAgent: event.userAgent,
    statusCode: event.statusCode,
    durationMs: event.durationMs,
    requestHeaders: event.requestHeaders,
    responseHeaders: event.responseHeaders,
    requestBody: event.requestBody,
    responseBody: event.responseBody,
    query: event.query,
    error: event.error,
    timing: event.timing,
    slow: event.slow,
    ...event.service,
    ...(event.staticFields ?? {}),
    ...(event.enrichments ?? {}),
  };

  if (event.traceId) {
    flattened.traceId = event.traceId;
  }
  if (event.spanId) {
    flattened.spanId = event.spanId;
  }

  return flattened;
}

function toEcsSchema(event: CanonicalLogEvent): LogEvent {
  const flat = toPlugcoreSchema(event);
  const ecs: LogEvent = {
    '@timestamp': event.timestamp,
    message: event.message,
    'log.level': event.level,
    'event.kind': 'event',
    'event.category': ['web'],
    'event.type': [event.eventType],
    'event.outcome': event.outcome,
    'labels.channel': event.channel,
  };

  if (event.traceId) ecs['trace.id'] = event.traceId;
  if (event.spanId) ecs['span.id'] = event.spanId;
  ecs['labels.requestId'] = event.requestId;
  ecs['labels.correlationId'] = event.correlationId;
  ecs['http.request.method'] = event.method;
  ecs['url.path'] = event.path;
  ecs['url.original'] = event.url;
  ecs['client.ip'] = event.clientIp;
  if (event.userAgent) ecs['user_agent.original'] = event.userAgent;
  if (event.statusCode !== undefined) ecs['http.response.status_code'] = event.statusCode;
  if (event.durationMs !== undefined) ecs['event.duration'] = Math.round(event.durationMs * 1_000_000);
  ecs['service.name'] = event.service.serviceName;
  ecs['service.version'] = event.service.serviceVersion;
  ecs['service.environment'] = event.service.environment;
  ecs['host.hostname'] = event.service.hostname;

  if (event.error) {
    ecs['error.type'] = event.error.name;
    ecs['error.message'] = event.error.message;
    ecs['error.stack_trace'] = event.error.stack;
  }

  const mappedKeys = new Set([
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
    'serviceName',
    'serviceVersion',
    'environment',
    'hostname',
    'error',
  ]);

  for (const [key, value] of Object.entries(flat)) {
    if (!mappedKeys.has(key) && value !== undefined) {
      ecs[key] = value;
    }
  }

  return ecs;
}

function toOtelFlatSchema(event: CanonicalLogEvent): LogEvent {
  const flat = toPlugcoreSchema(event);
  const otel: LogEvent = {
    timestamp: event.timestamp,
    body: event.message,
    severity_text: event.level,
    'attributes.event.type': event.eventType,
    'attributes.channel': event.channel,
    'attributes.outcome': event.outcome,
    'attributes.request.id': event.requestId,
    'attributes.correlation.id': event.correlationId,
    'attributes.http.request.method': event.method,
    'attributes.url.path': event.path,
    'attributes.url.full': event.url,
    'attributes.client.address': event.clientIp,
    'resource.service.name': event.service.serviceName,
    'resource.service.version': event.service.serviceVersion,
    'resource.deployment.environment': event.service.environment,
    'resource.host.name': event.service.hostname,
  };

  if (event.userAgent) otel['attributes.user_agent.original'] = event.userAgent;
  if (event.traceId) otel.trace_id = event.traceId;
  if (event.spanId) otel.span_id = event.spanId;
  if (event.statusCode !== undefined) otel['attributes.http.response.status_code'] = event.statusCode;
  if (event.durationMs !== undefined) otel['attributes.http.request.duration_ms'] = event.durationMs;

  if (event.error) {
    otel['attributes.exception.type'] = event.error.name;
    otel['attributes.exception.message'] = event.error.message;
    otel['attributes.exception.stacktrace'] = event.error.stack;
  }

  const mappedKeys = new Set([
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
    'serviceName',
    'serviceVersion',
    'environment',
    'hostname',
    'error',
  ]);

  for (const [key, value] of Object.entries(flat)) {
    if (!mappedKeys.has(key) && value !== undefined) {
      otel[`attributes.${key}`] = value;
    }
  }

  return otel;
}

function applySchemaProfile(profile: SchemaProfile, event: CanonicalLogEvent): LogEvent {
  switch (profile) {
    case 'ecs':
      return toEcsSchema(event);
    case 'otel-flat':
      return toOtelFlatSchema(event);
    case 'plugcore':
    default:
      return toPlugcoreSchema(event);
  }
}

function buildBaseEvent(
  ctx: PlugContext,
  policy: RuntimeChannelPolicy,
  channel: CanonicalLogEvent['channel'],
  eventType: EventType,
  message: string,
  outcome: EventOutcome,
  level: LogLevel,
): CanonicalLogEvent {
  return {
    eventType,
    channel,
    outcome,
    message,
    level,
    timestamp: new Date().toISOString(),
    requestId: ctx.request.id,
    correlationId: ctx.request.correlationId,
    traceId: ctx.request.traceId,
    spanId: ctx.request.spanId,
    method: ctx.request.method,
    path: ctx.request.path,
    url: ctx.request.url,
    clientIp: ctx.request.clientIp,
    userAgent: ctx.request.headers['user-agent'] as string | undefined,
    service: resolveServiceMetadata(policy.service),
    staticFields: policy.staticFields,
  };
}

async function emitEvent(
  runtime: ChannelRuntime,
  policy: RuntimeChannelPolicy,
  processors: CompiledLoggingProcessor[],
  ctx: PlugContext,
  masker: Masker | null,
  event: CanonicalLogEvent,
): Promise<void> {
  let processedEvent: CanonicalLogEvent | null = event;
  for (const processor of processors) {
    processedEvent = await processor.process({
      event: processedEvent,
      ctx,
      channel: event.channel,
      masker,
      redactionHeaders: policy.redaction.headers,
    });

    if (!processedEvent) {
      return;
    }
  }

  if (!processedEvent) {
    return;
  }

  const shaped = applySchemaProfile(policy.schemaProfile, processedEvent);
  if (runtime.logger) {
    runtime.logger[processedEvent.level](shaped);
  }

  const deliveries: Promise<void>[] = [];
  if (runtime.httpDeliveryManager && policy.remoteHttpEnabled) {
    deliveries.push(runtime.httpDeliveryManager.enqueue(shaped));
  }
  if (runtime.otlpDeliveryManager && policy.remoteOtlpEnabled) {
    deliveries.push(runtime.otlpDeliveryManager.enqueue(processedEvent));
  }
  if (runtime.sinks.length > 0) {
    const sinkEvent: LoggingSinkEvent = {
      shaped,
      canonical: processedEvent,
    };
    deliveries.push(...runtime.sinks.map((sink) => sink.instance.enqueue(sinkEvent)));
  }
  if (deliveries.length > 0) {
    await Promise.all(deliveries);
  }
}

export function setLogFields(ctx: PlugContext, fields: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(fields)) {
    ctx.state.set(`_log.${key}`, value);
  }
}

export function setAuditFields(ctx: PlugContext, fields: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(fields)) {
    ctx.state.set(`_audit.${key}`, value);
  }
}

export function setAuditEnabled(ctx: PlugContext, enabled = true): void {
  ctx.state.set('_logging.audit.enabled', enabled);
}

export {
  listLoggingProcessorTypes,
  registerLoggingProcessor,
  unregisterLoggingProcessor,
  resetLoggingProcessorRegistry,
  listLoggingSinkTypes,
  createBufferedHttpLoggingSink,
  registerLoggingSink,
  unregisterLoggingSink,
  resetLoggingSinkRegistry,
  listLoggingVendorProfileTypes,
  registerLoggingVendorProfile,
  unregisterLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
};
export type {
  LoggingProcessorConfig,
  LoggingProcessorDefinition,
  LoggingProcessorExecutionContext,
  LoggingProcessorRuntimeState,
} from './logging/processors.js';
export type {
  LoggingSinkDefinition,
  LoggingSinkRuntimeState,
} from './logging/sinks.js';
export type { LoggingVendorProfileDefinition } from './logging/vendor-profiles.js';

function summarizeChannelProcessors(processors: CompiledLoggingProcessor[]): LoggingProcessorRuntimeState[] {
  return describeLoggingProcessors(processors);
}

function summarizeChannelSinks(sinks: CompiledLoggingSink[]): LoggingSinkRuntimeState[] {
  return describeLoggingSinks(sinks);
}

function emptyDeliveryRuntimeState() {
  return {
    supportedActions: [...SUPPORTED_DELIVERY_ACTIONS],
    destinations: [],
  };
}

function resolveDeliveryManager(
  runtime: ChannelRuntime,
  transport: LoggingRuntimeTransportName,
): HttpDeliveryManager | OtlpDeliveryManager | null {
  return transport === 'http' ? runtime.httpDeliveryManager : runtime.otlpDeliveryManager;
}

function resolveConfiguredSink(runtime: ChannelRuntime, sinkId: string): CompiledLoggingSink | null {
  return runtime.sinks.find((sink) => sink.id === sinkId) ?? null;
}

function normalizeRuntimeControlRequest(
  action: string,
  payload: Record<string, unknown> | undefined,
): {
  action: DeliveryControlAction;
  channel: LoggingRuntimeChannelName;
  transport?: LoggingRuntimeTransportName;
  sinkId?: string;
  destinationId?: string;
} {
  if (!SUPPORTED_DELIVERY_ACTIONS.includes(action as DeliveryControlAction)) {
    throw new Error(`Unsupported logging runtime action "${action}"`);
  }

  const channelValue = payload?.channel;
  const channel = channelValue === undefined ? 'default' : channelValue;
  if (channel !== 'default' && channel !== 'audit') {
    throw new Error('Logging runtime controls require channel "default" or "audit"');
  }

  const sinkIdValue = payload?.sinkId;
  const sinkId = sinkIdValue === undefined ? undefined : sinkIdValue;
  if (sinkId !== undefined && (typeof sinkId !== 'string' || sinkId.trim().length === 0)) {
    throw new Error('Logging runtime control sinkId must be a non-empty string when provided');
  }

  const transportValue = payload?.transport;
  const transport = transportValue === undefined ? undefined : transportValue;
  if (transport !== undefined && transport !== 'http' && transport !== 'otlp') {
    throw new Error('Logging runtime controls require transport "http" or "otlp" when provided');
  }

  if (!transport && !sinkId) {
    throw new Error('Logging runtime controls require either transport or sinkId');
  }

  const destinationId = payload?.destinationId;
  if (destinationId !== undefined && (typeof destinationId !== 'string' || destinationId.trim().length === 0)) {
    throw new Error('Logging runtime control destinationId must be a non-empty string when provided');
  }

  return {
    action: action as DeliveryControlAction,
    channel,
    transport,
    sinkId,
    destinationId,
  };
}

function createDedicatedLogger(outputs: OutputConfig, channelLabel: string): Logger | null {
  const transportConfig = buildTransportConfig(outputs);
  if (!transportConfig) {
    return null;
  }

  try {
    return pino(
      {
        level: 'debug',
        base: undefined,
      },
      pino.transport({ targets: transportConfig.targets }),
    );
  } catch (error) {
    process.stderr.write(
      `[plugcore/logging] ${channelLabel} transport creation failed, falling back to request logger: ${
        error instanceof Error ? error.message : String(error)
      }\n`,
    );
    return null;
  }
}

function createChannelRuntime(policy: RuntimeChannelPolicy, channelLabel: string): ChannelRuntime {
  return {
    logger: policy.localOutputsEnabled && requiresDedicatedLogger(policy.outputs)
      ? createDedicatedLogger(policy.outputs, channelLabel)
      : null,
    httpDeliveryManager: policy.remoteHttpEnabled
      ? new HttpDeliveryManager(policy.outputs.http, policy.delivery)
      : null,
    otlpDeliveryManager: policy.remoteOtlpEnabled
      ? new OtlpDeliveryManager(policy.outputs.otlp, policy.delivery)
      : null,
    sinks: compileLoggingSinks(policy.outputs.sinks, channelLabel as LoggingRuntimeChannelName, policy.delivery),
  };
}

async function closeChannelRuntime(runtime: ChannelRuntime): Promise<void> {
  runtime.logger?.flush();
  await Promise.all([
    runtime.httpDeliveryManager?.close(),
    runtime.otlpDeliveryManager?.close(),
    ...runtime.sinks.map((sink) => sink.instance.close()),
  ]);
}

function resolveChannelMasker(
  effectivePolicy: RuntimeChannelPolicy,
  basePolicy: RuntimeChannelPolicy,
  baseMasker: Masker | null,
): Masker | null {
  if (effectivePolicy === basePolicy) {
    return baseMasker;
  }

  if (!effectivePolicy.redaction.masking?.enabled) {
    return null;
  }

  return createMasker(effectivePolicy.redaction.masking);
}

function resolveChannelLogger(
  ctx: PlugContext,
  effectivePolicy: RuntimeChannelPolicy,
  runtime: ChannelRuntime,
): Logger | null {
  if (!effectivePolicy.localOutputsEnabled) {
    return null;
  }

  return runtime.logger ?? ctx.logger.child({}, { level: effectivePolicy.level });
}

function resolveChannelMode(policy: RuntimeChannelPolicy): 'dedicated' | 'shared-request-logger' | 'disabled' {
  if (!policy.localOutputsEnabled) {
    return 'disabled';
  }

  return requiresDedicatedLogger(policy.outputs) ? 'dedicated' : 'shared-request-logger';
}

function resolveChannelProcessors(
  effectivePolicy: RuntimeChannelPolicy,
  basePolicy: RuntimeChannelPolicy,
  baseProcessors: CompiledLoggingProcessor[],
  label: string,
): CompiledLoggingProcessor[] {
  if (effectivePolicy === basePolicy) {
    return baseProcessors;
  }

  return compileLoggingProcessors(effectivePolicy.processors, label);
}

export const createLoggingPlugin = (defaultConfig?: LoggingConfig): Plugin => {
  let storedConfig: LoggingConfig = defaultConfig ? cloneValue(defaultConfig) : {};
  let policy = normalizeConfig(storedConfig);
  let defaultRuntime: ChannelRuntime = {
    logger: null,
    httpDeliveryManager: null,
    otlpDeliveryManager: null,
    sinks: [],
  };
  let auditRuntime: ChannelRuntime = {
    logger: null,
    httpDeliveryManager: null,
    otlpDeliveryManager: null,
    sinks: [],
  };
  let defaultMasker: Masker | null = null;
  let auditMasker: Masker | null = null;
  let defaultProcessors: CompiledLoggingProcessor[] = [];
  let auditProcessors: CompiledLoggingProcessor[] = [];

  function resolveEffectivePolicy(ctx: PlugContext): RuntimePolicy {
    const perRequest = ctx.state.get('_pluginConfig.logging') as LoggingConfig | undefined;
    const resolved = perRequest
      ? (() => {
        const nextConfig = mergeLoggingConfig(storedConfig, perRequest);
        validateConfig(nextConfig);
        return normalizeConfig(nextConfig);
      })()
      : policy;
    const auditEnabledOverride = ctx.state.get('_logging.audit.enabled');

    if (typeof auditEnabledOverride !== 'boolean') {
      return resolved;
    }

    return {
      ...resolved,
      audit: {
        ...resolved.audit,
        enabled: auditEnabledOverride,
      },
    };
  }

  async function resetRuntimeState(): Promise<void> {
    await Promise.all([
      closeChannelRuntime(defaultRuntime),
      closeChannelRuntime(auditRuntime),
    ]);

    defaultRuntime = {
      logger: null,
      httpDeliveryManager: null,
      otlpDeliveryManager: null,
      sinks: [],
    };
    auditRuntime = {
      logger: null,
      httpDeliveryManager: null,
      otlpDeliveryManager: null,
      sinks: [],
    };
    defaultMasker = null;
    auditMasker = null;
    defaultProcessors = [];
    auditProcessors = [];
  }

  function buildRuntimeState() {
    return {
      processorRegistry: listLoggingProcessorTypes(),
      sinkRegistry: listLoggingSinkTypes(),
      vendorProfileRegistry: listLoggingVendorProfileTypes(),
      channels: {
        default: {
          enabled: true,
          processors: summarizeChannelProcessors(defaultProcessors),
          local: {
            enabled: policy.localOutputsEnabled,
            mode: resolveChannelMode(policy),
          },
          remote: {
            http: defaultRuntime.httpDeliveryManager?.getRuntimeState() ?? emptyDeliveryRuntimeState(),
            otlp: defaultRuntime.otlpDeliveryManager?.getRuntimeState() ?? emptyDeliveryRuntimeState(),
            sinks: summarizeChannelSinks(defaultRuntime.sinks),
          },
        },
        audit: {
          enabled: policy.audit.enabled,
          include: policy.audit.include,
          processors: summarizeChannelProcessors(auditProcessors),
          local: {
            enabled: policy.audit.localOutputsEnabled,
            mode: resolveChannelMode(policy.audit),
          },
          remote: {
            http: auditRuntime.httpDeliveryManager?.getRuntimeState() ?? emptyDeliveryRuntimeState(),
            otlp: auditRuntime.otlpDeliveryManager?.getRuntimeState() ?? emptyDeliveryRuntimeState(),
            sinks: summarizeChannelSinks(auditRuntime.sinks),
          },
        },
      },
    };
  }

  async function emitRequestForChannel(
    ctx: PlugContext,
    channel: CanonicalLogEvent['channel'],
    channelPolicy: RuntimeChannelPolicy,
    runtime: ChannelRuntime,
    channelMasker: Masker | null,
    channelProcessors: CompiledLoggingProcessor[],
    enrichments: Record<string, unknown> | undefined,
  ): Promise<void> {
    if (channelPolicy.outputsMuted || !channelPolicy.capture.request.enabled) {
      return;
    }

    const event = buildBaseEvent(ctx, channelPolicy, channel, 'http.request', 'incoming request', 'received', channelPolicy.level);

    const query = redactQueryParams(ctx.request.query, channelPolicy.redaction.queryParams);
    if (query) {
      event.query = channelMasker ? channelMasker.maskObject(query) : query;
    }

    if (channelPolicy.capture.request.headers) {
      const headers = sanitizeHeaders(ctx.request.headers, channelPolicy.redaction.headers);
      event.requestHeaders = channelMasker ? channelMasker.maskObject(headers) : headers;
    }

    if (channelPolicy.capture.request.body) {
      const contentType = ctx.request.headers['content-type'] as string | undefined;
      const result = processBody(
        ctx.request.body,
        contentType,
        channelPolicy.capture.body,
        channelMasker,
        channelPolicy.redaction.bodyFields,
      );
      if (result.value !== undefined) {
        event.requestBody = result.value;
      }
    }

    if (enrichments) {
      event.enrichments = enrichments;
    }

    await emitEvent(
      {
        ...runtime,
        logger: resolveChannelLogger(ctx, channelPolicy, runtime),
      },
      channelPolicy,
      channelProcessors,
      ctx,
      channelMasker,
      event,
    );
  }

  async function emitResponseForChannel(
    ctx: PlugContext,
    channel: CanonicalLogEvent['channel'],
    channelPolicy: RuntimeChannelPolicy,
    runtime: ChannelRuntime,
    channelMasker: Masker | null,
    channelProcessors: CompiledLoggingProcessor[],
    enrichments: Record<string, unknown> | undefined,
    durationMs: number,
  ): Promise<void> {
    if (channelPolicy.outputsMuted) {
      return;
    }

    const { shouldLog, level, slow } = shouldLogResponse(
      channelPolicy,
      ctx.response.statusCode,
      durationMs,
      ctx.request.id,
    );
    if (!shouldLog) {
      return;
    }

    const outcome: EventOutcome = ctx.response.statusCode >= 400 ? 'failure' : 'success';
    const event = buildBaseEvent(ctx, channelPolicy, channel, 'http.response', 'response sent', outcome, level);
    event.statusCode = ctx.response.statusCode;
    event.durationMs = Number(durationMs.toFixed(2));
    event.slow = slow || undefined;

    const query = redactQueryParams(ctx.request.query, channelPolicy.redaction.queryParams);
    if (query) {
      event.query = channelMasker ? channelMasker.maskObject(query) : query;
    }

    if (channelPolicy.capture.response.headers) {
      const headers = sanitizeHeaders(ctx.response.headers, channelPolicy.redaction.headers);
      event.responseHeaders = channelMasker ? channelMasker.maskObject(headers) : headers;
    }

    if (channelPolicy.capture.response.body) {
      const contentType = ctx.response.headers['content-type'] as string | undefined;
      const result = processBody(
        ctx.response.body,
        contentType,
        channelPolicy.capture.body,
        channelMasker,
        channelPolicy.redaction.bodyFields,
      );
      if (result.value !== undefined) {
        event.responseBody = result.value;
      }
    }

    if (enrichments) {
      event.enrichments = enrichments;
    }

    await emitEvent(
      {
        ...runtime,
        logger: resolveChannelLogger(ctx, channelPolicy, runtime),
      },
      channelPolicy,
      channelProcessors,
      ctx,
      channelMasker,
      event,
    );
  }

  async function emitErrorForChannel(
    ctx: PlugContext,
    channel: CanonicalLogEvent['channel'],
    channelPolicy: RuntimeChannelPolicy,
    runtime: ChannelRuntime,
    channelMasker: Masker | null,
    channelProcessors: CompiledLoggingProcessor[],
    enrichments: Record<string, unknown> | undefined,
    error: Error,
    durationMs: number,
  ): Promise<void> {
    if (channelPolicy.outputsMuted || !channelPolicy.capture.error.enabled) {
      return;
    }

    const event = buildBaseEvent(ctx, channelPolicy, channel, 'http.error', 'request error', 'failure', 'error');
    event.durationMs = Number(durationMs.toFixed(2));
    if (ctx.response.statusCode) {
      event.statusCode = ctx.response.statusCode;
    }

    event.error = {
      name: error.name,
      message: error.message,
    };
    if (channelPolicy.capture.error.includeStack) {
      event.error.stack = error.stack;
    }

    event.timing = {
      proxyDurationMs: ctx.timing.proxyDuration,
      totalDurationMs: ctx.timing.totalDuration,
      pluginDurations: Object.fromEntries(ctx.timing.pluginDurations),
    };

    if (enrichments) {
      event.enrichments = enrichments;
    }

    await emitEvent(
      {
        ...runtime,
        logger: resolveChannelLogger(ctx, channelPolicy, runtime),
      },
      channelPolicy,
      channelProcessors,
      ctx,
      channelMasker,
      event,
    );
  }

  return {
    metadata: {
      name: 'logging',
      version: '4.0.0',
      description: 'Enterprise-grade HTTP logging with presets, canonical events, local and remote outputs, OTLP export, audit channel separation, strong redaction, and rule-driven overrides',
      priority: 90,
    },

    onInit: async (config: PluginConfig) => {
      const nextConfig = mergeLoggingConfig(defaultConfig ?? {}, config as LoggingConfig);
      validateConfig(nextConfig);

      await resetRuntimeState();

      storedConfig = nextConfig;
      policy = normalizeConfig(storedConfig);
      defaultMasker = policy.redaction.masking?.enabled ? createMasker(policy.redaction.masking) : null;
      auditMasker = policy.audit.redaction.masking?.enabled ? createMasker(policy.audit.redaction.masking) : null;
      defaultProcessors = compileLoggingProcessors(policy.processors, 'logging.processors');
      auditProcessors = compileLoggingProcessors(policy.audit.processors, 'logging.audit.processors');
      defaultRuntime = createChannelRuntime(policy, 'default');
      auditRuntime = createChannelRuntime(policy.audit, 'audit');
    },

    onRequest: async (ctx: PlugContext) => {
      const effectivePolicy = resolveEffectivePolicy(ctx);
      const effectiveDefaultMasker = resolveChannelMasker(effectivePolicy, policy, defaultMasker);
      const effectiveDefaultProcessors = resolveChannelProcessors(
        effectivePolicy,
        policy,
        defaultProcessors,
        'logging.processors',
      );
      const defaultEnrichments = collectLogEnrichments(ctx.state, effectiveDefaultMasker);

      await emitRequestForChannel(
        ctx,
        'http',
        effectivePolicy,
        defaultRuntime,
        effectiveDefaultMasker,
        effectiveDefaultProcessors,
        defaultEnrichments,
      );

      if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.request) {
        return;
      }

      const effectiveAuditMasker = resolveChannelMasker(effectivePolicy.audit, policy.audit, auditMasker);
      const effectiveAuditProcessors = resolveChannelProcessors(
        effectivePolicy.audit,
        policy.audit,
        auditProcessors,
        'logging.audit.processors',
      );
      const auditEnrichments = collectLogEnrichments(ctx.state, effectiveAuditMasker, ['_log.', '_audit.']);
      await emitRequestForChannel(
        ctx,
        'audit',
        effectivePolicy.audit,
        auditRuntime,
        effectiveAuditMasker,
        effectiveAuditProcessors,
        auditEnrichments,
      );
    },

    onResponse: async (ctx: PlugContext) => {
      const effectivePolicy = resolveEffectivePolicy(ctx);
      const durationMs = Number(process.hrtime.bigint() - ctx.request.startTime) / 1_000_000;
      const effectiveDefaultMasker = resolveChannelMasker(effectivePolicy, policy, defaultMasker);
      const effectiveDefaultProcessors = resolveChannelProcessors(
        effectivePolicy,
        policy,
        defaultProcessors,
        'logging.processors',
      );
      const defaultEnrichments = collectLogEnrichments(ctx.state, effectiveDefaultMasker);

      await emitResponseForChannel(
        ctx,
        'http',
        effectivePolicy,
        defaultRuntime,
        effectiveDefaultMasker,
        effectiveDefaultProcessors,
        defaultEnrichments,
        durationMs,
      );

      if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.response) {
        return;
      }

      const effectiveAuditMasker = resolveChannelMasker(effectivePolicy.audit, policy.audit, auditMasker);
      const effectiveAuditProcessors = resolveChannelProcessors(
        effectivePolicy.audit,
        policy.audit,
        auditProcessors,
        'logging.audit.processors',
      );
      const auditEnrichments = collectLogEnrichments(ctx.state, effectiveAuditMasker, ['_log.', '_audit.']);
      await emitResponseForChannel(
        ctx,
        'audit',
        effectivePolicy.audit,
        auditRuntime,
        effectiveAuditMasker,
        effectiveAuditProcessors,
        auditEnrichments,
        durationMs,
      );
    },

    onError: async (ctx: PlugContext, error: Error) => {
      const effectivePolicy = resolveEffectivePolicy(ctx);
      const durationMs = ctx.timing.totalDuration > 0
        ? ctx.timing.totalDuration
        : Number(process.hrtime.bigint() - ctx.request.startTime) / 1_000_000;
      const effectiveDefaultMasker = resolveChannelMasker(effectivePolicy, policy, defaultMasker);
      const effectiveDefaultProcessors = resolveChannelProcessors(
        effectivePolicy,
        policy,
        defaultProcessors,
        'logging.processors',
      );
      const defaultEnrichments = collectLogEnrichments(ctx.state, effectiveDefaultMasker);

      await emitErrorForChannel(
        ctx,
        'http',
        effectivePolicy,
        defaultRuntime,
        effectiveDefaultMasker,
        effectiveDefaultProcessors,
        defaultEnrichments,
        error,
        durationMs,
      );

      if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.error) {
        return;
      }

      const effectiveAuditMasker = resolveChannelMasker(effectivePolicy.audit, policy.audit, auditMasker);
      const effectiveAuditProcessors = resolveChannelProcessors(
        effectivePolicy.audit,
        policy.audit,
        auditProcessors,
        'logging.audit.processors',
      );
      const auditEnrichments = collectLogEnrichments(ctx.state, effectiveAuditMasker, ['_log.', '_audit.']);
      await emitErrorForChannel(
        ctx,
        'audit',
        effectivePolicy.audit,
        auditRuntime,
        effectiveAuditMasker,
        effectiveAuditProcessors,
        auditEnrichments,
        error,
        durationMs,
      );
    },

    onDestroy: async () => {
      await resetRuntimeState();
    },

    controlRuntime: async (action, payload) => {
      if (payload !== undefined && (typeof payload !== 'object' || payload === null || Array.isArray(payload))) {
        throw new Error('Logging runtime control payload must be a JSON object');
      }

      const request = normalizeRuntimeControlRequest(action, payload);
      const runtime = request.channel === 'audit' ? auditRuntime : defaultRuntime;
      if (request.sinkId) {
        const sink = resolveConfiguredSink(runtime, request.sinkId);
        if (!sink) {
          throw new Error(`No configured logging sink matched "${request.sinkId}" on the ${request.channel} channel`);
        }

        const result = await sink.instance.control(request.action, {
          destinationId: request.destinationId,
        });

        return {
          ok: result.destinations.every((destination) => destination.ok),
          action: request.action,
          channel: request.channel,
          sinkId: request.sinkId,
          destinationId: request.destinationId,
          result,
          runtime: buildRuntimeState(),
        };
      }

      const manager = request.transport ? resolveDeliveryManager(runtime, request.transport) : null;
      if (!request.transport || !manager) {
        throw new Error(`No ${request.transport?.toUpperCase() ?? 'requested'} delivery manager is configured for the ${request.channel} channel`);
      }

      const result = await manager.control(request.action, {
        destinationId: request.destinationId,
      });

      return {
        ok: result.destinations.every((destination) => destination.ok),
        action: request.action,
        channel: request.channel,
        transport: request.transport,
        destinationId: request.destinationId,
        result,
        runtime: buildRuntimeState(),
      };
    },

    getRuntimeState: buildRuntimeState,
  };
};
