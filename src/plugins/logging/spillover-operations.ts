import type { DeliveryManagerRuntimeState } from './delivery-controls.js';
import type { DeliverySpilloverRuntimeState } from './delivery-spillover.js';
import type { ResolvedDeliveryConfig, HttpOutputRuntimeState } from './http-delivery.js';
import type { OtlpOutputRuntimeState } from './otlp-delivery.js';
import type {
  DeliveryChannelSummary,
  DeliveryDestinationSummary,
  DeliveryPressureLevel,
  DeliverySummaryHealth,
  QueueFullBehavior,
} from './runtime-health.js';
import type { LoggingSinkRuntimeState } from './sinks.js';
import { isPlainObject } from './shared.js';

export type SpilloverOperationsStatus = 'idle' | 'backlogged' | 'recovering' | 'saturated' | 'disabled' | 'unconfigured';

export interface SpilloverOperationsDestinationState {
  id: string;
  destinationId: string;
  label: string;
  status: SpilloverOperationsStatus;
  channel: 'default' | 'audit';
  transport: 'http' | 'otlp' | 'sinks';
  sinkId?: string;
  sinkType?: string;
  sinkProfile?: string;
  health: DeliverySummaryHealth;
  pressure: DeliveryPressureLevel;
  paused: boolean;
  circuitBreakerOpen?: boolean;
  inFlight: boolean;
  queueSize: number;
  queuedBytes: number;
  oldestQueuedAt?: string;
  oldestQueuedAgeMs?: number;
  spillover: DeliverySpilloverRuntimeState;
  spilloverEnabled: boolean;
  spilloverItems: number;
  spilloverBytes: number;
  retention: {
    maxItems: number;
    maxBytes: number;
    remainingItems: number;
    remainingBytes: number;
    purgeOnStartup: boolean;
  };
  actions: {
    canReplay: boolean;
    canPurge: boolean;
    requiresPurgeConfirmation: boolean;
  };
  delivery: {
    overflow: string;
    queueFullBehavior: QueueFullBehavior;
    batchFlushIntervalMs: number;
    retryMaxAttempts: number;
  };
  guidance: string[];
}

export interface SpilloverOperationsTransportState {
  transport: 'http' | 'otlp' | 'sinks';
  destinationCount: number;
  spilloverEnabledDestinations: number;
  backloggedDestinations: number;
  replayingDestinations: number;
  totalSpooledItems: number;
  totalSpooledBytes: number;
  maxUtilizationPct: number;
  oldestBacklogAgeMs?: number;
  destinations: SpilloverOperationsDestinationState[];
}

export interface SpilloverOperationsChannelState {
  channel: 'default' | 'audit';
  enabled: boolean;
  status: SpilloverOperationsStatus;
  overflow: string;
  queueFullBehavior: QueueFullBehavior;
  totalDestinations: number;
  spilloverEnabledDestinations: number;
  backloggedDestinations: number;
  replayingDestinations: number;
  totalSpooledItems: number;
  totalSpooledBytes: number;
  maxUtilizationPct: number;
  oldestBacklogAgeMs?: number;
  guidance: string[];
  transports: {
    http: SpilloverOperationsTransportState;
    otlp: SpilloverOperationsTransportState;
    sinks: SpilloverOperationsTransportState;
  };
}

export interface LoggingSpilloverOperationsState {
  summary: {
    status: SpilloverOperationsStatus;
    totalDestinations: number;
    spilloverEnabledDestinations: number;
    backloggedDestinations: number;
    replayingDestinations: number;
    totalSpooledItems: number;
    totalSpooledBytes: number;
    oldestBacklogAgeMs?: number;
    maxUtilizationPct: number;
    guidance: string[];
  };
  destinations: SpilloverOperationsDestinationState[];
  channels: {
    default: SpilloverOperationsChannelState;
    audit: SpilloverOperationsChannelState;
  };
}

interface SpilloverOperationsChannelInput {
  channel: 'default' | 'audit';
  enabled: boolean;
  delivery: ResolvedDeliveryConfig;
  summary: DeliveryChannelSummary;
  http: DeliveryManagerRuntimeState<HttpOutputRuntimeState>;
  otlp: DeliveryManagerRuntimeState<OtlpOutputRuntimeState>;
  sinks: LoggingSinkRuntimeState[];
}

