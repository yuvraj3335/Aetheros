import type { DeliveryManagerRuntimeState } from './delivery-controls.js';
import type { ResolvedDeliveryConfig, HttpOutputRuntimeState } from './http-delivery.js';
import type { OtlpOutputRuntimeState } from './otlp-delivery.js';
import type { ResolvedOutputRouting } from './routing.js';
import type { LoggingSinkRuntimeState } from './sinks.js';
import type { OverflowPolicy } from './transports.js';

export type DeliverySummaryHealth = 'healthy' | 'retrying' | 'degraded' | 'paused' | 'unconfigured' | 'disabled';
export type DeliveryPressureLevel = 'idle' | 'nominal' | 'elevated' | 'saturated';
export type QueueFullBehavior = 'drop-oldest' | 'drop-newest' | 'flush-then-drop' | 'spill-then-drop';
export type RequestPathBehavior = 'never-block' | 'bounded-block';

export interface DeliveryPressurePolicyRuntimeState {
  overflow: OverflowPolicy;
  requestPathBehavior: RequestPathBehavior;
  blockTimeoutMs?: number;
  queueFullBehavior: QueueFullBehavior;
  queueDepthPct?: {
    warning: number;
    critical: number;
  };
  spilloverDepthPct?: {
    warning: number;
    critical: number;
  };
}

export interface DeliveryDestinationSummary {
  id: string;
  transport: 'http' | 'otlp' | 'sinks';
  sinkId?: string;
  sinkType?: string;
  sinkProfile?: string;
  health: DeliverySummaryHealth;
  pressure: DeliveryPressureLevel;
  queueSize: number;
  queuedBytes: number;
  queueUtilizationPct: number;
  oldestQueuedAgeMs?: number;
  oldestSpooledAt?: string;
  oldestSpooledAgeMs?: number;
  spilloverEnabled: boolean;
  spooledItems: number;
  spooledBytes: number;
  spilloverUtilizationPct: number;
  acceptedEvents: number;
  sentEvents: number;
  droppedEvents: number;
  filteredEvents: number;
  consecutiveFailures: number;
  lastSuccessAt?: string;
  lastErrorAt?: string;
  lastError?: string;
  routing?: ResolvedOutputRouting;
}

export interface DeliveryTransportSummary {
  configured: boolean;
  overallHealth: DeliverySummaryHealth;
  pressure: DeliveryPressureLevel;
  pressurePolicy: DeliveryPressurePolicyRuntimeState;
  destinationCount: number;
  activeDestinations: number;
  pausedDestinations: number;
  retryingDestinations: number;
  degradedDestinations: number;
  saturatedDestinations: number;
  queuedDestinations: number;
  totalQueueSize: number;
  totalQueuedBytes: number;
  totalSpooledItems: number;
  totalSpooledBytes: number;
  acceptedEvents: number;
  sentEvents: number;
  droppedEvents: number;
  filteredEvents: number;
  maxQueueUtilizationPct: number;
  oldestQueuedAgeMs?: number;
  oldestSpooledAgeMs?: number;
  destinations: DeliveryDestinationSummary[];
}

export interface DeliveryChannelSummary {
  enabled: boolean;
  overallHealth: DeliverySummaryHealth;
  pressure: DeliveryPressureLevel;
  pressurePolicy: DeliveryPressurePolicyRuntimeState;
  totalDestinations: number;
  activeDestinations: number;
  pausedDestinations: number;
  retryingDestinations: number;
  degradedDestinations: number;
  saturatedDestinations: number;
  queuedDestinations: number;
  totalQueueSize: number;
  totalQueuedBytes: number;
  totalSpooledItems: number;
  totalSpooledBytes: number;
  acceptedEvents: number;
  sentEvents: number;
  droppedEvents: number;
  filteredEvents: number;
  maxQueueUtilizationPct: number;
  oldestQueuedAgeMs?: number;
  oldestSpooledAgeMs?: number;
  transports: {
    http: DeliveryTransportSummary;
    otlp: DeliveryTransportSummary;
    sinks: DeliveryTransportSummary;
  };
}

export interface LoggingDeliveryHealthSummary {
  overallHealth: DeliverySummaryHealth;
  pressure: DeliveryPressureLevel;
  channels: {
    default: DeliveryChannelSummary;
    audit: DeliveryChannelSummary;
  };
}

