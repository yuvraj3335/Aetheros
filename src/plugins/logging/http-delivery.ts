import type { Agent } from 'undici';
import type { DeliveryEnqueueOptions } from './delivery-targeting.js';
import {
  DEFAULT_DELIVERY_SPILLOVER_PATH,
  type DeliverySpilloverRuntimeState,
  type DeliverySpilloverScope,
} from './delivery-spillover.js';
import {
  SUPPORTED_DELIVERY_ACTIONS,
  type DeliveryControlAction,
  type DeliveryControlOptions,
  type DeliveryControlResult,
  type DeliveryManagerControlResponse,
  type DeliveryManagerRuntimeState,
} from './delivery-controls.js';
import { HttpDeliverySink } from './http-delivery-sink.js';
import { resolveHttpOutput } from './http-delivery-vendors.js';
import type { ResolvedOutputRouting } from './routing.js';
import type { SecretPostureRuntimeState } from './secret-posture.js';
import type { TransportAuthRuntimeState } from './transport-auth.js';
import {
  closeTransportDispatchers,
  type TransportTlsRuntimeState,
} from './transport-security.js';
import type {
  CompressionFormat,
  DeliveryConfig,
  DeliveryThresholdsConfig,
  DropRateThresholdConfig,
  HttpOutputConfig,
  HttpOutputFormat,
  HttpOutputProfile,
  OverflowPolicy,
  SeverityThresholdConfig,
} from './transports.js';
import { collectSettledErrors, normalizeError } from './shared.js';

interface QueueEntry<TEvent> {
  event: TEvent;
  payload: Record<string, unknown>;
  encoded: string;
  bytes: number;
  enqueuedAt: number;
}

export interface ResolvedDeliveryConfig {
  queue: {
    maxItems: number;
    maxBytes: number;
    overflow: OverflowPolicy;
    blockTimeoutMs: number;
  };
  batch: {
    maxItems: number;
    maxBytes: number;
    flushIntervalMs: number;
  };
  shutdownFlushTimeoutMs: number;
  retry: {
    maxAttempts: number;
    maxFailures: number;
    initialDelayMs: number;
    maxDelayMs: number;
    statusCodes: number[];
  };
  spillover: {
    enabled: boolean;
    path?: string;
    maxItems: number;
    maxBytes: number;
    purgeOnStartup: boolean;
  };
  thresholds: {
    queueDepthPct: {
      warning: number;
      critical: number;
    };
    spilloverDepthPct: {
      warning: number;
      critical: number;
    };
    consecutiveFailures: {
      warning: number;
      critical: number;
    };
    dropRatePct: {
      warning: number;
      critical: number;
      minEvents: number;
    };
    replayLagMs: {
      warning: number;
      critical: number;
    };
    degradedDestinations: {
      warning: number;
      critical: number;
    };
  };
}

export interface ResolvedHttpOutputConfig {
  id: string;
  enabled: boolean;
  ruleOnly?: boolean;
  profile: HttpOutputProfile;
  template?: string;
  defaultsApplied: boolean;
  routing: ResolvedOutputRouting;
  url: string;
  format: HttpOutputFormat;
  headers: Record<string, string>;
  auth?: TransportAuthRuntimeState;
  tls?: TransportTlsRuntimeState;
  secretPosture?: SecretPostureRuntimeState;
  profileConfig: Record<string, unknown>;
  timeoutMs: number;
  compression: CompressionFormat;
  dispatcher?: Agent;
  sanitizeErrorMessage?: (message: string) => string;
  datadog?: {
    source: string;
    service?: string;
    host?: string;
    tags: string[];
  };
}

