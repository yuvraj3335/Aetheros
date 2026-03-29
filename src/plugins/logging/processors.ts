import type { PlugContext } from '../../core/context.js';
import type { Masker } from './masking.js';
import { toDatadogSpanId, toDatadogTraceId } from './datadog-ids.js';
import type { CanonicalLogEvent } from '../logging.plugin.js';

export type LoggingChannel = CanonicalLogEvent['channel'];
export type LoggingEventType = CanonicalLogEvent['eventType'];

export interface LoggingProcessorResolutionSource {
  enrichmentProfile?: string;
  templateChain?: string[];
}

export interface LoggingProcessorConfig {
  id?: string;
  enabled?: boolean;
  type: string;
  channels?: LoggingChannel[];
  events?: LoggingEventType[];
  config?: Record<string, unknown>;
  __resolvedFrom?: LoggingProcessorResolutionSource;
}

export interface LoggingProcessorTemplateReferenceConfig {
  enabled?: boolean;
  template: string;
}

export type LoggingProcessorEntryConfig = LoggingProcessorConfig | LoggingProcessorTemplateReferenceConfig;

export interface LoggingProcessorExecutionContext {
  event: CanonicalLogEvent;
  ctx: PlugContext;
  channel: LoggingChannel;
  masker: Masker | null;
  redactionHeaders: string[];
  redactionQueryParams: string[];
}

export interface LoggingProcessorHandler {
  process(
    execution: LoggingProcessorExecutionContext,
  ): CanonicalLogEvent | null | Promise<CanonicalLogEvent | null>;
}

export interface LoggingProcessorDefinition {
  type: string;
  create(config: Record<string, unknown>): LoggingProcessorHandler;
}

export interface CompiledLoggingProcessor {
  id: string;
  type: string;
  channels: LoggingChannel[];
  events: LoggingEventType[];
  resolvedFrom?: LoggingProcessorResolutionSource;
  process(
    execution: LoggingProcessorExecutionContext,
  ): CanonicalLogEvent | null | Promise<CanonicalLogEvent | null>;
}

export interface LoggingProcessorRuntimeState {
  id: string;
  type: string;
  channels: LoggingChannel[];
  events: LoggingEventType[];
  resolvedFrom?: LoggingProcessorResolutionSource;
}

interface MappingTransformConfig {
  type: 'trim' | 'lowercase' | 'uppercase' | 'first' | 'join' | 'number' | 'boolean';
  separator?: string;
  trueValues?: string[];
  falseValues?: string[];
}

interface MappingEntry {
  from: string;
  to: string;
  defaultValue?: string | number | boolean;
  transforms: MappingTransformConfig[];
}

