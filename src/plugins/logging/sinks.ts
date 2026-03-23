import type { CanonicalLogEvent } from '../logging.plugin.js';
import { HttpDeliveryManager, type HttpOutputRuntimeState } from './http-delivery.js';
import {
  type DeliveryControlAction,
  type DeliveryControlOptions,
  type DeliveryManagerControlResponse,
  type DeliveryManagerRuntimeState,
} from './delivery-controls.js';
import type {
  CompressionFormat,
  DeliveryConfig,
  HttpOutputFormat,
  SinkOutputConfig,
} from './transports.js';
import { buildLoggingVendorPayload, listLoggingVendorProfileTypes } from './vendor-profiles.js';

export interface LoggingSinkEvent {
  shaped: Record<string, unknown>;
  canonical?: CanonicalLogEvent;
}

export interface LoggingSinkInstance<TRuntime = unknown> {
  enqueue(event: LoggingSinkEvent): Promise<void>;
  control(
    action: DeliveryControlAction,
    options?: DeliveryControlOptions,
  ): Promise<DeliveryManagerControlResponse<TRuntime>>;
  getRuntimeState(): DeliveryManagerRuntimeState<TRuntime>;
  close(): Promise<void>;
}

export interface ResolvedLoggingSinkConfig {
  id: string;
  enabled: boolean;
  type: string;
  profile?: string;
  config: Record<string, unknown>;
}

export interface LoggingSinkFactoryContext {
  sink: ResolvedLoggingSinkConfig;
  channel: 'default' | 'audit';
  delivery: DeliveryConfig | undefined;
}

export interface LoggingSinkDefinition<TRuntime = unknown> {
  type: string;
  validate?(sink: ResolvedLoggingSinkConfig, label: string): void;
  create(context: LoggingSinkFactoryContext): LoggingSinkInstance<TRuntime>;
}

export interface CompiledLoggingSink {
  id: string;
  type: string;
  profile?: string;
  instance: LoggingSinkInstance;
}

export interface LoggingSinkRuntimeState {
  id: string;
  type: string;
  profile?: string;
  supportedActions: string[];
  destinations: unknown[];
}

export interface BufferedHttpLoggingSinkOptions {
  id: string;
  profile?: string;
  url: string;
  format?: HttpOutputFormat;
  headers?: Record<string, string>;
  timeoutMs?: number;
  compression?: CompressionFormat;
  delivery?: DeliveryConfig;
  profileConfig?: Record<string, unknown>;
}

const BUILTIN_SINK_DEFINITIONS = new Map<string, LoggingSinkDefinition>([
  ['buffered-http', {
    type: 'buffered-http',
    validate(sink, label) {
      parseBufferedHttpSinkConfig(sink, label);
      const profile = sink.profile ?? 'generic';
      const vendorProfiles = listLoggingVendorProfileTypes();
      if (!vendorProfiles.builtIn.includes(profile) && !vendorProfiles.custom.includes(profile)) {
        throw new Error(`${label}.profile references unknown logging vendor profile "${profile}"`);
      }
    },
    create({ sink, delivery }) {
      const config = parseBufferedHttpSinkConfig(sink, `logging.outputs.sinks("${sink.id}")`);
      return createBufferedHttpLoggingSink({
        id: sink.id,
        profile: sink.profile ?? 'generic',
        url: config.url,
        format: config.format,
        headers: config.headers,
        timeoutMs: config.timeoutMs,
        compression: config.compression,
        delivery,
        profileConfig: config.profileConfig,
      });
    },
  }],
]);

const CUSTOM_SINK_DEFINITIONS = new Map<string, LoggingSinkDefinition>();

export function resolveLoggingSinkConfigs(
  configs: SinkOutputConfig[] | undefined,
  label = 'logging.outputs.sinks',
): ResolvedLoggingSinkConfig[] {
  if (!Array.isArray(configs) || configs.length === 0) {
    return [];
  }

  return configs.map((config, index) => {
    if (!config.type || config.type.trim().length === 0) {
      throw new Error(`${label}[${index}] requires "type"`);
    }

    return {
      id: config.id ?? `${config.type}-${index + 1}`,
      enabled: config.enabled !== false,
      type: config.type,
      profile: typeof config.profile === 'string' && config.profile.trim().length > 0
        ? config.profile
        : undefined,
      config: isPlainObject(config.config) ? { ...config.config } : {},
    };
  });
}

export function validateLoggingSinkConfigs(
  configs: SinkOutputConfig[] | undefined,
  label = 'logging.outputs.sinks',
): void {
  for (const [index, sink] of resolveLoggingSinkConfigs(configs, label).entries()) {
    if (!sink.enabled) {
      continue;
    }

    const definition = resolveLoggingSinkDefinition(sink.type);
    if (!definition) {
      throw new Error(`${label}[${index}] references unknown sink type "${sink.type}"`);
    }

    definition.validate?.(sink, `${label}[${index}]`);
  }
}

export function compileLoggingSinks(
  configs: SinkOutputConfig[] | undefined,
  channel: 'default' | 'audit',
  delivery: DeliveryConfig | undefined,
  label = 'logging.outputs.sinks',
): CompiledLoggingSink[] {
  const sinks = resolveLoggingSinkConfigs(configs, label);
  return sinks.flatMap((sink, index) => {
    if (!sink.enabled) {
      return [];
    }

    const definition = resolveLoggingSinkDefinition(sink.type);
    if (!definition) {
      throw new Error(`${label}[${index}] references unknown sink type "${sink.type}"`);
    }

    definition.validate?.(sink, `${label}[${index}]`);

    return [{
      id: sink.id,
      type: sink.type,
      profile: sink.profile,
      instance: definition.create({
        sink,
        channel,
        delivery,
      }),
    }];
  });
}