export interface HttpOutputRuntimeState {
  id: string;
  profile: HttpOutputProfile;
  url: string;
  routing: ResolvedOutputRouting;
  auth?: TransportAuthRuntimeState;
  tls?: TransportTlsRuntimeState;
  secretPosture?: SecretPostureRuntimeState;
  template?: string;
  defaultsApplied: boolean;
  resolvedConfig: {
    format: HttpOutputFormat;
    compression: CompressionFormat;
    timeoutMs: number;
    headers: Record<string, string>;
    profileConfig: Record<string, unknown>;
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

export interface HttpDeliverySerializeContext<TEvent> {
  output: ResolvedHttpOutputConfig;
  event: TEvent;
}

export interface HttpDeliveryShouldEnqueueContext<TEvent> {
  output: ResolvedHttpOutputConfig;
  event: TEvent;
  routing: ResolvedOutputRouting;
}

export interface HttpDeliverySerializeBatchContext<TEvent> {
  output: ResolvedHttpOutputConfig;
  entries: QueueEntry<TEvent>[];
}

export interface HttpDeliveryManagerOptions<TEvent> {
  serializeEvent?: (context: HttpDeliverySerializeContext<TEvent>) => Record<string, unknown>;
  serializeBatch?: (context: HttpDeliverySerializeBatchContext<TEvent>) => {
    body: string | Buffer;
    contentType: string;
  };
  createDiagnosticEvent?: (output: ResolvedHttpOutputConfig) => TEvent;
  shouldEnqueue?: (context: HttpDeliveryShouldEnqueueContext<TEvent>) => boolean;
  scope?: Omit<DeliverySpilloverScope, 'destinationId'>;
}

const DEFAULT_RETRY_STATUS_CODES = [408, 429, 500, 502, 503, 504];

function clampPositiveInteger(value: number | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }

  return Math.max(1, Math.floor(value));
}

function resolveSpilloverPath(value: string | undefined): string {
  return value?.trim().length
    ? value
    : DEFAULT_DELIVERY_SPILLOVER_PATH;
}

function clampNonNegativeNumber(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.max(0, value);
}

function normalizeSeverityThreshold(
  config: SeverityThresholdConfig | undefined,
  defaults: { warning: number; critical: number },
  limits?: { max?: number },
): { warning: number; critical: number } {
  const max = limits?.max;
  const warning = clampNonNegativeNumber(config?.warning, defaults.warning);
  const critical = clampNonNegativeNumber(config?.critical, defaults.critical);
  const normalizedWarning = max === undefined ? warning : Math.min(max, warning);
  const normalizedCritical = max === undefined ? critical : Math.min(max, critical);

  return normalizedCritical >= normalizedWarning
    ? { warning: normalizedWarning, critical: normalizedCritical }
    : { warning: normalizedWarning, critical: normalizedWarning };
}

function normalizeDropRateThreshold(
  config: DropRateThresholdConfig | undefined,
): { warning: number; critical: number; minEvents: number } {
  const severity = normalizeSeverityThreshold(config, { warning: 1, critical: 5 }, { max: 100 });
  return {
    ...severity,
    minEvents: clampPositiveInteger(config?.minEvents, 100),
  };
}

function normalizeDeliveryThresholds(
  config: DeliveryThresholdsConfig | undefined,
): ResolvedDeliveryConfig['thresholds'] {
  return {
    queueDepthPct: normalizeSeverityThreshold(config?.queueDepthPct, { warning: 50, critical: 90 }, { max: 100 }),
    spilloverDepthPct: normalizeSeverityThreshold(config?.spilloverDepthPct, { warning: 1, critical: 10 }, { max: 100 }),
    consecutiveFailures: normalizeSeverityThreshold(config?.consecutiveFailures, { warning: 3, critical: 5 }),
    dropRatePct: normalizeDropRateThreshold(config?.dropRatePct),
    replayLagMs: normalizeSeverityThreshold(config?.replayLagMs, { warning: 300_000, critical: 1_800_000 }),
    degradedDestinations: normalizeSeverityThreshold(config?.degradedDestinations, { warning: 1, critical: 2 }),
  };
}

export function normalizeDeliveryConfig(config: DeliveryConfig | undefined): ResolvedDeliveryConfig {
  return {
    queue: {
      maxItems: clampPositiveInteger(config?.queue?.maxItems, 5000),
      maxBytes: clampPositiveInteger(config?.queue?.maxBytes, 20_000_000),
      overflow: config?.queue?.overflow ?? 'drop-oldest',
      blockTimeoutMs: config?.queue?.blockTimeoutMs ?? 250,
    },
    batch: {
      maxItems: clampPositiveInteger(config?.batch?.maxItems, 200),
      maxBytes: clampPositiveInteger(config?.batch?.maxBytes, 1_000_000),
      flushIntervalMs: config?.batch?.flushIntervalMs ?? 1000,
    },
    shutdownFlushTimeoutMs: clampNonNegativeNumber(config?.shutdownFlushTimeoutMs, 5_000),
    retry: {
      maxAttempts: clampPositiveInteger(config?.retry?.maxAttempts, 5),
      maxFailures: clampPositiveInteger(config?.retry?.maxFailures, 10),
      initialDelayMs: config?.retry?.initialDelayMs ?? 500,
      maxDelayMs: config?.retry?.maxDelayMs ?? 10_000,
      statusCodes: config?.retry?.statusCodes ?? DEFAULT_RETRY_STATUS_CODES,
    },
    spillover: {
      enabled: config?.spillover?.enabled === true,
      path: config?.spillover?.enabled === true || typeof config?.spillover?.path === 'string'
        ? resolveSpilloverPath(config?.spillover?.path)
        : undefined,
      maxItems: clampPositiveInteger(config?.spillover?.maxItems, 100_000),
      maxBytes: clampPositiveInteger(config?.spillover?.maxBytes, 500_000_000),
      purgeOnStartup: config?.spillover?.purgeOnStartup === true,
    },
    thresholds: normalizeDeliveryThresholds(config?.thresholds),
  };
}

export function resolveHttpOutputs(configs: HttpOutputConfig[] | undefined): ResolvedHttpOutputConfig[] {
  if (!Array.isArray(configs) || configs.length === 0) {
    return [];
  }

  return configs.map((config, index) => resolveHttpOutput(config, index));
}

export class HttpDeliveryManager<TEvent = Record<string, unknown>> {
  private readonly sinks: HttpDeliverySink<TEvent>[];
  private readonly dispatchers: Array<ResolvedHttpOutputConfig['dispatcher']>;