export function buildLoggingSpilloverOperationsState(input: {
  defaultChannel: SpilloverOperationsChannelInput;
  auditChannel: SpilloverOperationsChannelInput;
}): LoggingSpilloverOperationsState {
  const defaultChannel = buildChannelState(input.defaultChannel);
  const auditChannel = buildChannelState(input.auditChannel);
  const channels = [defaultChannel, auditChannel];
  const destinations = channels.flatMap((channel) => (
    [
      ...channel.transports.http.destinations,
      ...channel.transports.otlp.destinations,
      ...channel.transports.sinks.destinations,
    ]
  ));

  const totalDestinations = sum(channels.map((channel) => channel.totalDestinations));
  const spilloverEnabledDestinations = sum(channels.map((channel) => channel.spilloverEnabledDestinations));
  const backloggedDestinations = sum(channels.map((channel) => channel.backloggedDestinations));
  const replayingDestinations = sum(channels.map((channel) => channel.replayingDestinations));
  const totalSpooledItems = sum(channels.map((channel) => channel.totalSpooledItems));
  const totalSpooledBytes = sum(channels.map((channel) => channel.totalSpooledBytes));
  const oldestBacklogAgeMs = maxDefined(channels.map((channel) => channel.oldestBacklogAgeMs));
  const maxUtilizationPct = maxNumber(channels.map((channel) => channel.maxUtilizationPct));

  return {
    summary: {
      status: resolveAggregateStatus({
        enabledDestinations: spilloverEnabledDestinations,
        backloggedDestinations,
        replayingDestinations,
        maxUtilizationPct,
      }),
      totalDestinations,
      spilloverEnabledDestinations,
      backloggedDestinations,
      replayingDestinations,
      totalSpooledItems,
      totalSpooledBytes,
      oldestBacklogAgeMs,
      maxUtilizationPct,
      guidance: buildAggregateGuidance({
        spilloverEnabledDestinations,
        backloggedDestinations,
        replayingDestinations,
        totalSpooledItems,
        maxUtilizationPct,
        oldestBacklogAgeMs,
      }),
    },
    destinations,
    channels: {
      default: defaultChannel,
      audit: auditChannel,
    },
  };
}

function buildChannelState(input: SpilloverOperationsChannelInput): SpilloverOperationsChannelState {
  const http = buildTransportState(
    input.channel,
    'http',
    input.delivery,
    input.http.destinations,
    input.summary.transports.http.destinations,
  );
  const otlp = buildTransportState(
    input.channel,
    'otlp',
    input.delivery,
    input.otlp.destinations,
    input.summary.transports.otlp.destinations,
  );
  const sinks = buildSinkTransportState(
    input.channel,
    input.delivery,
    input.sinks,
    input.summary.transports.sinks.destinations,
  );
  const transports = [http, otlp, sinks];

  return {
    channel: input.channel,
    enabled: input.enabled,
    status: input.enabled
      ? resolveAggregateStatus({
        enabledDestinations: sum(transports.map((transport) => transport.spilloverEnabledDestinations)),
        backloggedDestinations: sum(transports.map((transport) => transport.backloggedDestinations)),
        replayingDestinations: sum(transports.map((transport) => transport.replayingDestinations)),
        maxUtilizationPct: maxNumber(transports.map((transport) => transport.maxUtilizationPct)),
      })
      : 'disabled',
    overflow: input.delivery.queue.overflow,
    queueFullBehavior: resolveQueueFullBehavior(input.delivery),
    totalDestinations: sum(transports.map((transport) => transport.destinationCount)),
    spilloverEnabledDestinations: sum(transports.map((transport) => transport.spilloverEnabledDestinations)),
    backloggedDestinations: sum(transports.map((transport) => transport.backloggedDestinations)),
    replayingDestinations: sum(transports.map((transport) => transport.replayingDestinations)),
    totalSpooledItems: sum(transports.map((transport) => transport.totalSpooledItems)),
    totalSpooledBytes: sum(transports.map((transport) => transport.totalSpooledBytes)),
    maxUtilizationPct: maxNumber(transports.map((transport) => transport.maxUtilizationPct)),
    oldestBacklogAgeMs: maxDefined(transports.map((transport) => transport.oldestBacklogAgeMs)),
    guidance: buildChannelGuidance({
      channel: input.channel,
      enabled: input.enabled,
      spilloverEnabledDestinations: sum(transports.map((transport) => transport.spilloverEnabledDestinations)),
      backloggedDestinations: sum(transports.map((transport) => transport.backloggedDestinations)),
      replayingDestinations: sum(transports.map((transport) => transport.replayingDestinations)),
      maxUtilizationPct: maxNumber(transports.map((transport) => transport.maxUtilizationPct)),
      oldestBacklogAgeMs: maxDefined(transports.map((transport) => transport.oldestBacklogAgeMs)),
    }),
    transports: {
      http,
      otlp,
      sinks,
    },
  };
}