type KnownDestinationRuntime = HttpOutputRuntimeState | OtlpOutputRuntimeState;

const HEALTH_ORDER: DeliverySummaryHealth[] = ['healthy', 'paused', 'retrying', 'degraded'];
const PRESSURE_ORDER: DeliveryPressureLevel[] = ['idle', 'nominal', 'elevated', 'saturated'];

export function summarizeHttpTransport(
  runtime: DeliveryManagerRuntimeState<HttpOutputRuntimeState>,
  delivery: ResolvedDeliveryConfig,
): DeliveryTransportSummary {
  return summarizeKnownTransport('http', runtime.destinations, delivery);
}

export function summarizeOtlpTransport(
  runtime: DeliveryManagerRuntimeState<OtlpOutputRuntimeState>,
  delivery: ResolvedDeliveryConfig,
): DeliveryTransportSummary {
  return summarizeKnownTransport('otlp', runtime.destinations, delivery);
}

export function summarizeSinkTransport(
  sinks: LoggingSinkRuntimeState[],
  delivery: ResolvedDeliveryConfig,
): DeliveryTransportSummary {
  const destinations = sinks.flatMap((sink) => {
    if (!Array.isArray(sink.destinations) || sink.destinations.length === 0) {
      return [];
    }

    return sink.destinations.map((destination, index) => summarizeUnknownDestination(destination, delivery, {
      transport: 'sinks',
      id: `${sink.id}-destination-${index + 1}`,
      routing: sink.routing,
      sinkId: sink.id,
      sinkType: sink.type,
      sinkProfile: sink.profile,
    }));
  });

  return summarizeDestinationCollection(destinations, delivery);
}

export function summarizeChannelTransports(
  enabled: boolean,
  delivery: ResolvedDeliveryConfig,
  transports: {
    http: DeliveryManagerRuntimeState<HttpOutputRuntimeState>;
    otlp: DeliveryManagerRuntimeState<OtlpOutputRuntimeState>;
    sinks: LoggingSinkRuntimeState[];
  },
): DeliveryChannelSummary {
  const pressurePolicy = createPressurePolicy(delivery);
  const http = summarizeHttpTransport(transports.http, delivery);
  const otlp = summarizeOtlpTransport(transports.otlp, delivery);
  const sinks = summarizeSinkTransport(transports.sinks, delivery);

  const channelSummary: DeliveryChannelSummary = {
    enabled,
    overallHealth: enabled
      ? summarizeOverallHealth([http.overallHealth, otlp.overallHealth, sinks.overallHealth])
      : 'disabled',
    pressure: enabled
      ? maxPressure([http.pressure, otlp.pressure, sinks.pressure])
      : 'idle',
    pressurePolicy,
    totalDestinations: http.destinationCount + otlp.destinationCount + sinks.destinationCount,
    activeDestinations: http.activeDestinations + otlp.activeDestinations + sinks.activeDestinations,
    pausedDestinations: http.pausedDestinations + otlp.pausedDestinations + sinks.pausedDestinations,
    retryingDestinations: http.retryingDestinations + otlp.retryingDestinations + sinks.retryingDestinations,
    degradedDestinations: http.degradedDestinations + otlp.degradedDestinations + sinks.degradedDestinations,
    saturatedDestinations: http.saturatedDestinations + otlp.saturatedDestinations + sinks.saturatedDestinations,
    queuedDestinations: http.queuedDestinations + otlp.queuedDestinations + sinks.queuedDestinations,
    totalQueueSize: http.totalQueueSize + otlp.totalQueueSize + sinks.totalQueueSize,
    totalQueuedBytes: http.totalQueuedBytes + otlp.totalQueuedBytes + sinks.totalQueuedBytes,
    totalSpooledItems: http.totalSpooledItems + otlp.totalSpooledItems + sinks.totalSpooledItems,
    totalSpooledBytes: http.totalSpooledBytes + otlp.totalSpooledBytes + sinks.totalSpooledBytes,
    acceptedEvents: http.acceptedEvents + otlp.acceptedEvents + sinks.acceptedEvents,
    sentEvents: http.sentEvents + otlp.sentEvents + sinks.sentEvents,
    droppedEvents: http.droppedEvents + otlp.droppedEvents + sinks.droppedEvents,
    filteredEvents: http.filteredEvents + otlp.filteredEvents + sinks.filteredEvents,
    maxQueueUtilizationPct: Math.max(http.maxQueueUtilizationPct, otlp.maxQueueUtilizationPct, sinks.maxQueueUtilizationPct),
    oldestQueuedAgeMs: maxDefined([http.oldestQueuedAgeMs, otlp.oldestQueuedAgeMs, sinks.oldestQueuedAgeMs]),
    oldestSpooledAgeMs: maxDefined([http.oldestSpooledAgeMs, otlp.oldestSpooledAgeMs, sinks.oldestSpooledAgeMs]),
    transports: {
      http,
      otlp,
      sinks,
    },
  };

  return channelSummary;
}

