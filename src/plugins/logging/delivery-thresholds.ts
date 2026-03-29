import type { ResolvedDeliveryConfig } from './http-delivery.js';
import type {
  DeliveryChannelSummary,
  DeliveryDestinationSummary,
  LoggingDeliveryHealthSummary,
} from './runtime-health.js';

export type DeliveryThresholdStatus = 'healthy' | 'warning' | 'critical';
export type DeliveryThresholdSeverity = Exclude<DeliveryThresholdStatus, 'healthy'>;
export type DeliveryThresholdMetric =
  | 'queueDepthPct'
  | 'spilloverDepthPct'
  | 'consecutiveFailures'
  | 'dropRatePct'
  | 'replayLagMs'
  | 'degradedDestinations';

export interface DeliveryTransitionSample {
  timestamp: string;
  channel: string;
  transport: string;
  destinationId: string;
}

export interface DeliveryThresholdAlert {
  id: string;
  metric: DeliveryThresholdMetric;
  severity: DeliveryThresholdSeverity;
  scope: 'destination' | 'channel';
  channel: 'default' | 'audit';
  transport?: DeliveryDestinationSummary['transport'];
  destinationId?: string;
  sinkId?: string;
  label: string;
  unit: 'pct' | 'count' | 'ms';
  current: number;
  threshold: number;
  message: string;
  guidance: string;
}

export interface DeliveryThresholdChannelState {
  observed: boolean;
  status: DeliveryThresholdStatus;
  activeAlerts: number;
  warningAlerts: number;
  criticalAlerts: number;
  guidance: string[];
  alerts: DeliveryThresholdAlert[];
}

export interface DeliveryThresholdPolicyView {
  channels: {
    default: ResolvedDeliveryConfig['thresholds'];
    audit: ResolvedDeliveryConfig['thresholds'];
  };
  auditOverridesConfigured: boolean;
}

export interface DeliveryThresholdSummary {
  observed: boolean;
  status: DeliveryThresholdStatus;
  activeAlerts: number;
  warningAlerts: number;
  criticalAlerts: number;
  noisy: boolean;
  noisyTransitions: number;
  guidance: string[];
}

export interface DeliveryThresholdEvaluation {
  policy: DeliveryThresholdPolicyView;
  summary: DeliveryThresholdSummary;
  channels: {
    default: DeliveryThresholdChannelState;
    audit: DeliveryThresholdChannelState;
  };
  alerts: DeliveryThresholdAlert[];
}

export function evaluateDeliveryThresholds(input: {
  deliveryHealth: LoggingDeliveryHealthSummary;
  defaultPolicy: ResolvedDeliveryConfig;
  auditPolicy: ResolvedDeliveryConfig;
  auditOverridesConfigured?: boolean;
  transitions?: DeliveryTransitionSample[];
}): DeliveryThresholdEvaluation {
  const defaultChannel = evaluateChannel('default', input.deliveryHealth.channels.default, input.defaultPolicy.thresholds);
  const auditChannel = evaluateChannel('audit', input.deliveryHealth.channels.audit, input.auditPolicy.thresholds);
  const alerts = [...defaultChannel.alerts, ...auditChannel.alerts];
  const noisyTransitions = countRecentTransitions(input.transitions);
  const observed = defaultChannel.observed || auditChannel.observed;
  const summaryStatus = maxStatus([defaultChannel.status, auditChannel.status]);
  const noisy = noisyTransitions >= 4;

  const guidance = dedupeStrings([
    ...defaultChannel.guidance,
    ...auditChannel.guidance,
    ...buildSummaryGuidance({
      observed,
      alerts,
      noisy,
      noisyTransitions,
    }),
  ]).slice(0, 6);

  return {
    policy: {
      channels: {
        default: cloneThresholdPolicy(input.defaultPolicy.thresholds),
        audit: cloneThresholdPolicy(input.auditPolicy.thresholds),
      },
      auditOverridesConfigured: input.auditOverridesConfigured === true,
    },
    summary: {
      observed,
      status: summaryStatus,
      activeAlerts: alerts.length,
      warningAlerts: alerts.filter((alert) => alert.severity === 'warning').length,
      criticalAlerts: alerts.filter((alert) => alert.severity === 'critical').length,
      noisy,
      noisyTransitions,
      guidance: guidance.length > 0 ? guidance : ['No delivery thresholds are currently breached.'],
    },
    channels: {
      default: summarizeChannelState(defaultChannel),
      audit: summarizeChannelState(auditChannel),
    },
    alerts,
  };
}

