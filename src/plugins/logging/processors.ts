import type { PlugContext } from '../../core/context.js';
import type { Masker } from './masking.js';
import type { CanonicalLogEvent } from '../logging.plugin.js';

export type LoggingChannel = CanonicalLogEvent['channel'];
export type LoggingEventType = CanonicalLogEvent['eventType'];

export interface LoggingProcessorConfig {
  id?: string;
  enabled?: boolean;
  type: string;
  channels?: LoggingChannel[];
  events?: LoggingEventType[];
  config?: Record<string, unknown>;
}

export interface LoggingProcessorExecutionContext {
  event: CanonicalLogEvent;
  ctx: PlugContext;
  channel: LoggingChannel;
  masker: Masker | null;
  redactionHeaders: string[];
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
  process(
    execution: LoggingProcessorExecutionContext,
  ): CanonicalLogEvent | null | Promise<CanonicalLogEvent | null>;
}

export interface LoggingProcessorRuntimeState {
  id: string;
  type: string;
  channels: LoggingChannel[];
  events: LoggingEventType[];
}

interface MappingEntry {
  from: string;
  to: string;
  defaultValue?: string | number | boolean;
}

const PROCESSOR_CHANNELS: LoggingChannel[] = ['http', 'audit'];
const PROCESSOR_EVENTS: LoggingEventType[] = ['http.request', 'http.response', 'http.error'];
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

const BUILTIN_PROCESSORS = new Map<string, LoggingProcessorDefinition>([
  ['header-enricher', {
    type: 'header-enricher',
    create(config: Record<string, unknown>) {
      const mappings = parseMappings(config, 'header-enricher', 'config.mappings', 'from', 'to');
      const redactedHeaders = new Set(
        (Array.isArray(config.redactHeaders) ? config.redactHeaders : [])
          .filter((header): header is string => typeof header === 'string')
          .map((header) => header.toLowerCase()),
      );

      return {
        process: ({ event, ctx, masker, redactionHeaders }) => {
          const effectiveRedactions = new Set([
            ...redactionHeaders.map((header) => header.toLowerCase()),
            ...redactedHeaders,
          ]);

          for (const mapping of mappings) {
            const rawValue = ctx.request.headers[mapping.from.toLowerCase()];
            if (rawValue === undefined) {
              continue;
            }

            const safeValue = effectiveRedactions.has(mapping.from.toLowerCase())
              ? '[REDACTED]'
              : maskProcessorValue(rawValue, masker);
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
      const mappings = parseMappings(config, 'state-enricher', 'config.mappings', 'from', 'to');

      return {
        process: ({ event, ctx, masker }) => {
          for (const mapping of mappings) {
            const value = ctx.state.get(mapping.from);
            if (value === undefined) {
              continue;
            }

            setExtraField(event, mapping.to, maskProcessorValue(value, masker));
          }

          return event;
        },
      };
    },
  }],
  ['field-map', {
    type: 'field-map',
    create(config: Record<string, unknown>) {
      const mappings = parseMappings(config, 'field-map', 'config.mappings', 'from', 'to', true);

      return {
        process: ({ event, masker }) => {
          for (const mapping of mappings) {
            const value = getValueByPath(event, mapping.from) ?? mapping.defaultValue;
            if (value === undefined) {
              continue;
            }

            setExtraField(event, mapping.to, maskProcessorValue(value, masker));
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
  return processors.map((processor) => ({
    id: processor.id,
    type: processor.type,
    channels: [...processor.channels],
    events: [...processor.events],
  }));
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

function parseMappings(
  config: Record<string, unknown>,
  processorType: string,
  label: string,
  fromKey: 'from',
  toKey: 'to',
  allowDefault = false,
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
    };

    if (allowDefault && entry.default !== undefined) {
      const defaultValue = entry.default;
      if (!['string', 'number', 'boolean'].includes(typeof defaultValue)) {
        throw new Error(`${processorType} ${label}[${index}].default must be a string, number, or boolean`);
      }

      mapping.defaultValue = defaultValue as string | number | boolean;
    }

    return mapping;
  });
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

function toDatadogTraceId(traceId: string | undefined): string | undefined {
  if (!traceId) {
    return undefined;
  }

  const normalized = traceId.toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(normalized) && !/^[0-9a-f]{32}$/.test(normalized)) {
    return undefined;
  }

  const lower64 = normalized.length === 32 ? normalized.slice(-16) : normalized;
  return hexToUnsignedDecimal(lower64);
}

function toDatadogSpanId(spanId: string | undefined): string | undefined {
  if (!spanId) {
    return undefined;
  }

  const normalized = spanId.toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(normalized)) {
    return undefined;
  }

  return hexToUnsignedDecimal(normalized);
}

function hexToUnsignedDecimal(value: string): string {
  return BigInt(`0x${value}`).toString(10);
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