export function summarizeLoggingDeliveryHealth(channels: {
  default: DeliveryChannelSummary;
  audit: DeliveryChannelSummary;
}): LoggingDeliveryHealthSummary {
  const enabledChannels = [channels.default, channels.audit].filter((channel) => channel.enabled && channel.totalDestinations > 0);
  return {
    overallHealth: enabledChannels.length > 0
      ? summarizeOverallHealth(enabledChannels.map((channel) => channel.overallHealth))
      : 'unconfigured',
    pressure: enabledChannels.length > 0
      ? maxPressure(enabledChannels.map((channel) => channel.pressure))
      : 'idle',
    channels,
  };
}

function summarizeKnownTransport(
  transport: DeliveryDestinationSummary['transport'],
  destinations: KnownDestinationRuntime[],
  delivery: ResolvedDeliveryConfig,
): DeliveryTransportSummary {
  return summarizeDestinationCollection(
    destinations.map((destination) => summarizeKnownDestination(destination, transport, delivery)),
    delivery,
  );
}

function summarizeDestinationCollection(
  destinations: DeliveryDestinationSummary[],
  delivery: ResolvedDeliveryConfig,
): DeliveryTransportSummary {
  const pressurePolicy = createPressurePolicy(delivery);

  return {
    configured: destinations.length > 0,
    overallHealth: summarizeOverallHealth(destinations.map((destination) => destination.health)),
    pressure: maxPressure(destinations.map((destination) => destination.pressure)),
    pressurePolicy,
    destinationCount: destinations.length,
    activeDestinations: destinations.filter((destination) => destination.health !== 'paused').length,
    pausedDestinations: destinations.filter((destination) => destination.health === 'paused').length,
    retryingDestinations: destinations.filter((destination) => destination.health === 'retrying').length,
    degradedDestinations: destinations.filter((destination) => destination.health === 'degraded').length,
    saturatedDestinations: destinations.filter((destination) => destination.pressure === 'saturated').length,
    queuedDestinations: destinations.filter((destination) => destination.queueSize > 0 || destination.queuedBytes > 0).length,
    totalQueueSize: sum(destinations.map((destination) => destination.queueSize)),
    totalQueuedBytes: sum(destinations.map((destination) => destination.queuedBytes)),
    totalSpooledItems: sum(destinations.map((destination) => destination.spooledItems)),
    totalSpooledBytes: sum(destinations.map((destination) => destination.spooledBytes)),
    acceptedEvents: sum(destinations.map((destination) => destination.acceptedEvents)),
    sentEvents: sum(destinations.map((destination) => destination.sentEvents)),
    droppedEvents: sum(destinations.map((destination) => destination.droppedEvents)),
    filteredEvents: sum(destinations.map((destination) => destination.filteredEvents)),
    maxQueueUtilizationPct: maxNumber(destinations.map((destination) => destination.queueUtilizationPct)),
    oldestQueuedAgeMs: maxDefined(destinations.map((destination) => destination.oldestQueuedAgeMs)),
    oldestSpooledAgeMs: maxDefined(destinations.map((destination) => destination.oldestSpooledAgeMs)),
    destinations,
  };
}