const PROCESSOR_CHANNELS: LoggingChannel[] = ['http', 'audit'];
const PROCESSOR_EVENTS: LoggingEventType[] = ['http.request', 'http.response', 'http.error'];
const REQUEST_ENRICHER_FIELDS = new Set([
  'requestId',
  'correlationId',
  'traceId',
  'spanId',
  'method',
  'path',
  'url',
  'clientIp',
  'userAgent',
]);
const RESERVED_EXTRA_FIELDS = new Set([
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
const DEFAULT_BOOLEAN_TRUE_VALUES = ['1', 'true', 'yes', 'y', 'on'];
const DEFAULT_BOOLEAN_FALSE_VALUES = ['0', 'false', 'no', 'n', 'off'];

const BUILTIN_PROCESSORS = new Map<string, LoggingProcessorDefinition>([
  ['header-enricher', {
    type: 'header-enricher',
    create(config: Record<string, unknown>) {
      const mappings = parseMappings(config, 'header-enricher', 'config.mappings');
      const redactedHeaders = new Set(
        normalizeStringArray(config.redactHeaders, 'header-enricher config.redactHeaders')
          .map((header) => header.toLowerCase()),
      );

      return {
        process: ({ event, ctx, masker, redactionHeaders }) => {
          const effectiveRedactions = new Set([
            ...redactionHeaders.map((header) => header.toLowerCase()),
            ...redactedHeaders,
          ]);

          for (const mapping of mappings) {
            const headerName = mapping.from.toLowerCase();
            const rawValue = ctx.request.headers[headerName];
            if (rawValue === undefined && mapping.defaultValue === undefined) {
              continue;
            }

            if (effectiveRedactions.has(headerName)) {
              setExtraField(event, mapping.to, '[REDACTED]');
              continue;
            }

            const safeValue = resolveMappingValue(rawValue, mapping, masker);
            if (safeValue === undefined) {
              continue;
            }

            setExtraField(event, mapping.to, safeValue);
          }

          return event;
        },
      };
    },
  }],
  ['query-enricher', {
    type: 'query-enricher',
    create(config: Record<string, unknown>) {
      const mappings = parseMappings(config, 'query-enricher', 'config.mappings');
      const redactedQueryParams = new Set(
        normalizeStringArray(config.redactQueryParams, 'query-enricher config.redactQueryParams')
          .map((queryParam) => queryParam.toLowerCase()),
      );

      return {
        process: ({ event, ctx, masker, redactionQueryParams }) => {
          const effectiveRedactions = new Set([
            ...redactionQueryParams.map((queryParam) => queryParam.toLowerCase()),
            ...redactedQueryParams,
          ]);
          const queryParams = Object.fromEntries(
            Object.entries(ctx.request.query).map(([key, value]) => [key.toLowerCase(), value]),
          );

          for (const mapping of mappings) {
            const queryParamName = mapping.from.toLowerCase();
            const rawValue = queryParams[queryParamName];
            if (rawValue === undefined && mapping.defaultValue === undefined) {
              continue;
            }

            if (effectiveRedactions.has(queryParamName)) {
              setExtraField(event, mapping.to, '[REDACTED]');
              continue;
            }

            const safeValue = resolveMappingValue(rawValue, mapping, masker);
            if (safeValue === undefined) {
              continue;
            }

            setExtraField(event, mapping.to, safeValue);
          }

          return event;
        },
      };
    },
  }],
  ['request-enricher', {
    type: 'request-enricher',
    create(config: Record<string, unknown>) {
      const mappings = parseMappings(config, 'request-enricher', 'config.mappings');
      for (const [index, mapping] of mappings.entries()) {
        if (!REQUEST_ENRICHER_FIELDS.has(mapping.from)) {
          throw new Error(
            `request-enricher config.mappings[${index}].from must be one of ${[...REQUEST_ENRICHER_FIELDS].join(', ')}`,
          );
        }
      }

      return {
        process: ({ event, masker }) => {
          for (const mapping of mappings) {
            const rawValue = resolveRequestField(event, mapping.from);
            if (rawValue === undefined && mapping.defaultValue === undefined) {
              continue;
            }

            const safeValue = resolveMappingValue(rawValue, mapping, masker);
            if (safeValue === undefined) {
              continue;
            }

            setExtraField(event, mapping.to, safeValue);
          }

          return event;
        },
      };
    },
  }],
  ['state-enricher', {
    type: 'state-enricher',
    create(config: Record<string, unknown>) {
      const mappings = parseMappings(config, 'state-enricher', 'config.mappings');

      return {
        process: ({ event, ctx, masker }) => {
          for (const mapping of mappings) {
            const value = getValueFromState(ctx.state, mapping.from);
            if (value === undefined && mapping.defaultValue === undefined) {
              continue;
            }

            const safeValue = resolveMappingValue(value, mapping, masker);
            if (safeValue === undefined) {
              continue;
            }

            setExtraField(event, mapping.to, safeValue);
          }

          return event;
        },
      };
    },
  }],
  ['field-map', {
    type: 'field-map',
    create(config: Record<string, unknown>) {
      const mappings = parseMappings(config, 'field-map', 'config.mappings');

      return {
        process: ({ event, masker }) => {
          for (const mapping of mappings) {
            const value = getValueByPath(event, mapping.from);
            if (value === undefined && mapping.defaultValue === undefined) {
              continue;
            }

            const safeValue = resolveMappingValue(value, mapping, masker);
            if (safeValue === undefined) {
              continue;
            }

            setExtraField(event, mapping.to, safeValue);
          }

          return event;
        },
      };
    },
  }],
  ['datadog-log-correlation', {
    type: 'datadog-log-correlation',
    create(config: Record<string, unknown>) {
      const includeOtelIds = config.includeOtelIds !== false;
      const includeDatadogIds = config.includeDatadogIds !== false;
      const includeUnifiedServiceTags = config.includeUnifiedServiceTags !== false;
      const traceField = typeof config.traceField === 'string' ? config.traceField : 'trace_id';
      const spanField = typeof config.spanField === 'string' ? config.spanField : 'span_id';
      const ddTraceField = typeof config.ddTraceField === 'string' ? config.ddTraceField : 'dd.trace_id';
      const ddSpanField = typeof config.ddSpanField === 'string' ? config.ddSpanField : 'dd.span_id';
      const serviceField = typeof config.serviceField === 'string' ? config.serviceField : 'service';
      const envField = typeof config.envField === 'string' ? config.envField : 'env';
      const versionField = typeof config.versionField === 'string' ? config.versionField : 'version';

      return {
        process: ({ event }) => {
          if (includeOtelIds) {
            if (event.traceId) {
              setExtraField(event, traceField, event.traceId.toLowerCase());
            }

            if (event.spanId) {
              setExtraField(event, spanField, event.spanId.toLowerCase());
            }
          }

          if (includeDatadogIds) {
            const traceId = toDatadogTraceId(event.traceId);
            const spanId = toDatadogSpanId(event.spanId);
            if (traceId) {
              setExtraField(event, ddTraceField, traceId);
            }
            if (spanId) {
              setExtraField(event, ddSpanField, spanId);
            }
          }

          if (includeUnifiedServiceTags) {
            setExtraField(event, serviceField, event.service.serviceName);
            setExtraField(event, envField, event.service.environment);
            setExtraField(event, versionField, event.service.serviceVersion);
          }

          return event;
        },
      };
    },
  }],
]);

const CUSTOM_PROCESSORS = new Map<string, LoggingProcessorDefinition>();

export function compileLoggingProcessors(
  configs: LoggingProcessorConfig[] | undefined,
  label = 'logging.processors',
): CompiledLoggingProcessor[] {
  if (!Array.isArray(configs) || configs.length === 0) {
    return [];
  }

  return configs.flatMap((config, index) => {
    if (config.enabled === false) {
      return [];
    }

    if (!config.type) {
      throw new Error(`${label}[${index}] requires "type"`);
    }

    const definition = CUSTOM_PROCESSORS.get(config.type) ?? BUILTIN_PROCESSORS.get(config.type);
    if (!definition) {
      throw new Error(`${label}[${index}] references unknown processor type "${config.type}"`);
    }

    const channels = normalizeEnumArray(
      config.channels,
      PROCESSOR_CHANNELS,
      `${label}[${index}].channels`,
    );
    const events = normalizeEnumArray(
      config.events,
      PROCESSOR_EVENTS,
      `${label}[${index}].events`,
    );

    const handler = definition.create(
      isPlainObject(config.config) ? { ...config.config } : {},
    );

    return [{
      id: config.id ?? `${config.type}-${index + 1}`,
      type: config.type,
      channels,
      events,
      resolvedFrom: cloneResolutionSource(config.__resolvedFrom),
      process: (execution: LoggingProcessorExecutionContext) => {
        if (!channels.includes(execution.channel) || !events.includes(execution.event.eventType)) {
          return execution.event;
        }

        return handler.process(execution);
      },
    }];
  });
}

export function describeLoggingProcessors(
  processors: CompiledLoggingProcessor[],
): LoggingProcessorRuntimeState[] {
  return processors.map((processor) => {
    const resolvedFrom = cloneResolutionSource(processor.resolvedFrom);
    return {
      id: processor.id,
      type: processor.type,
      channels: [...processor.channels],
      events: [...processor.events],
      ...(resolvedFrom ? { resolvedFrom } : {}),
    };
  });
}

export function listLoggingProcessorTypes(): {
  builtIn: string[];
  custom: string[];
} {
  return {
    builtIn: [...BUILTIN_PROCESSORS.keys()].sort(),
    custom: [...CUSTOM_PROCESSORS.keys()].sort(),
  };
}

export function registerLoggingProcessor(definition: LoggingProcessorDefinition): void {
  if (!definition.type || definition.type.trim().length === 0) {
    throw new Error('Logging processor definitions require a non-empty "type"');
  }

  if (BUILTIN_PROCESSORS.has(definition.type)) {
    throw new Error(`Logging processor type "${definition.type}" is reserved by a built-in processor`);
  }

  CUSTOM_PROCESSORS.set(definition.type, definition);
}

export function unregisterLoggingProcessor(type: string): void {
  CUSTOM_PROCESSORS.delete(type);
}

export function resetLoggingProcessorRegistry(): void {
  CUSTOM_PROCESSORS.clear();
}

export function isLoggingProcessorTemplateReference(
  config: LoggingProcessorEntryConfig,
): config is LoggingProcessorTemplateReferenceConfig {
  return typeof (config as LoggingProcessorTemplateReferenceConfig).template === 'string'
    && !('type' in config);
}

function parseMappings(
  config: Record<string, unknown>,
  processorType: string,
  label: string,
  fromKey: 'from' = 'from',
  toKey: 'to' = 'to',
): MappingEntry[] {
  const mappings = config.mappings;
  if (!Array.isArray(mappings) || mappings.length === 0) {
    throw new Error(`${processorType} requires a non-empty ${label} array`);
  }

  return mappings.map((entry, index) => {
    if (!isPlainObject(entry)) {
      throw new Error(`${processorType} ${label}[${index}] must be an object`);
    }

    const from = entry[fromKey];
    const to = entry[toKey];
    if (typeof from !== 'string' || from.trim().length === 0) {
      throw new Error(`${processorType} ${label}[${index}].${fromKey} must be a non-empty string`);
    }

    if (typeof to !== 'string' || to.trim().length === 0) {
      throw new Error(`${processorType} ${label}[${index}].${toKey} must be a non-empty string`);
    }

    assertSafeExtraField(to, `${processorType} ${label}[${index}].${toKey}`);

    const mapping: MappingEntry = {
      from,
      to,
      transforms: parseTransforms(entry.transforms, `${processorType} ${label}[${index}].transforms`),
    };

    if (entry.default !== undefined) {
      const defaultValue = entry.default;
      if (!['string', 'number', 'boolean'].includes(typeof defaultValue)) {
        throw new Error(`${processorType} ${label}[${index}].default must be a string, number, or boolean`);
      }

      mapping.defaultValue = defaultValue as string | number | boolean;
    }

    return mapping;
  });
}

function parseTransforms(value: unknown, label: string): MappingTransformConfig[] {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array when provided`);
  }

  return value.map((entry, index) => {
    if (typeof entry === 'string') {
      return parseTransformDefinition({ type: entry }, `${label}[${index}]`);
    }

    if (!isPlainObject(entry)) {
      throw new Error(`${label}[${index}] must be a string or object`);
    }

    return parseTransformDefinition(entry, `${label}[${index}]`);
  });
}

function parseTransformDefinition(
  entry: Record<string, unknown>,
  label: string,
): MappingTransformConfig {
  const type = entry.type;
  if (typeof type !== 'string' || type.trim().length === 0) {
    throw new Error(`${label}.type must be a non-empty string`);
  }

  switch (type) {
    case 'trim':
    case 'lowercase':
    case 'uppercase':
    case 'first':
    case 'number':
      return { type };
    case 'join': {
      const separator = entry.separator;
      if (separator !== undefined && typeof separator !== 'string') {
        throw new Error(`${label}.separator must be a string when provided`);
      }

      return {
        type,
        separator: separator as string | undefined,
      };
    }
    case 'boolean': {
      const trueValues = normalizeOptionalStringArray(entry.trueValues, `${label}.trueValues`);
      const falseValues = normalizeOptionalStringArray(entry.falseValues, `${label}.falseValues`);
      return {
        type,
        trueValues,
        falseValues,
      };
    }
    default:
      throw new Error(`${label}.type references unsupported transform "${type}"`);
  }
}

function normalizeEnumArray<T extends string>(
  values: unknown,
  allowed: readonly T[],
  label: string,
): T[] {
  if (values === undefined) {
    return [...allowed];
  }

  if (!Array.isArray(values) || values.length === 0) {
    throw new Error(`${label} must be a non-empty array when provided`);
  }

  const invalid = values.find((value) => typeof value !== 'string' || !allowed.includes(value as T));
  if (invalid !== undefined) {
    throw new Error(`${label} contains invalid value "${String(invalid)}"`);
  }

  return [...new Set(values as T[])];
}

function resolveMappingValue(
  value: unknown,
  mapping: MappingEntry,
  masker: Masker | null,
): unknown {
  const resolvedValue = value === undefined ? mapping.defaultValue : value;
  if (resolvedValue === undefined) {
    return undefined;
  }

  const transformedValue = applyTransforms(resolvedValue, mapping.transforms);
  if (transformedValue === undefined) {
    return undefined;
  }

  return maskProcessorValue(transformedValue, masker);
}

function applyTransforms(
  value: unknown,
  transforms: MappingTransformConfig[],
): unknown {
  let transformedValue = cloneUnknown(value);

  for (const transform of transforms) {
    switch (transform.type) {
      case 'trim':
        transformedValue = transformStringValues(transformedValue, (entry) => entry.trim());
        break;
      case 'lowercase':
        transformedValue = transformStringValues(transformedValue, (entry) => entry.toLowerCase());
        break;
      case 'uppercase':
        transformedValue = transformStringValues(transformedValue, (entry) => entry.toUpperCase());
        break;
      case 'first':
        transformedValue = Array.isArray(transformedValue) ? transformedValue[0] : transformedValue;
        break;
      case 'join':
        transformedValue = Array.isArray(transformedValue)
          ? transformedValue.map((entry) => stringifyTransformValue(entry)).join(transform.separator ?? ',')
          : transformedValue;
        break;
      case 'number':
        transformedValue = coerceNumber(transformedValue);
        break;
      case 'boolean':
        transformedValue = coerceBoolean(
          transformedValue,
          transform.trueValues ?? DEFAULT_BOOLEAN_TRUE_VALUES,
          transform.falseValues ?? DEFAULT_BOOLEAN_FALSE_VALUES,
        );
        break;
    }

    if (transformedValue === undefined) {
      return undefined;
    }
  }

  return transformedValue;
}

function transformStringValues(
  value: unknown,
  transform: (entry: string) => string,
): unknown {
  if (typeof value === 'string') {
    return transform(value);
  }

  if (Array.isArray(value)) {
    return value.map((entry) => (typeof entry === 'string' ? transform(entry) : entry));
  }

  return value;
}

function stringifyTransformValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  if (isPlainObject(value) || Array.isArray(value)) {
    return JSON.stringify(value);
  }

  return String(value);
}

function coerceNumber(value: unknown): number | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate === 'number') {
    return Number.isFinite(candidate) ? candidate : undefined;
  }

  if (typeof candidate === 'string') {
    const normalized = candidate.trim();
    if (normalized.length === 0) {
      return undefined;
    }

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function coerceBoolean(
  value: unknown,
  trueValues: string[],
  falseValues: string[],
): boolean | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate === 'boolean') {
    return candidate;
  }

  if (typeof candidate === 'number') {
    if (candidate === 1) {
      return true;
    }
    if (candidate === 0) {
      return false;
    }
    return undefined;
  }

  if (typeof candidate === 'string') {
    const normalized = candidate.trim().toLowerCase();
    if (trueValues.map((entry) => entry.toLowerCase()).includes(normalized)) {
      return true;
    }
    if (falseValues.map((entry) => entry.toLowerCase()).includes(normalized)) {
      return false;
    }
  }

  return undefined;
}

function setExtraField(event: CanonicalLogEvent, field: string, value: unknown): void {
  assertSafeExtraField(field, 'processor target');

  event.enrichments ??= {};
  event.enrichments[field] = cloneUnknown(value);
}

function assertSafeExtraField(field: string, label: string): void {
  if (RESERVED_EXTRA_FIELDS.has(field)) {
    throw new Error(`${label} "${field}" conflicts with a reserved canonical field`);
  }
}

function getValueByPath(value: unknown, path: string): unknown {
  if (!path.includes('.')) {
    return isPlainObject(value) ? value[path] : undefined;
  }

  let current: unknown = value;
  for (const part of path.split('.')) {
    if (!isPlainObject(current)) {
      return undefined;
    }

    current = current[part];
  }

  return current;
}

function getValueFromState(state: PlugContext['state'], path: string): unknown {
  const direct = state.get(path);
  if (direct !== undefined || !path.includes('.')) {
    return direct;
  }

  const [root, ...rest] = path.split('.');
  const rootValue = state.get(root);
  if (rootValue === undefined) {
    return undefined;
  }

  return rest.length === 0 ? rootValue : getValueByPath(rootValue, rest.join('.'));
}

function resolveRequestField(event: CanonicalLogEvent, field: string): unknown {
  switch (field) {
    case 'requestId':
      return event.requestId;
    case 'correlationId':
      return event.correlationId;
    case 'traceId':
      return event.traceId;
    case 'spanId':
      return event.spanId;
    case 'method':
      return event.method;
    case 'path':
      return event.path;
    case 'url':
      return event.url;
    case 'clientIp':
      return event.clientIp;
    case 'userAgent':
      return event.userAgent;
    default:
      return undefined;
  }
}

function maskProcessorValue(value: unknown, masker: Masker | null): unknown {
  if (!masker) {
    return cloneUnknown(value);
  }

  if (typeof value === 'string') {
    return masker.mask(value);
  }

  if (Array.isArray(value)) {
    return value.map((entry) => maskProcessorValue(entry, masker));
  }

  if (isPlainObject(value)) {
    return masker.maskObject(cloneUnknown(value)) as Record<string, unknown>;
  }

  return cloneUnknown(value);
}

function normalizeStringArray(value: unknown, label: string): string[] {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array when provided`);
  }

  return value.map((entry, index) => {
    if (typeof entry !== 'string' || entry.trim().length === 0) {
      throw new Error(`${label}[${index}] must be a non-empty string`);
    }

    return entry.trim();
  });
}

function normalizeOptionalStringArray(value: unknown, label: string): string[] | undefined {
  if (value === undefined) {
    return undefined;
  }

  return normalizeStringArray(value, label);
}

function cloneResolutionSource(
  value: LoggingProcessorResolutionSource | undefined,
): LoggingProcessorResolutionSource | undefined {
  if (!value) {
    return undefined;
  }

  return {
    enrichmentProfile: value.enrichmentProfile,
    templateChain: value.templateChain ? [...value.templateChain] : undefined,
  };
}

function cloneUnknown<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneUnknown(entry)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = cloneUnknown(entry);
    }

    return result as T;
  }

  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
