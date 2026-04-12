import type { CanonicalLogEvent } from '../logging.plugin.js';
import { isDestinationTargeted, type DeliveryEnqueueOptions } from './delivery-targeting.js';
import { HttpDeliveryManager, resolveHttpOutputs, type HttpOutputRuntimeState } from './http-delivery.js';
import {
  cloneOutputRouting,
  intersectOutputRouting,
  matchesOutputRouting,
  normalizeOutputRouting,
  type ResolvedOutputRouting,
} from './routing.js';
import {
  type DeliveryControlAction,
  type DeliveryControlOptions,
  type DeliveryManagerControlResponse,
  type DeliveryManagerRuntimeState,
} from './delivery-controls.js';
import {
  cloneValue,
  DEFAULT_AETHEROS_SERVICE_VERSION,
  isPlainObject,
} from './shared.js';
import { cloneTransportAuthConfig } from './transport-auth.js';
import { cloneTransportTlsConfig } from './transport-security.js';
import { assertValidHttpUrl } from './delivery-utils.js';
import {
  readTransportAuthConfig,
  readTransportTlsConfig,
  type CompressionFormat,
  type DeliveryConfig,
  type HttpOutputFormat,
  type OutputRoutingConfig,
  type SinkOutputConfig,
  type TransportAuthConfig,
  type TransportTlsConfig,
} from './transports.js';
import { listLoggingVendorProfileTypes } from './vendor-profiles.js';

export interface LoggingSinkEvent {
  shaped: Record<string, unknown>;
  canonical?: CanonicalLogEvent;
}

export interface LoggingSinkInstance<TRuntime = unknown> {
  enqueue(event: LoggingSinkEvent, targeting?: DeliveryEnqueueOptions): Promise<void>;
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
  ruleOnly?: boolean;
  type: string;
  profile?: string;
  template?: string;
  defaultsApplied: boolean;
  routing: ResolvedOutputRouting;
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
  template?: string;
  defaultsApplied: boolean;
  ruleOnly?: boolean;
  routing: ResolvedOutputRouting;
  instance: LoggingSinkInstance;
}

export interface LoggingSinkRuntimeState {
  id: string;
  type: string;
  profile?: string;
  template?: string;
  defaultsApplied: boolean;
  routing: ResolvedOutputRouting;
  supportedActions: string[];
  destinations: unknown[];
}

export interface BufferedHttpLoggingSinkOptions {
  id: string;
  channel?: 'default' | 'audit';
  ruleOnly?: boolean;
  profile?: string;
  routing?: OutputRoutingConfig;
  url: string;
  allowInternalTargets?: boolean;
  format?: HttpOutputFormat;
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
  tls?: TransportTlsConfig;
  timeoutMs?: number;
  compression?: CompressionFormat;
  delivery?: DeliveryConfig;
  profileConfig?: Record<string, unknown>;
}