function summarizeKnownDestination(
  destination: KnownDestinationRuntime,
  transport: DeliveryDestinationSummary['transport'],
  delivery: ResolvedDeliveryConfig,
): DeliveryDestinationSummary {
  const queueUtilizationPct = computeQueueUtilizationPct(destination.queueSize, destination.queuedBytes, delivery);
  const spooledItems = destination.spillover?.storedItems ?? 0;
  const spooledBytes = destination.spillover?.storedBytes ?? 0;
  const spilloverUtilizationPct = destination.spillover?.utilizationPct ?? 0;
  return {
    id: destination.id,
    transport,
    health: destination.health,
    pressure: resolvePressure(
      destination.health,
      destination.paused,
      destination.queueSize,
      destination.queuedBytes,
      spooledItems,
      spooledBytes,
      destination.oldestQueuedAgeMs,
      queueUtilizationPct,
      spilloverUtilizationPct,
      delivery,
    ),
    queueSize: destination.queueSize,
    queuedBytes: destination.queuedBytes,
    queueUtilizationPct,
    oldestQueuedAgeMs: destination.oldestQueuedAgeMs,
    oldestSpooledAt: destination.spillover?.oldestStoredAt,
    oldestSpooledAgeMs: destination.spillover?.oldestStoredAgeMs,
    spilloverEnabled: destination.spillover?.enabled === true,
    spooledItems,
    spooledBytes,
    spilloverUtilizationPct,
    acceptedEvents: destination.acceptedEvents,
    sentEvents: destination.sentEvents,
    droppedEvents: destination.droppedEvents,
    filteredEvents: destination.filteredEvents,
    consecutiveFailures: destination.consecutiveFailures,
    lastSuccessAt: destination.lastSuccessAt,
    lastErrorAt: destination.lastErrorAt,
    lastError: destination.lastError,
    routing: destination.routing,
  };
}

function summarizeUnknownDestination(
  destination: unknown,
  delivery: ResolvedDeliveryConfig,
  fallback: {
    transport: DeliveryDestinationSummary['transport'];
    id: string;
    routing?: ResolvedOutputRouting;
    sinkId?: string;
    sinkType?: string;
    sinkProfile?: string;
  },
): DeliveryDestinationSummary {
  const record = isRecord(destination) ? destination : {};
  const health = readHealth(record.health) ?? (readBoolean(record.paused) ? 'paused' : 'healthy');
  const queueSize = readNumber(record.queueSize);
  const queuedBytes = readNumber(record.queuedBytes);
  const oldestQueuedAgeMs = readOptionalNumber(record.oldestQueuedAgeMs);
  const queueUtilizationPct = computeQueueUtilizationPct(queueSize, queuedBytes, delivery);
  const spillover = isRecord(record.spillover) ? record.spillover : {};

  return {
    id: readString(record.id) ?? fallback.id,
    transport: fallback.transport,
    sinkId: fallback.sinkId,
    sinkType: fallback.sinkType,
    sinkProfile: fallback.sinkProfile,
    health,
    pressure: resolvePressure(
      health,
      readBoolean(record.paused),
      queueSize,
      queuedBytes,
      readNumber(spillover.storedItems),
      readNumber(spillover.storedBytes),
      oldestQueuedAgeMs,
      queueUtilizationPct,
      readNumber(spillover.utilizationPct),
      delivery,
    ),
    queueSize,
    queuedBytes,
    queueUtilizationPct,
    oldestQueuedAgeMs,
    oldestSpooledAt: readString(spillover.oldestStoredAt),
    oldestSpooledAgeMs: readOptionalNumber(spillover.oldestStoredAgeMs),
    spilloverEnabled: readBoolean(spillover.enabled),
    spooledItems: readNumber(spillover.storedItems),
    spooledBytes: readNumber(spillover.storedBytes),
    spilloverUtilizationPct: readNumber(spillover.utilizationPct),
    acceptedEvents: readNumber(record.acceptedEvents),
    sentEvents: readNumber(record.sentEvents),
    droppedEvents: readNumber(record.droppedEvents),
    filteredEvents: readNumber(record.filteredEvents),
    consecutiveFailures: readNumber(record.consecutiveFailures),
    lastSuccessAt: readString(record.lastSuccessAt),
    lastErrorAt: readString(record.lastErrorAt),
    lastError: readString(record.lastError),
    routing: isResolvedOutputRouting(record.routing)
      ? record.routing
      : fallback.routing,
  };
}

function computeQueueUtilizationPct(
  queueSize: number,
  queuedBytes: number,
  delivery: ResolvedDeliveryConfig,
): number {
  const byItems = delivery.queue.maxItems > 0 ? queueSize / delivery.queue.maxItems : 0;
  const byBytes = delivery.queue.maxBytes > 0 ? queuedBytes / delivery.queue.maxBytes : 0;
  return Math.round(Math.min(1, Math.max(byItems, byBytes)) * 1000) / 10;
}