function evaluateChannel(
  channel: 'default' | 'audit',
  summary: DeliveryChannelSummary,
  policy: ResolvedDeliveryConfig['thresholds'],
): DeliveryThresholdChannelState {
  if (!summary.enabled || summary.totalDestinations === 0) {
    return {
      observed: false,
      status: 'healthy',
      activeAlerts: 0,
      warningAlerts: 0,
      criticalAlerts: 0,
      guidance: [],
      alerts: [],
    };
  }

  const alerts = collectDestinationAlerts(channel, summary, policy);
  const degradedSeverity = resolveSeverity(
    summary.degradedDestinations,
    policy.degradedDestinations.warning,
    policy.degradedDestinations.critical,
  );

  if (degradedSeverity) {
    alerts.push(buildAlert({
      id: `${channel}-degraded-destinations`,
      metric: 'degradedDestinations',
      severity: degradedSeverity,
      scope: 'channel',
      channel,
      label: `${titleCase(channel)} degraded destinations`,
      unit: 'count',
      current: summary.degradedDestinations,
      threshold: policy.degradedDestinations[degradedSeverity],
      message: `${titleCase(channel)} has ${summary.degradedDestinations} degraded destination(s), breaching the configured ${degradedSeverity} threshold.`,
      guidance: 'One or more destinations are degraded. Use the delivery test action or preflight checks to confirm endpoint reachability, credentials, and TLS posture before traffic piles up.',
    }));
  }

  return {
    observed: true,
    status: maxStatus(alerts.map((alert) => alert.severity)),
    activeAlerts: alerts.length,
    warningAlerts: alerts.filter((alert) => alert.severity === 'warning').length,
    criticalAlerts: alerts.filter((alert) => alert.severity === 'critical').length,
    guidance: dedupeStrings(alerts.map((alert) => alert.guidance)).slice(0, 4),
    alerts,
  };
}