export function describeLoggingSinks(sinks: CompiledLoggingSink[]): LoggingSinkRuntimeState[] {
  return sinks.map((sink) => {
    const runtime = sink.instance.getRuntimeState();
    return {
      id: sink.id,
      type: sink.type,
      profile: sink.profile,
      supportedActions: [...runtime.supportedActions],
      destinations: runtime.destinations.map((destination) => cloneRuntimeValue(destination)),
    };
  });
}

export function listLoggingSinkTypes(): {
  builtIn: string[];
  custom: string[];
} {
  return {
    builtIn: [...BUILTIN_SINK_DEFINITIONS.keys()].sort(),
    custom: [...CUSTOM_SINK_DEFINITIONS.keys()].sort(),
  };
}

export function registerLoggingSink(definition: LoggingSinkDefinition): void {
  if (!definition.type || definition.type.trim().length === 0) {
    throw new Error('Logging sink definitions require a non-empty "type"');
  }

  if (BUILTIN_SINK_DEFINITIONS.has(definition.type)) {
    throw new Error(`Logging sink type "${definition.type}" is reserved by a built-in sink`);
  }

  CUSTOM_SINK_DEFINITIONS.set(definition.type, definition);
}

export function unregisterLoggingSink(type: string): void {
  CUSTOM_SINK_DEFINITIONS.delete(type);
}

export function resetLoggingSinkRegistry(): void {
  CUSTOM_SINK_DEFINITIONS.clear();
}

export function createBufferedHttpLoggingSink(
  options: BufferedHttpLoggingSinkOptions,
): LoggingSinkInstance<HttpOutputRuntimeState> {
  const profile = options.profile ?? 'generic';

  return new HttpDeliveryManager<LoggingSinkEvent>(
    [{
      id: options.id,
      enabled: true,
      profile,
      url: options.url,
      format: options.format,
      headers: options.headers,
      timeoutMs: options.timeoutMs,
      compression: options.compression,
    }],
    options.delivery,
    {
      serializeEvent: ({ output, event }) => buildLoggingVendorPayload(profile, {
        sinkId: output.id,
        event,
        config: options.profileConfig ?? {},
      }),
      createDiagnosticEvent: (output) => ({
        shaped: createBufferedHttpDiagnosticEvent(output.id, profile),
      }),
    },
  );
}

function resolveLoggingSinkDefinition(type: string): LoggingSinkDefinition | undefined {
  return CUSTOM_SINK_DEFINITIONS.get(type) ?? BUILTIN_SINK_DEFINITIONS.get(type);
}

interface ParsedBufferedHttpSinkConfig {
  url: string;
  format?: HttpOutputFormat;
  headers?: Record<string, string>;
  timeoutMs?: number;
  compression?: CompressionFormat;
  profileConfig?: Record<string, unknown>;
}

function parseBufferedHttpSinkConfig(
  sink: ResolvedLoggingSinkConfig,
  label: string,
): ParsedBufferedHttpSinkConfig {
  const config = sink.config;
  const url = typeof config.url === 'string' && config.url.trim().length > 0 ? config.url : undefined;
  if (!url) {
    throw new Error(`${label}.config.url must be a non-empty string`);
  }

  const format = config.format;
  if (format !== undefined && format !== 'json-array' && format !== 'ndjson') {
    throw new Error(`${label}.config.format must be "json-array" or "ndjson"`);
  }

  const timeoutMs = config.timeoutMs;
  if (timeoutMs !== undefined && (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs < 0)) {
    throw new Error(`${label}.config.timeoutMs must be >= 0`);
  }

  const compression = config.compression;
  if (compression !== undefined && compression !== 'none' && compression !== 'gzip') {
    throw new Error(`${label}.config.compression must be "none" or "gzip"`);
  }

  if (config.headers !== undefined && !isStringRecord(config.headers)) {
    throw new Error(`${label}.config.headers must be an object of string headers`);
  }

  if (config.profileConfig !== undefined && !isPlainObject(config.profileConfig)) {
    throw new Error(`${label}.config.profileConfig must be an object when provided`);
  }

  return {
    url,
    format: format as HttpOutputFormat | undefined,
    headers: isStringRecord(config.headers) ? { ...config.headers } : undefined,
    timeoutMs: timeoutMs as number | undefined,
    compression: compression as CompressionFormat | undefined,
    profileConfig: isPlainObject(config.profileConfig) ? { ...config.profileConfig } : undefined,
  };
}

function createBufferedHttpDiagnosticEvent(id: string, profile: string): Record<string, unknown> {
  return {
    msg: 'PlugCore sink diagnostic',
    eventType: 'plugcore.delivery.test',
    outcome: 'success',
    timestamp: new Date().toISOString(),
    requestId: `sink-test-${id}`,
    correlationId: `sink-test-${id}`,
    serviceName: 'plugcore',
    serviceVersion: '4.0.0',
    environment: process.env.NODE_ENV ?? 'development',
    hostname: 'plugcore',
    diagnostic: {
      sinkId: id,
      profile,
      kind: 'buffered-http-sink',
    },
  };
}

function cloneRuntimeValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneRuntimeValue(entry)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = cloneRuntimeValue(entry);
    }
    return result as T;
  }

  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isPlainObject(value) && Object.values(value).every((entry) => typeof entry === 'string');
}
