import type { Agent } from 'undici';
import type { CanonicalLogEvent } from '../logging.plugin.js';
import type { DeliveryEnqueueOptions } from './delivery-targeting.js';
import type {
  DeliverySpilloverRuntimeState,
  DeliverySpilloverScope,
} from './delivery-spillover.js';
import {
  SUPPORTED_DELIVERY_ACTIONS,
  type DeliveryControlAction,
  type DeliveryControlOptions,
  type DeliveryControlResult,
  type DeliveryManagerControlResponse,
  type DeliveryManagerRuntimeState,
} from './delivery-controls.js';
import {
  assertValidCompression,
  assertValidHttpUrl,
  assertValidTimeout,
} from './delivery-utils.js';
import { normalizeDeliveryConfig } from './http-delivery.js';
import { OtlpDeliverySink } from './otlp-delivery-sink.js';
import {
  DEFAULT_OTLP_SCOPE_NAME,
  DEFAULT_OTLP_SCOPE_VERSION,
} from './otlp-serialization.js';
import {
  normalizeOutputRouting,
  type ResolvedOutputRouting,
} from './routing.js';
import {
  combineSecretComponentPostures,
  type SecretPostureRuntimeState,
} from './secret-posture.js';
import {
  prepareTransportAuthHeaders,
  type TransportAuthRuntimeState,
} from './transport-auth.js';
import {
  closeTransportDispatchers,
  prepareTransportTls,
  type TransportTlsRuntimeState,
} from './transport-security.js';
import type {
  CompressionFormat,
  DeliveryConfig,
  OtlpOutputConfig,
  OtlpProtocol,
  TelemetryValue,
} from './transports.js';
import { collectSettledErrors, normalizeError } from './shared.js';

export { buildOtlpExportRequestPreview } from './otlp-serialization.js';

export interface ResolvedOtlpOutputConfig {
  id: string;
  enabled: boolean;
  ruleOnly?: boolean;
  routing: ResolvedOutputRouting;
  template?: string;
  defaultsApplied: boolean;
  protocol: OtlpProtocol;
  url: string;
  headers: Record<string, string>;
  auth?: TransportAuthRuntimeState;
  tls?: TransportTlsRuntimeState;
  secretPosture?: SecretPostureRuntimeState;
  timeoutMs: number;
  compression: CompressionFormat;
  resourceAttributes: Record<string, TelemetryValue>;
  scopeName: string;
  scopeVersion: string;
  dispatcher?: Agent;
  sanitizeErrorMessage?: (message: string) => string;
}

export interface OtlpOutputRuntimeState {
  id: string;
  protocol: OtlpProtocol;
  url: string;
  routing: ResolvedOutputRouting;
  auth?: TransportAuthRuntimeState;
  tls?: TransportTlsRuntimeState;
  secretPosture?: SecretPostureRuntimeState;
  template?: string;
  defaultsApplied: boolean;
  resolvedConfig: {
    compression: CompressionFormat;
    timeoutMs: number;
    headers: Record<string, string>;
    resourceAttributes: Record<string, TelemetryValue>;
    scopeName: string;
    scopeVersion: string;
  };
  health: 'healthy' | 'retrying' | 'degraded' | 'paused';
  paused: boolean;
  circuitBreakerOpen?: boolean;
  inFlight: boolean;
  queueSize: number;
  queuedBytes: number;
  oldestQueuedAt?: string;
  oldestQueuedAgeMs?: number;
  spillover: DeliverySpilloverRuntimeState;
  acceptedEvents: number;
  sentEvents: number;
  droppedEvents: number;
  retriedBatches: number;
  failedBatches: number;
  filteredEvents: number;
  consecutiveFailures: number;
  lastAttemptAt?: string;
  lastSuccessAt?: string;
  lastErrorAt?: string;
  lastError?: string;
  lastTestAt?: string;
  lastTestStatus?: 'success' | 'failure';
  lastTestError?: string;
}

export function resolveOtlpOutputs(configs: OtlpOutputConfig[] | undefined): ResolvedOtlpOutputConfig[] {
  if (!Array.isArray(configs) || configs.length === 0) {
    return [];
  }

  return configs.map((config, index) => resolveOtlpOutput(config, index));
}

export class OtlpDeliveryManager {
  private readonly sinks: OtlpDeliverySink[];
  private readonly dispatchers: Array<ResolvedOtlpOutputConfig['dispatcher']>;

  constructor(
    outputConfigs: OtlpOutputConfig[] | undefined,
    deliveryConfig: DeliveryConfig | undefined,
    scope: Omit<DeliverySpilloverScope, 'destinationId'> = {
      channel: 'default',
      transport: 'otlp',
    },
  ) {
    const resolvedOutputs = resolveOtlpOutputs(outputConfigs).filter((output) => output.enabled);
    const resolvedDelivery = normalizeDeliveryConfig(deliveryConfig);
    this.dispatchers = resolvedOutputs.map((output) => output.dispatcher);
    this.sinks = resolvedOutputs.map((output) => new OtlpDeliverySink(output, resolvedDelivery, scope));
  }