function buildTransportState(
  channel: 'default' | 'audit',
  transport: 'http' | 'otlp',
  delivery: ResolvedDeliveryConfig,
  destinations: Array<HttpOutputRuntimeState | OtlpOutputRuntimeState>,
  summaries: DeliveryDestinationSummary[],
): SpilloverOperationsTransportState {
  const summaryById = new Map(summaries.map((summary) => [summary.id, summary]));
  const destinationStates = destinations.map((destination) => buildDestinationState({
    channel,
    transport,
    delivery,
    destination,
    summary: summaryById.get(destination.id),
  }));

  return summarizeTransportState(transport, destinationStates);
}

function buildSinkTransportState(
  channel: 'default' | 'audit',
  delivery: ResolvedDeliveryConfig,
  sinks: LoggingSinkRuntimeState[],
  summaries: DeliveryDestinationSummary[],
): SpilloverOperationsTransportState {
  const destinationStates: SpilloverOperationsDestinationState[] = [];
  let summaryIndex = 0;

  for (const sink of sinks) {
    for (const destination of sink.destinations) {
      const typedDestination = readSinkDestinationState(destination);
      if (!typedDestination) {
        summaryIndex += 1;
        continue;
      }

      destinationStates.push(buildDestinationState({
        channel,
        transport: 'sinks',
        delivery,
        destination: typedDestination,
        summary: summaries[summaryIndex],
        sinkId: sink.id,
        sinkType: sink.type,
        sinkProfile: sink.profile,
      }));
      summaryIndex += 1;
    }
  }

  return summarizeTransportState('sinks', destinationStates);
}

function buildDestinationState(input: {
  channel: 'default' | 'audit';
  transport: 'http' | 'otlp' | 'sinks';
  delivery: ResolvedDeliveryConfig;
  destination: HttpOutputRuntimeState | OtlpOutputRuntimeState;
  summary?: DeliveryDestinationSummary;
  sinkId?: string;
  sinkType?: string;
  sinkProfile?: string;
}): SpilloverOperationsDestinationState {
  const { channel, transport, delivery, destination, summary } = input;
  const spillover = cloneSpilloverState(destination.spillover);
  const status = resolveDestinationStatus(spillover);

  return {
    id: destination.id,
    destinationId: destination.id,
    label: buildDestinationLabel(channel, transport, destination.id),
    status,
    channel,
    transport,
    sinkId: input.sinkId,
    sinkType: input.sinkType,
    sinkProfile: input.sinkProfile,
    health: summary?.health ?? destination.health,
    pressure: summary?.pressure ?? 'idle',
    paused: destination.paused,
    circuitBreakerOpen: destination.circuitBreakerOpen,
    inFlight: destination.inFlight,
    queueSize: destination.queueSize,
    queuedBytes: destination.queuedBytes,
    oldestQueuedAt: destination.oldestQueuedAt,
    oldestQueuedAgeMs: destination.oldestQueuedAgeMs,
    spillover,
    spilloverEnabled: spillover.enabled,
    spilloverItems: spillover.storedItems,
    spilloverBytes: spillover.storedBytes,
    retention: {
      maxItems: spillover.maxItems,
      maxBytes: spillover.maxBytes,
      remainingItems: spillover.remainingItems,
      remainingBytes: spillover.remainingBytes,
      purgeOnStartup: spillover.purgeOnStartup,
    },
    actions: {
      canReplay: spillover.enabled
        && spillover.storedItems > 0
        && !destination.paused
        && destination.circuitBreakerOpen !== true
        && !spillover.replaying,
      canPurge: spillover.enabled && spillover.storedItems > 0 && !destination.inFlight,
      requiresPurgeConfirmation: spillover.storedItems > 0,
    },
    delivery: {
      overflow: delivery.queue.overflow,
      queueFullBehavior: resolveQueueFullBehavior(delivery),
      batchFlushIntervalMs: delivery.batch.flushIntervalMs,
      retryMaxAttempts: delivery.retry.maxAttempts,
    },
    guidance: buildDestinationGuidance({
      health: summary?.health ?? destination.health,
      pressure: summary?.pressure ?? 'idle',
      paused: destination.paused,
      spillover,
    }),
  };
}