function resolvePressure(
  health: DeliverySummaryHealth,
  paused: boolean,
  queueSize: number,
  queuedBytes: number,
  spooledItems: number,
  spooledBytes: number,
  oldestQueuedAgeMs: number | undefined,
  queueUtilizationPct: number,
  spilloverUtilizationPct: number,
  delivery: ResolvedDeliveryConfig,
): DeliveryPressureLevel {
  if (queueSize === 0 && queuedBytes === 0 && spooledItems === 0 && spooledBytes === 0) {
    return 'idle';
  }

  if (paused && (queueSize > 0 || queuedBytes > 0 || spooledItems > 0 || spooledBytes > 0)) {
    return 'saturated';
  }

  if (
    queueUtilizationPct >= delivery.thresholds.queueDepthPct.critical
    || spilloverUtilizationPct >= delivery.thresholds.spilloverDepthPct.critical
  ) {
    return 'saturated';
  }

  if (
    queueUtilizationPct >= delivery.thresholds.queueDepthPct.warning
    || spilloverUtilizationPct >= delivery.thresholds.spilloverDepthPct.warning
    || spooledItems > 0
    || spooledBytes > 0
    || health === 'retrying'
    || health === 'degraded'
    || (oldestQueuedAgeMs !== undefined && oldestQueuedAgeMs >= delivery.batch.flushIntervalMs * 2)
  ) {
    return 'elevated';
  }

  return 'nominal';
}

function summarizeOverallHealth(healths: DeliverySummaryHealth[]): DeliverySummaryHealth {
  const filtered = healths.filter((health) => health !== 'unconfigured' && health !== 'disabled');
  if (filtered.length === 0) {
    return 'unconfigured';
  }

  return filtered.reduce((worst, candidate) => (
    HEALTH_ORDER.indexOf(candidate) > HEALTH_ORDER.indexOf(worst) ? candidate : worst
  ), 'healthy');
}

function maxPressure(pressures: DeliveryPressureLevel[]): DeliveryPressureLevel {
  if (pressures.length === 0) {
    return 'idle';
  }

  return pressures.reduce((worst, candidate) => (
    PRESSURE_ORDER.indexOf(candidate) > PRESSURE_ORDER.indexOf(worst) ? candidate : worst
  ), 'idle');
}

function createPressurePolicy(delivery: ResolvedDeliveryConfig): DeliveryPressurePolicyRuntimeState {
  return {
    overflow: delivery.queue.overflow,
    requestPathBehavior: delivery.queue.overflow === 'block'
      ? 'bounded-block'
      : 'never-block',
    ...(delivery.queue.overflow === 'block'
      ? { blockTimeoutMs: delivery.queue.blockTimeoutMs }
      : {}),
    queueFullBehavior: delivery.spillover.enabled
      ? 'spill-then-drop'
      : delivery.queue.overflow === 'block'
        ? 'flush-then-drop'
        : delivery.queue.overflow,
    queueDepthPct: {
      warning: delivery.thresholds.queueDepthPct.warning,
      critical: delivery.thresholds.queueDepthPct.critical,
    },
    spilloverDepthPct: {
      warning: delivery.thresholds.spilloverDepthPct.warning,
      critical: delivery.thresholds.spilloverDepthPct.critical,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isResolvedOutputRouting(value: unknown): value is ResolvedOutputRouting {
  return isRecord(value)
    && Array.isArray(value.channels)
    && Array.isArray(value.events)
    && Array.isArray(value.levels)
    && Array.isArray(value.outcomes);
}

function readHealth(value: unknown): DeliverySummaryHealth | undefined {
  return value === 'healthy' || value === 'retrying' || value === 'degraded' || value === 'paused'
    ? value
    : undefined;
}

function readBoolean(value: unknown): boolean {
  return value === true;
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function readNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : 0;
}

function readOptionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function maxDefined(values: Array<number | undefined>): number | undefined {
  const defined = values.filter((value): value is number => value !== undefined);
  if (defined.length === 0) {
    return undefined;
  }

  return Math.max(...defined);
}

function maxNumber(values: number[]): number {
  return values.length > 0 ? Math.max(...values) : 0;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