  get isConfigured(): boolean {
    return this.sinks.length > 0;
  }

  async enqueue(event: CanonicalLogEvent, targeting?: DeliveryEnqueueOptions): Promise<void> {
    if (this.sinks.length === 0) {
      return;
    }

    await Promise.all(this.sinks.map((sink) => sink.enqueue(event, targeting)));
  }

  async control(
    action: DeliveryControlAction,
    options: DeliveryControlOptions = {},
  ): Promise<DeliveryManagerControlResponse<OtlpOutputRuntimeState>> {
    const sinks = this.selectSinks(options.destinationId);
    if (sinks.length === 0) {
      throw new Error(
        options.destinationId
          ? `No OTLP delivery destination matched "${options.destinationId}"`
          : 'No OTLP delivery destinations are configured',
      );
    }

    const destinations: Array<DeliveryControlResult<OtlpOutputRuntimeState>> = [];
    for (const sink of sinks) {
      switch (action) {
        case 'pause':
          destinations.push(sink.pause());
          break;
        case 'resume':
          destinations.push(sink.resume());
          break;
        case 'flush':
          destinations.push(await sink.flush());
          break;
        case 'replay':
          destinations.push(await sink.replay());
          break;
        case 'purge':
          destinations.push(await sink.purge());
          break;
        case 'test':
          destinations.push(await sink.test());
          break;
      }
    }

    return { action, destinations };
  }

  getRuntimeState(): DeliveryManagerRuntimeState<OtlpOutputRuntimeState> {
    return {
      supportedActions: [...SUPPORTED_DELIVERY_ACTIONS],
      destinations: this.sinks
        .filter((sink) => !sink.isRuleOnly())
        .map((sink) => sink.getRuntimeState()),
    };
  }

  async close(options: { flushTimeoutMs?: number } = {}): Promise<void> {
    const sinkResults = await Promise.allSettled(this.sinks.map((sink) => sink.close(options)));
    const errors = collectSettledErrors(sinkResults, 'OTLP delivery sink cleanup');

    try {
      await closeTransportDispatchers(this.dispatchers);
    } catch (error) {
      errors.push(normalizeError(error, 'Failed to close OTLP transport dispatchers'));
    }

    if (errors.length > 0) {
      throw new AggregateError(errors, 'Failed to clean up one or more OTLP delivery resources');
    }
  }

  private selectSinks(destinationId?: string): OtlpDeliverySink[] {
    if (!destinationId) {
      return this.sinks.filter((sink) => !sink.isRuleOnly());
    }

    return this.sinks.filter((sink) => sink.matchesDestinationId(destinationId));
  }
}

function resolveOtlpOutput(config: OtlpOutputConfig, index: number): ResolvedOtlpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.otlp[${index}] requires "url"`);
  }

  assertValidHttpUrl(config.url, `logging.outputs.otlp[${index}].url`, {
    allowInternalTargets: config.allowInternalTargets,
    allowInternalTargetsLabel: `logging.outputs.otlp[${index}].allowInternalTargets`,
  });
  assertValidOtlpProtocol(config.protocol, `logging.outputs.otlp[${index}].protocol`);
  assertValidCompression(config.compression, `logging.outputs.otlp[${index}].compression`);
  assertValidTimeout(config.timeoutMs, `logging.outputs.otlp[${index}].timeoutMs`);

  const resolvedTransport = prepareTransportAuthHeaders(
    config.headers,
    config.auth,
    `logging.outputs.otlp[${index}]`,
  );
  const resolvedTls = prepareTransportTls(config.url, config.tls, `logging.outputs.otlp[${index}]`, {
    allowInternalTargets: config.allowInternalTargets,
  });
  const secretPosture = combineSecretComponentPostures(
    resolvedTransport.posture,
    resolvedTls?.posture,
  );

  return {
    id: config.id ?? `otlp-${index + 1}`,
    enabled: config.enabled !== false,
    ruleOnly: config.__ruleOnly === true,
    routing: normalizeOutputRouting(config.routing),
    template: config.__resolvedFrom?.template ?? config.template,
    defaultsApplied: config.__resolvedFrom?.defaultsApplied === true,
    protocol: config.protocol ?? 'http/json',
    url: config.url,
    headers: resolvedTransport.headers,
    auth: resolvedTransport.auth,
    tls: resolvedTls?.summary,
    secretPosture,
    timeoutMs: config.timeoutMs ?? 5000,
    compression: config.compression ?? 'none',
    resourceAttributes: { ...(config.resourceAttributes ?? {}) },
    scopeName: config.scopeName ?? DEFAULT_OTLP_SCOPE_NAME,
    scopeVersion: config.scopeVersion ?? DEFAULT_OTLP_SCOPE_VERSION,
    dispatcher: resolvedTls?.dispatcher,
    sanitizeErrorMessage: resolvedTransport.sanitizeErrorMessage,
  };
}

function assertValidOtlpProtocol(value: string | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (value !== 'http/json') {
    throw new Error(`${label} must be "http/json"`);
  }
}