function summarizeTransportState(
  transport: 'http' | 'otlp' | 'sinks',
  destinations: SpilloverOperationsDestinationState[],
): SpilloverOperationsTransportState {
  return {
    transport,
    destinationCount: destinations.length,
    spilloverEnabledDestinations: destinations.filter((destination) => destination.spillover.enabled).length,
    backloggedDestinations: destinations.filter((destination) => destination.spillover.storedItems > 0).length,
    replayingDestinations: destinations.filter((destination) => destination.spillover.replaying).length,
    totalSpooledItems: sum(destinations.map((destination) => destination.spillover.storedItems)),
    totalSpooledBytes: sum(destinations.map((destination) => destination.spillover.storedBytes)),
    maxUtilizationPct: maxNumber(destinations.map((destination) => destination.spillover.utilizationPct)),
    oldestBacklogAgeMs: maxDefined(
      destinations
        .filter((destination) => destination.spillover.storedItems > 0)
        .map((destination) => destination.spillover.oldestStoredAgeMs),
    ),
    destinations,
  };
}

function buildDestinationLabel(
  channel: 'default' | 'audit',
  transport: 'http' | 'otlp' | 'sinks',
  id: string,
): string {
  if (transport === 'sinks') {
    return `${channelLabel(channel)} sink destination: ${id}`;
  }

  return `${channelLabel(channel)} ${transport.toUpperCase()} destination: ${id}`;
}

function buildDestinationGuidance(input: {
  health: DeliverySummaryHealth;
  pressure: DeliveryPressureLevel;
  paused: boolean;
  spillover: DeliverySpilloverRuntimeState;
}): string[] {
  const guidance: string[] = [];
  const { health, pressure, paused, spillover } = input;

  if (!spillover.enabled) {
    guidance.push('Disk spillover is disabled for this destination, so prolonged downstream outages will rely on in-memory fail-open queue behavior only.');
    return guidance;
  }

  if (spillover.recoveredItems > 0) {
    guidance.push('Aetheros recovered persisted spillover files from a previous restart. Review the backlog before replaying or purging it.');
  }
  if (spillover.storedItems > 0 && spillover.replaying) {
    guidance.push('Replay is currently running. Monitor the backlog and destination health until the stored item count returns to zero.');
  } else if (spillover.storedItems > 0 && paused) {
    guidance.push('This destination is paused, so spillover replay will not make progress until it is resumed.');
  } else if (spillover.storedItems > 0 && (health === 'degraded' || health === 'retrying')) {
    guidance.push('Backlog is still present while the destination is degraded. Verify connectivity, credentials, or TLS posture before replaying more data.');
  } else if (spillover.storedItems > 0) {
    guidance.push('Backlog is waiting on disk. Targeted replay is the safest recovery path after the downstream destination stabilizes.');
  }
  if (spillover.utilizationPct >= 90) {
    guidance.push('Spillover utilization is near capacity. New failed batches may start dropping once the configured disk cap is reached.');
  } else if (pressure === 'elevated' || pressure === 'saturated') {
    guidance.push('Queue or spillover pressure is elevated. Watch the oldest queued and oldest spooled ages for signs that recovery is falling behind.');
  }
  if (spillover.storedItems === 0 && spillover.replayedEvents > 0) {
    guidance.push('Disk backlog is currently clear. Recent replay counters show that this destination already recovered data from spillover.');
  }
  if (spillover.purgeOnStartup) {
    guidance.push('Purge-on-startup is enabled. Persisted spillover files are automatically discarded when Aetheros restarts.');
  }

  if (guidance.length === 0) {
    guidance.push('Spillover is enabled and currently idle for this destination.');
  }

  return guidance;
}

function buildChannelGuidance(input: {
  channel: 'default' | 'audit';
  enabled: boolean;
  spilloverEnabledDestinations: number;
  backloggedDestinations: number;
  replayingDestinations: number;
  maxUtilizationPct: number;
  oldestBacklogAgeMs?: number;
}): string[] {
  const guidance: string[] = [];

  if (!input.enabled) {
    guidance.push('This channel is disabled, so there is no active spillover backlog to manage here.');
    return guidance;
  }

  if (input.spilloverEnabledDestinations === 0) {
    guidance.push('No destinations in this channel have disk spillover enabled.');
    return guidance;
  }

  if (input.backloggedDestinations > 0) {
    guidance.push(`${input.backloggedDestinations} destination${input.backloggedDestinations === 1 ? '' : 's'} currently have data waiting on disk.`);
  }
  if (input.replayingDestinations > 0) {
    guidance.push(`${input.replayingDestinations} destination${input.replayingDestinations === 1 ? '' : 's'} are actively replaying spillover.`);
  }
  if (input.maxUtilizationPct >= 90) {
    guidance.push('At least one destination is close to its configured spillover capacity limit.');
  }
  if (input.oldestBacklogAgeMs !== undefined && input.oldestBacklogAgeMs >= 60_000) {
    guidance.push('The oldest spillover backlog has been waiting for over a minute. Review downstream health before the queue ages further.');
  }

  if (guidance.length === 0) {
    guidance.push(`Spillover is configured and currently stable for the ${channelLabel(input.channel).toLowerCase()}.`);
  }

  return guidance;
}