function collectDestinationAlerts(
  channel: 'default' | 'audit',
  summary: DeliveryChannelSummary,
  policy: ResolvedDeliveryConfig['thresholds'],
): DeliveryThresholdAlert[] {
  const alerts: DeliveryThresholdAlert[] = [];

  for (const transport of ['http', 'otlp', 'sinks'] as const) {
    const transportSummary = summary.transports[transport];
    for (const destination of transportSummary.destinations) {
      const destinationLabel = buildDestinationLabel(channel, destination);
      const queueSeverity = resolveSeverity(
        destination.queueUtilizationPct,
        policy.queueDepthPct.warning,
        policy.queueDepthPct.critical,
      );
      if (queueSeverity) {
        alerts.push(buildAlert({
          id: `${channel}-${transport}-${destination.id}-queue-depth`,
          metric: 'queueDepthPct',
          severity: queueSeverity,
          scope: 'destination',
          channel,
          transport,
          destinationId: destination.id,
          sinkId: destination.sinkId,
          label: destinationLabel,
          unit: 'pct',
          current: roundMetric(destination.queueUtilizationPct),
          threshold: policy.queueDepthPct[queueSeverity],
          message: `${destinationLabel} queue depth is ${roundMetric(destination.queueUtilizationPct)}% of capacity, breaching the configured ${queueSeverity} threshold.`,
          guidance: 'Queue pressure is above the configured posture. Check downstream latency, flush cadence, and queue sizing before requests start shedding logs.',
        }));
      }

      const spilloverSeverity = resolveSeverity(
        destination.spilloverUtilizationPct,
        policy.spilloverDepthPct.warning,
        policy.spilloverDepthPct.critical,
      );
      if (destination.spilloverEnabled && spilloverSeverity) {
        alerts.push(buildAlert({
          id: `${channel}-${transport}-${destination.id}-spillover-depth`,
          metric: 'spilloverDepthPct',
          severity: spilloverSeverity,
          scope: 'destination',
          channel,
          transport,
          destinationId: destination.id,
          sinkId: destination.sinkId,
          label: destinationLabel,
          unit: 'pct',
          current: roundMetric(destination.spilloverUtilizationPct),
          threshold: policy.spilloverDepthPct[spilloverSeverity],
          message: `${destinationLabel} spillover is ${roundMetric(destination.spilloverUtilizationPct)}% full, breaching the configured ${spilloverSeverity} threshold.`,
          guidance: 'Spillover is building. Open Spillover Ops, stabilize the destination, and confirm you still have retention headroom before replaying or purging backlog.',
        }));
      }

      const failureSeverity = resolveSeverity(
        destination.consecutiveFailures,
        policy.consecutiveFailures.warning,
        policy.consecutiveFailures.critical,
      );
      if (failureSeverity) {
        alerts.push(buildAlert({
          id: `${channel}-${transport}-${destination.id}-consecutive-failures`,
          metric: 'consecutiveFailures',
          severity: failureSeverity,
          scope: 'destination',
          channel,
          transport,
          destinationId: destination.id,
          sinkId: destination.sinkId,
          label: destinationLabel,
          unit: 'count',
          current: destination.consecutiveFailures,
          threshold: policy.consecutiveFailures[failureSeverity],
          message: `${destinationLabel} has ${destination.consecutiveFailures} consecutive delivery failures, breaching the configured ${failureSeverity} threshold.`,
          guidance: 'Repeated failures usually point to downstream instability. Use the test action or preflight checks to verify URL, auth, and TLS posture before the destination degrades further.',
        }));
      }

      const totalOutcomeEvents = destination.sentEvents + destination.droppedEvents;
      const dropRatePct = computeDropRatePct(destination.sentEvents, destination.droppedEvents);
      const dropSeverity = totalOutcomeEvents >= policy.dropRatePct.minEvents
        ? resolveSeverity(dropRatePct, policy.dropRatePct.warning, policy.dropRatePct.critical)
        : undefined;
      if (dropSeverity) {
        alerts.push(buildAlert({
          id: `${channel}-${transport}-${destination.id}-drop-rate`,
          metric: 'dropRatePct',
          severity: dropSeverity,
          scope: 'destination',
          channel,
          transport,
          destinationId: destination.id,
          sinkId: destination.sinkId,
          label: destinationLabel,
          unit: 'pct',
          current: roundMetric(dropRatePct),
          threshold: policy.dropRatePct[dropSeverity],
          message: `${destinationLabel} drop rate is ${roundMetric(dropRatePct)}% after ${totalOutcomeEvents} processed events, breaching the configured ${dropSeverity} threshold.`,
          guidance: 'PlugCore is dropping logs under current pressure. Review overflow handling, spillover retention, and downstream health before you lose more visibility.',
        }));
      }

      const replayLagMs = destination.oldestSpooledAgeMs;
      const replaySeverity = replayLagMs !== undefined && destination.spooledItems > 0
        ? resolveSeverity(replayLagMs, policy.replayLagMs.warning, policy.replayLagMs.critical)
        : undefined;
      if (replaySeverity && replayLagMs !== undefined) {
        alerts.push(buildAlert({
          id: `${channel}-${transport}-${destination.id}-replay-lag`,
          metric: 'replayLagMs',
          severity: replaySeverity,
          scope: 'destination',
          channel,
          transport,
          destinationId: destination.id,
          sinkId: destination.sinkId,
          label: destinationLabel,
          unit: 'ms',
          current: replayLagMs,
          threshold: policy.replayLagMs[replaySeverity],
          message: `${destinationLabel} replay lag is ${formatDurationMs(replayLagMs)}, breaching the configured ${replaySeverity} threshold.`,
          guidance: 'Replay lag is growing. Fix the destination first, then replay or purge persisted spillover once the backlog can drain safely.',
        }));
      }
    }
  }

  return alerts;
}