  constructor(
    outputConfigs: HttpOutputConfig[] | undefined,
    deliveryConfig: DeliveryConfig | undefined,
    options: HttpDeliveryManagerOptions<TEvent> = {},
  ) {
    const resolvedOutputs = resolveHttpOutputs(outputConfigs).filter((output) => output.enabled);
    const resolvedDelivery = normalizeDeliveryConfig(deliveryConfig);
    this.dispatchers = resolvedOutputs.map((output) => output.dispatcher);
    this.sinks = resolvedOutputs.map((output) => new HttpDeliverySink(output, resolvedDelivery, options));
  }

  get isConfigured(): boolean {
    return this.sinks.length > 0;
  }

  async enqueue(event: TEvent, targeting?: DeliveryEnqueueOptions): Promise<void> {
    if (this.sinks.length === 0) {
      return;
    }

    await Promise.all(this.sinks.map((sink) => sink.enqueue(event, targeting)));
  }

  async control(
    action: DeliveryControlAction,
    options: DeliveryControlOptions = {},
  ): Promise<DeliveryManagerControlResponse<HttpOutputRuntimeState>> {
    const sinks = this.selectSinks(options.destinationId);
    if (sinks.length === 0) {
      throw new Error(
        options.destinationId
          ? `No HTTP delivery destination matched "${options.destinationId}"`
          : 'No HTTP delivery destinations are configured',
      );
    }

    const destinations: Array<DeliveryControlResult<HttpOutputRuntimeState>> = [];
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

  getRuntimeState(): DeliveryManagerRuntimeState<HttpOutputRuntimeState> {
    return {
      supportedActions: [...SUPPORTED_DELIVERY_ACTIONS],
      destinations: this.sinks
        .filter((sink) => !sink.isRuleOnly())
        .map((sink) => sink.getRuntimeState()),
    };
  }

  async close(options: { flushTimeoutMs?: number } = {}): Promise<void> {
    const sinkResults = await Promise.allSettled(this.sinks.map((sink) => sink.close(options)));
    const errors = collectSettledErrors(sinkResults, 'HTTP delivery sink cleanup');

    try {
      await closeTransportDispatchers(this.dispatchers);
    } catch (error) {
      errors.push(normalizeError(error, 'Failed to close HTTP transport dispatchers'));
    }

    if (errors.length > 0) {
      throw new AggregateError(errors, 'Failed to clean up one or more HTTP delivery resources');
    }
  }

  private selectSinks(destinationId?: string): HttpDeliverySink<TEvent>[] {
    if (!destinationId) {
      return this.sinks.filter((sink) => !sink.isRuleOnly());
    }

    return this.sinks.filter((sink) => sink.matchesDestinationId(destinationId));
  }
}