function buildAggregateGuidance(input: {
  spilloverEnabledDestinations: number;
  backloggedDestinations: number;
  replayingDestinations: number;
  totalSpooledItems: number;
  maxUtilizationPct: number;
  oldestBacklogAgeMs?: number;
}): string[] {
  const guidance: string[] = [];

  if (input.spilloverEnabledDestinations === 0) {
    guidance.push('Spillover is not enabled for any active destination, so there is no disk-backed recovery backlog to manage.');
    return guidance;
  }

  if (input.backloggedDestinations === 0 && input.replayingDestinations === 0) {
    guidance.push('Disk spillover is currently clear across all destinations.');
  }
  if (input.backloggedDestinations > 0) {
    guidance.push(`${input.totalSpooledItems} event${input.totalSpooledItems === 1 ? '' : 's'} are currently spooled across ${input.backloggedDestinations} destination${input.backloggedDestinations === 1 ? '' : 's'}.`);
  }
  if (input.replayingDestinations > 0) {
    guidance.push('Recovery is in progress on one or more destinations. Replay counters and oldest backlog age show whether it is catching up.');
  }
  if (input.maxUtilizationPct >= 90) {
    guidance.push('One or more spillover queues are near capacity. Purge only after explicit review; replay is the preferred recovery path when downstreams are healthy again.');
  }
  if (input.oldestBacklogAgeMs !== undefined && input.oldestBacklogAgeMs >= 300_000) {
    guidance.push('The oldest backlog has been waiting for more than five minutes, which usually indicates a prolonged downstream outage or unresolved credential/connectivity issue.');
  }

  return guidance;
}

function resolveAggregateStatus(input: {
  enabledDestinations: number;
  backloggedDestinations: number;
  replayingDestinations: number;
  maxUtilizationPct: number;
}): SpilloverOperationsStatus {
  if (input.enabledDestinations === 0) {
    return 'unconfigured';
  }
  if (input.maxUtilizationPct >= 90) {
    return 'saturated';
  }
  if (input.backloggedDestinations > 0 && input.replayingDestinations > 0) {
    return 'recovering';
  }
  if (input.replayingDestinations > 0) {
    return 'recovering';
  }
  if (input.backloggedDestinations > 0) {
    return 'backlogged';
  }
  return 'idle';
}

function resolveDestinationStatus(spillover: DeliverySpilloverRuntimeState): SpilloverOperationsStatus {
  if (!spillover.enabled) {
    return 'disabled';
  }
  if (spillover.utilizationPct >= 90) {
    return 'saturated';
  }
  if (spillover.replaying) {
    return 'recovering';
  }
  if (spillover.storedItems > 0) {
    return 'backlogged';
  }
  return 'idle';
}

function resolveQueueFullBehavior(delivery: ResolvedDeliveryConfig): QueueFullBehavior {
  if (delivery.queue.overflow === 'block') {
    return 'flush-then-drop';
  }

  return delivery.spillover.enabled ? 'spill-then-drop' : delivery.queue.overflow;
}

function channelLabel(channel: 'default' | 'audit'): string {
  return channel === 'audit' ? 'Audit channel' : 'Default channel';
}

function cloneSpilloverState(spillover: DeliverySpilloverRuntimeState): DeliverySpilloverRuntimeState {
  return {
    ...spillover,
    scope: spillover.scope ? { ...spillover.scope } : undefined,
  };
}

function isHttpOutputRuntimeState(value: unknown): value is HttpOutputRuntimeState {
  return isPlainObject(value)
    && typeof value.id === 'string'
    && isPlainObject(value.spillover);
}

function readSinkDestinationState(value: unknown): HttpOutputRuntimeState | null {
  if (!isHttpOutputRuntimeState(value)) {
    return null;
  }

  return value;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function maxNumber(values: number[]): number {
  return values.reduce((current, value) => Math.max(current, value), 0);
}

function maxDefined(values: Array<number | undefined>): number | undefined {
  const defined = values.filter((value): value is number => value !== undefined);
  return defined.length > 0 ? maxNumber(defined) : undefined;
}