function summarizeChannelState(state: DeliveryThresholdChannelState): DeliveryThresholdChannelState {
  return {
    ...state,
    guidance: state.guidance.length > 0
      ? state.guidance
      : state.observed
        ? ['No delivery thresholds are currently breached in this channel.']
        : [],
    alerts: [...state.alerts],
  };
}

function buildAlert(input: DeliveryThresholdAlert): DeliveryThresholdAlert {
  return {
    ...input,
    current: input.unit === 'pct' ? roundMetric(input.current) : input.current,
    threshold: input.unit === 'pct' ? roundMetric(input.threshold) : input.threshold,
  };
}

function cloneThresholdPolicy(policy: ResolvedDeliveryConfig['thresholds']): ResolvedDeliveryConfig['thresholds'] {
  return {
    queueDepthPct: { ...policy.queueDepthPct },
    spilloverDepthPct: { ...policy.spilloverDepthPct },
    consecutiveFailures: { ...policy.consecutiveFailures },
    dropRatePct: { ...policy.dropRatePct },
    replayLagMs: { ...policy.replayLagMs },
    degradedDestinations: { ...policy.degradedDestinations },
  };
}

function resolveSeverity(
  current: number,
  warning: number,
  critical: number,
): DeliveryThresholdSeverity | undefined {
  if (current >= critical) {
    return 'critical';
  }

  if (current >= warning) {
    return 'warning';
  }

  return undefined;
}

function maxStatus(statuses: Array<DeliveryThresholdStatus | DeliveryThresholdSeverity>): DeliveryThresholdStatus {
  if (statuses.includes('critical')) {
    return 'critical';
  }

  if (statuses.includes('warning')) {
    return 'warning';
  }

  return 'healthy';
}

function computeDropRatePct(sentEvents: number, droppedEvents: number): number {
  const total = sentEvents + droppedEvents;
  if (total <= 0) {
    return 0;
  }

  return roundMetric((droppedEvents / total) * 100);
}

function countRecentTransitions(transitions: DeliveryTransitionSample[] | undefined): number {
  if (!transitions || transitions.length === 0) {
    return 0;
  }

  const cutoff = Date.now() - (15 * 60 * 1000);
  return transitions.filter((transition) => {
    const parsed = Date.parse(transition.timestamp);
    return Number.isFinite(parsed) && parsed >= cutoff;
  }).length;
}

function buildSummaryGuidance(input: {
  observed: boolean;
  alerts: DeliveryThresholdAlert[];
  noisy: boolean;
  noisyTransitions: number;
}): string[] {
  if (!input.observed) {
    return ['No remote delivery destinations are currently configured, so threshold posture is waiting on live traffic.'];
  }

  const guidance: string[] = [];
  if (input.alerts.length === 0) {
    guidance.push('No delivery thresholds are currently breached.');
  }
  if (input.noisy) {
    guidance.push(`Delivery health changed ${input.noisyTransitions} times in the last 15 minutes. Review downstream stability or widen overly-chatty thresholds if the current posture is too noisy for operators.`);
  }
  return guidance;
}

function buildDestinationLabel(
  channel: 'default' | 'audit',
  destination: DeliveryDestinationSummary,
): string {
  const parts = [`${titleCase(channel)} ${destination.transport.toUpperCase()} ${destination.id}`];
  if (destination.sinkId) {
    parts.push(`sink ${destination.sinkId}`);
  }
  return parts.join(' / ');
}

function formatDurationMs(value: number): string {
  if (value < 1000) {
    return `${Math.round(value)}ms`;
  }
  if (value < 60_000) {
    return `${roundMetric(value / 1000)}s`;
  }
  if (value < 3_600_000) {
    return `${roundMetric(value / 60_000)}m`;
  }
  return `${roundMetric(value / 3_600_000)}h`;
}

function roundMetric(value: number): number {
  return Math.round(value * 10) / 10;
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function dedupeStrings(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