const BUILTIN_SINK_DEFINITIONS = new Map<string, LoggingSinkDefinition>([
  ['buffered-http', {
    type: 'buffered-http',
    validate(sink, label) {
      const config = parseBufferedHttpSinkConfig(sink, label);
      const profile = sink.profile ?? 'generic';
      const vendorProfiles = listLoggingVendorProfileTypes();
      if (!vendorProfiles.builtIn.includes(profile) && !vendorProfiles.custom.includes(profile)) {
        throw new Error(`${label}.profile references unknown logging vendor profile "${profile}"`);
      }

      resolveHttpOutputs([{
        id: sink.id,
        enabled: sink.enabled,
        profile,
        routing: cloneOutputRouting(sink.routing),
        url: config.url,
        allowInternalTargets: config.allowInternalTargets,
        format: config.format,
        headers: config.headers,
        auth: config.auth,
        tls: config.tls,
        timeoutMs: config.timeoutMs,
        compression: config.compression,
        profileConfig: config.profileConfig,
      }]);
    },
    create({ sink, delivery, channel }) {
      const config = parseBufferedHttpSinkConfig(sink, `logging.outputs.sinks("${sink.id}")`);
      return createBufferedHttpLoggingSink({
        id: sink.id,
        channel,
        ruleOnly: sink.ruleOnly,
        profile: sink.profile ?? 'generic',
        routing: sink.routing,
        url: config.url,
        allowInternalTargets: config.allowInternalTargets,
        format: config.format,
        headers: config.headers,
        auth: config.auth,
        tls: config.tls,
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
      ruleOnly: config.__ruleOnly === true,
      type: config.type,
      profile: typeof config.profile === 'string' && config.profile.trim().length > 0
        ? config.profile
        : undefined,
      template: config.__resolvedFrom?.template ?? config.template,
      defaultsApplied: config.__resolvedFrom?.defaultsApplied === true,
      routing: normalizeOutputRouting(config.routing),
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

    const instance = definition.create({
      sink,
      channel,
      delivery,
    });

    return [{
      id: sink.id,
      type: sink.type,
      profile: sink.profile,
      template: sink.template,
      defaultsApplied: sink.defaultsApplied,
      ruleOnly: sink.ruleOnly,
      routing: cloneOutputRouting(sink.routing),
      instance: sink.type === 'buffered-http'
        ? instance
        : createRoutedSinkInstance(instance, sink.id, sink.routing, sink.ruleOnly === true),
    }];
  });
}

export function describeLoggingSinks(sinks: CompiledLoggingSink[]): LoggingSinkRuntimeState[] {
  return sinks
    .filter((sink) => sink.ruleOnly !== true)
    .map((sink) => {
    const runtime = sink.instance.getRuntimeState();
    return {
      id: sink.id,
      type: sink.type,
      profile: sink.profile,
      template: sink.template,
      defaultsApplied: sink.defaultsApplied,
      routing: cloneOutputRouting(sink.routing),
      supportedActions: [...runtime.supportedActions],
      destinations: runtime.destinations.map((destination) => cloneValue(destination)),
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
  const routing = normalizeOutputRouting(options.routing);

  return new HttpDeliveryManager<LoggingSinkEvent>(
    [{
      id: options.id,
      enabled: true,
      __ruleOnly: options.ruleOnly === true,
      profile,
      routing,
      url: options.url,
      allowInternalTargets: options.allowInternalTargets,
      format: options.format,
      headers: options.headers,
      auth: options.auth,
      tls: options.tls,
      timeoutMs: options.timeoutMs,
      compression: options.compression,
      profileConfig: options.profileConfig,
    }],
    options.delivery,
    {
      shouldEnqueue: ({ event, routing }) => !event.canonical || matchesOutputRouting(routing, event.canonical),
      createDiagnosticEvent: (output) => ({
        shaped: createBufferedHttpDiagnosticEvent(output.id, profile),
      }),
      scope: {
        channel: options.channel ?? 'default',
        transport: 'sinks',
        sinkId: options.id,
      },
    },
  );
}

function resolveLoggingSinkDefinition(type: string): LoggingSinkDefinition | undefined {
  return CUSTOM_SINK_DEFINITIONS.get(type) ?? BUILTIN_SINK_DEFINITIONS.get(type);
}

function createRoutedSinkInstance(
  instance: LoggingSinkInstance,
  sinkId: string,
  routing: ResolvedOutputRouting,
  ruleOnly = false,
): LoggingSinkInstance {
  return {
    async enqueue(event, targeting) {
      if (!isDestinationTargeted(targeting, sinkId, ruleOnly)) {
        return;
      }

      const effectiveRouting = targeting?.routingByDestinationId?.[sinkId]
        ? intersectOutputRouting(routing, targeting.routingByDestinationId[sinkId]!)
        : routing;

      if (event.canonical && !matchesOutputRouting(effectiveRouting, event.canonical)) {
        return;
      }

      await instance.enqueue(event, targeting);
    },
    control(action, options) {
      return instance.control(action, options);
    },
    getRuntimeState() {
      return instance.getRuntimeState();
    },
    close() {
      return instance.close();
    },
  };
}

interface ParsedBufferedHttpSinkConfig {
  url: string;
  allowInternalTargets?: boolean;
  format?: HttpOutputFormat;
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
  tls?: TransportTlsConfig;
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

  const allowInternalTargets = config.allowInternalTargets;
  if (allowInternalTargets !== undefined && typeof allowInternalTargets !== 'boolean') {
    throw new Error(`${label}.config.allowInternalTargets must be a boolean when provided`);
  }

  assertValidHttpUrl(url, `${label}.config.url`, {
    allowInternalTargets: allowInternalTargets === true,
    allowInternalTargetsLabel: `${label}.config.allowInternalTargets`,
  });

  const format = config.format;
  if (format !== undefined && format !== 'json' && format !== 'json-array' && format !== 'ndjson') {
    throw new Error(`${label}.config.format must be "json", "json-array", or "ndjson"`);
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

  if (config.auth !== undefined && !isPlainObject(config.auth)) {
    throw new Error(`${label}.config.auth must be an object when provided`);
  }

  if (config.tls !== undefined && !isPlainObject(config.tls)) {
    throw new Error(`${label}.config.tls must be an object when provided`);
  }

  if (config.profileConfig !== undefined && !isPlainObject(config.profileConfig)) {
    throw new Error(`${label}.config.profileConfig must be an object when provided`);
  }

  return {
    url,
    allowInternalTargets: allowInternalTargets === true ? true : undefined,
    format: format as HttpOutputFormat | undefined,
    headers: isStringRecord(config.headers) ? { ...config.headers } : undefined,
    auth: cloneTransportAuthConfig(readTransportAuthConfig(config.auth)),
    tls: cloneTransportTlsConfig(readTransportTlsConfig(config.tls)),
    timeoutMs: timeoutMs as number | undefined,
    compression: compression as CompressionFormat | undefined,
    profileConfig: isPlainObject(config.profileConfig) ? { ...config.profileConfig } : undefined,
  };
}

function createBufferedHttpDiagnosticEvent(id: string, profile: string): Record<string, unknown> {
  return {
    msg: 'Aetheros sink diagnostic',
    eventType: 'aetheros.delivery.test',
    outcome: 'success',
    timestamp: new Date().toISOString(),
    requestId: `sink-test-${id}`,
    correlationId: `sink-test-${id}`,
    serviceName: 'aetheros',
    serviceVersion: DEFAULT_AETHEROS_SERVICE_VERSION,
    environment: process.env.NODE_ENV ?? 'development',
    hostname: 'aetheros',
    diagnostic: {
      sinkId: id,
      profile,
      kind: 'buffered-http-sink',
    },
  };
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isPlainObject(value) && Object.values(value).every((entry) => typeof entry === 'string');
}
