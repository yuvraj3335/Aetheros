import type {
  DeliveryChannelSummary,
  DeliveryDestinationSummary,
  DeliveryPressureLevel,
  DeliverySummaryHealth,
  LoggingDeliveryHealthSummary,
} from './runtime-health.js';
import type { ResolvedDeliveryConfig } from './http-delivery.js';
import { computeDropRatePct } from './shared.js';

/* ── Health transition tracking ── */

export interface HealthTransition {
  timestamp: string;
  channel: string;
  transport: string;
  destinationId: string;
  sinkId?: string;
  from: DeliverySummaryHealth;
  to: DeliverySummaryHealth;
}

const MAX_TRANSITIONS = 200;

export class HealthTransitionTracker {
  private readonly transitions: HealthTransition[] = [];
  private readonly previousHealth = new Map<string, DeliverySummaryHealth>();

  record(summary: LoggingDeliveryHealthSummary): void {
    const now = new Date().toISOString();
    const activeKeys = new Set<string>();
    for (const channelName of ['default', 'audit'] as const) {
      const channel = summary.channels[channelName];
      if (!channel.enabled) continue;
      for (const transportName of ['http', 'otlp', 'sinks'] as const) {
        const transport = channel.transports[transportName];
        if (!transport.configured) continue;
        for (const dest of transport.destinations) {
          const key = `${channelName}/${transportName}/${dest.id}`;
          activeKeys.add(key);
          const prev = this.previousHealth.get(key);
          if (prev !== undefined && prev !== dest.health) {
            this.transitions.push({
              timestamp: now,
              channel: channelName,
              transport: transportName,
              destinationId: dest.id,
              sinkId: dest.sinkId,
              from: prev,
              to: dest.health,
            });
            if (this.transitions.length > MAX_TRANSITIONS) {
              this.transitions.splice(0, this.transitions.length - MAX_TRANSITIONS);
            }
          }
          this.previousHealth.set(key, dest.health);
        }
      }
    }

    for (const key of [...this.previousHealth.keys()]) {
      if (!activeKeys.has(key)) {
        this.previousHealth.delete(key);
      }
    }
  }

  getTransitions(since?: string): HealthTransition[] {
    if (!since) return [...this.transitions];
    return this.transitions.filter((t) => t.timestamp >= since);
  }

  clear(): void {
    this.transitions.length = 0;
    this.previousHealth.clear();
  }
}

/* ── Structured JSON metrics ── */

export interface MetricEntry {
  name: string;
  type: 'counter' | 'gauge';
  help: string;
  labels: Record<string, string>;
  value: number;
}

export interface DeliveryMetricsSnapshot {
  timestamp: string;
  uptime: number;
  overallHealth: DeliverySummaryHealth;
  overallPressure: DeliveryPressureLevel;
  metrics: MetricEntry[];
  recentTransitions: HealthTransition[];
}

/* ── Sampling metrics types ── */

export interface SamplingCountersSnapshot {
  totalRequests: number;
  sampledResponses: number;
  droppedBySuccessRate: number;
  droppedByErrorRate: number;
  droppedBySlowRate: number;
}

export interface SamplingPolicySnapshot {
  successRate: number;
  errorRate: number;
  slowRequests: { thresholdMs: number; rate: number; level: string };
}

export interface ChannelSamplingSnapshot {
  policy: SamplingPolicySnapshot;
  counters: SamplingCountersSnapshot;
}

export interface SamplingMetricsInput {
  default?: ChannelSamplingSnapshot;
  audit?: ChannelSamplingSnapshot;
}

/* ── Metric extraction from runtime health ── */

export function extractMetrics(
  summary: LoggingDeliveryHealthSummary,
  uptime: number,
  transitions: HealthTransition[],
  sampling?: SamplingMetricsInput,
): DeliveryMetricsSnapshot {
  const metrics: MetricEntry[] = [];

  metrics.push({
    name: 'aetheros_uptime_seconds',
    type: 'gauge',
    help: 'Process uptime in seconds',
    labels: {},
    value: Math.floor(uptime / 1000),
  });

  for (const channelName of ['default', 'audit'] as const) {
    const channel = summary.channels[channelName];
    addChannelMetrics(metrics, channelName, channel);
  }

  addTransitionCounters(metrics, transitions);

  if (sampling) {
    addSamplingMetrics(metrics, sampling);
  }

  return {
    timestamp: new Date().toISOString(),
    uptime,
    overallHealth: summary.overallHealth,
    overallPressure: summary.pressure,
    metrics,
    recentTransitions: transitions,
  };
}

function addChannelMetrics(
  metrics: MetricEntry[],
  channelName: string,
  channel: DeliveryChannelSummary,
): void {
  const chLabels = { channel: channelName };

  metrics.push(
    gauge('aetheros_delivery_channel_enabled', 'Whether the delivery channel is enabled', chLabels, channel.enabled ? 1 : 0),
    gauge('aetheros_delivery_channel_destinations_total', 'Total configured destinations', chLabels, channel.totalDestinations),
    gauge('aetheros_delivery_channel_destinations_active', 'Currently active destinations', chLabels, channel.activeDestinations),
    gauge('aetheros_delivery_channel_destinations_paused', 'Currently paused destinations', chLabels, channel.pausedDestinations),
    gauge('aetheros_delivery_channel_destinations_retrying', 'Destinations in retry state', chLabels, channel.retryingDestinations),
    gauge('aetheros_delivery_channel_destinations_degraded', 'Degraded destinations', chLabels, channel.degradedDestinations),
    gauge('aetheros_delivery_channel_destinations_saturated', 'Saturated destinations', chLabels, channel.saturatedDestinations),
    gauge('aetheros_delivery_channel_queue_depth', 'Total queued events across all destinations', chLabels, channel.totalQueueSize),
    gauge('aetheros_delivery_channel_queue_bytes', 'Total queued bytes across all destinations', chLabels, channel.totalQueuedBytes),
    gauge('aetheros_delivery_channel_spillover_depth', 'Total spooled items across all destinations', chLabels, channel.totalSpooledItems),
    gauge('aetheros_delivery_channel_spillover_bytes', 'Total spooled bytes across all destinations', chLabels, channel.totalSpooledBytes),
    gauge('aetheros_delivery_channel_queue_utilization_pct', 'Maximum queue utilization percentage across destinations', chLabels, channel.maxQueueUtilizationPct),
    gauge('aetheros_delivery_channel_drop_rate_pct', 'Current channel drop rate percentage', chLabels, computeDropRatePct(channel.sentEvents, channel.droppedEvents)),
    gauge('aetheros_delivery_channel_replay_lag_ms', 'Current maximum replay lag in milliseconds across destinations', chLabels, channel.oldestSpooledAgeMs ?? 0),
  );

  counter(metrics, 'aetheros_delivery_channel_accepted_events_total', 'Total events accepted into delivery', chLabels, channel.acceptedEvents);
  counter(metrics, 'aetheros_delivery_channel_sent_events_total', 'Total events successfully sent', chLabels, channel.sentEvents);
  counter(metrics, 'aetheros_delivery_channel_dropped_events_total', 'Total events dropped', chLabels, channel.droppedEvents);
  counter(metrics, 'aetheros_delivery_channel_filtered_events_total', 'Total events filtered by routing', chLabels, channel.filteredEvents);

  if (!channel.enabled) return;

  for (const transportName of ['http', 'otlp', 'sinks'] as const) {
    const transport = channel.transports[transportName];
    if (!transport.configured) continue;
    for (const dest of transport.destinations) {
      addDestinationMetrics(metrics, channelName, transportName, dest);
    }
  }
}

function addDestinationMetrics(
  metrics: MetricEntry[],
  channel: string,
  transport: string,
  dest: DeliveryDestinationSummary,
): void {
  const labels: Record<string, string> = {
    channel,
    transport,
    destination: dest.id,
  };
  if (dest.sinkId) labels.sink_id = dest.sinkId;

  // Counters
  counter(metrics, 'aetheros_delivery_accepted_events_total', 'Events accepted into destination queue', labels, dest.acceptedEvents);
  counter(metrics, 'aetheros_delivery_sent_events_total', 'Events successfully sent', labels, dest.sentEvents);
  counter(metrics, 'aetheros_delivery_dropped_events_total', 'Events dropped (overflow, queue full)', labels, dest.droppedEvents);
  counter(metrics, 'aetheros_delivery_filtered_events_total', 'Events filtered by routing rules', labels, dest.filteredEvents);

  // Gauges
  metrics.push(
    gauge('aetheros_delivery_queue_depth', 'Current queue depth', labels, dest.queueSize),
    gauge('aetheros_delivery_queue_bytes', 'Current queued bytes', labels, dest.queuedBytes),
    gauge('aetheros_delivery_queue_utilization_pct', 'Queue utilization percentage', labels, dest.queueUtilizationPct),
    gauge('aetheros_delivery_consecutive_failures', 'Current consecutive failure count', labels, dest.consecutiveFailures),
    gauge('aetheros_delivery_drop_rate_pct', 'Current destination drop rate percentage', labels, computeDropRatePct(dest.sentEvents, dest.droppedEvents)),
    gauge('aetheros_delivery_replay_lag_ms', 'Current replay lag in milliseconds for persisted spillover', labels, dest.oldestSpooledAgeMs ?? 0),
  );

  // Spillover gauges
  metrics.push(
    gauge('aetheros_delivery_spillover_enabled', 'Whether spillover is enabled for this destination', labels, dest.spilloverEnabled ? 1 : 0),
    gauge('aetheros_delivery_spillover_depth', 'Current spillover spool depth', labels, dest.spooledItems),
    gauge('aetheros_delivery_spillover_bytes', 'Current spooled bytes', labels, dest.spooledBytes),
    gauge('aetheros_delivery_spillover_utilization_pct', 'Spillover utilization percentage', labels, dest.spilloverUtilizationPct),
  );

  // Health and pressure as labeled gauges (1 for current state, 0 for others)
  for (const state of HEALTH_STATES) {
    metrics.push(
      gauge('aetheros_delivery_health', 'Destination health state (1 = current)', { ...labels, state }, dest.health === state ? 1 : 0),
    );
  }
  for (const level of PRESSURE_LEVELS) {
    metrics.push(
      gauge('aetheros_delivery_pressure', 'Destination pressure level (1 = current)', { ...labels, level }, dest.pressure === level ? 1 : 0),
    );
  }
}

function addTransitionCounters(
  metrics: MetricEntry[],
  transitions: HealthTransition[],
): void {
  const counts = new Map<string, { labels: Record<string, string>; count: number }>();

  for (const t of transitions) {
    const key = `${t.channel}/${t.transport}/${t.destinationId}/${t.from}/${t.to}`;
    const existing = counts.get(key);
    if (existing) {
      existing.count++;
    } else {
      const labels: Record<string, string> = {
        channel: t.channel,
        transport: t.transport,
        destination: t.destinationId,
        from: t.from,
        to: t.to,
      };
      if (t.sinkId) labels.sink_id = t.sinkId;
      counts.set(key, { labels, count: 1 });
    }
  }

  for (const { labels, count } of counts.values()) {
    counter(metrics, 'aetheros_delivery_health_transitions_total', 'Health state transitions', labels, count);
  }
}

/* ── Prometheus text format ── */

export function toPrometheusText(snapshot: DeliveryMetricsSnapshot): string {
  const lines: string[] = [];
  const seen = new Set<string>();

  for (const m of snapshot.metrics) {
    if (!seen.has(m.name)) {
      seen.add(m.name);
      lines.push(`# HELP ${m.name} ${m.help}`);
      lines.push(`# TYPE ${m.name} ${m.type}`);
    }
    const labelStr = formatLabels(m.labels);
    lines.push(`${m.name}${labelStr} ${m.value}`);
  }

  lines.push('');
  return lines.join('\n');
}

function formatLabels(labels: Record<string, string>): string {
  const entries = Object.entries(labels);
  if (entries.length === 0) return '';
  const parts = entries.map(([k, v]) => `${k}="${escapeLabel(v)}"`);
  return `{${parts.join(',')}}`;
}

function escapeLabel(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

/* ── Alert rule recommendations ── */

export interface AlertRecommendation {
  name: string;
  severity: 'warning' | 'critical';
  metric: string;
  condition: string;
  description: string;
  promqlExample: string;
}

export function getAlertRecommendations(policy?: ResolvedDeliveryConfig['thresholds']): AlertRecommendation[] {
  const effectivePolicy = policy ?? defaultAlertPolicy();
  return [
    {
      name: 'DeliveryQueueSaturated',
      severity: 'critical',
      metric: 'aetheros_delivery_queue_utilization_pct',
      condition: `>= ${effectivePolicy.queueDepthPct.critical} for 5m`,
      description: 'Destination queue is near capacity. Events may be dropped or spilled to disk.',
      promqlExample: `aetheros_delivery_queue_utilization_pct >= ${effectivePolicy.queueDepthPct.critical}`,
    },
    {
      name: 'DeliveryQueueElevated',
      severity: 'warning',
      metric: 'aetheros_delivery_queue_utilization_pct',
      condition: `>= ${effectivePolicy.queueDepthPct.warning} for 10m`,
      description: 'Destination queue is building up. Downstream may be slow or experiencing intermittent failures.',
      promqlExample: `aetheros_delivery_queue_utilization_pct >= ${effectivePolicy.queueDepthPct.warning}`,
    },
    {
      name: 'DeliveryDropsIncreasing',
      severity: 'critical',
      metric: 'aetheros_delivery_drop_rate_pct',
      condition: `>= ${effectivePolicy.dropRatePct.critical} after ${effectivePolicy.dropRatePct.minEvents} events`,
      description: 'Events are being dropped. Check destination health and queue/spillover capacity.',
      promqlExample: `aetheros_delivery_drop_rate_pct >= ${effectivePolicy.dropRatePct.critical}`,
    },
    {
      name: 'DeliverySpilloverActive',
      severity: 'warning',
      metric: 'aetheros_delivery_spillover_utilization_pct',
      condition: `>= ${effectivePolicy.spilloverDepthPct.warning} for 5m`,
      description: 'Events are spilling to disk. Downstream destination is under sustained pressure or degraded.',
      promqlExample: `aetheros_delivery_spillover_utilization_pct >= ${effectivePolicy.spilloverDepthPct.warning}`,
    },
    {
      name: 'DeliverySpilloverSaturated',
      severity: 'critical',
      metric: 'aetheros_delivery_spillover_utilization_pct',
      condition: `>= ${effectivePolicy.spilloverDepthPct.critical} for 5m`,
      description: 'Spillover disk spool is near capacity. Further spills will be rejected and events dropped.',
      promqlExample: `aetheros_delivery_spillover_utilization_pct >= ${effectivePolicy.spilloverDepthPct.critical}`,
    },
    {
      name: 'DeliveryDestinationDegraded',
      severity: 'critical',
      metric: 'aetheros_delivery_channel_destinations_degraded',
      condition: `>= ${effectivePolicy.degradedDestinations.critical} for 5m`,
      description: 'One or more destinations have been degraded for an extended period and need operator intervention.',
      promqlExample: `aetheros_delivery_channel_destinations_degraded >= ${effectivePolicy.degradedDestinations.critical}`,
    },
    {
      name: 'DeliveryConsecutiveFailures',
      severity: 'warning',
      metric: 'aetheros_delivery_consecutive_failures',
      condition: `>= ${effectivePolicy.consecutiveFailures.warning}`,
      description: 'A destination has multiple consecutive delivery failures. It will enter retry/degraded state soon.',
      promqlExample: `aetheros_delivery_consecutive_failures >= ${effectivePolicy.consecutiveFailures.warning}`,
    },
    {
      name: 'DeliveryReplayLagHigh',
      severity: 'warning',
      metric: 'aetheros_delivery_replay_lag_ms',
      condition: `>= ${effectivePolicy.replayLagMs.warning}`,
      description: 'Persisted spillover backlog is aging and replay is falling behind.',
      promqlExample: `aetheros_delivery_replay_lag_ms >= ${effectivePolicy.replayLagMs.warning}`,
    },
    {
      name: 'DeliveryHealthTransitionSpike',
      severity: 'warning',
      metric: 'aetheros_delivery_health_transitions_total',
      condition: 'rate > 1/min for 10m',
      description: 'Destination health is flapping between states. The downstream endpoint may be unstable.',
      promqlExample: 'rate(aetheros_delivery_health_transitions_total[10m]) > 0.016',
    },
    {
      name: 'SamplingDropRateHigh',
      severity: 'warning',
      metric: 'aetheros_sampling_sampled_responses',
      condition: 'sampled / total < 0.5 for 10m',
      description: 'More than half of responses are being dropped by sampling. Review sampling rates if this is unexpected.',
      promqlExample: 'aetheros_sampling_sampled_responses / aetheros_sampling_total_requests < 0.5',
    },
    {
      name: 'SamplingErrorDrops',
      severity: 'critical',
      metric: 'aetheros_sampling_dropped_by_error_rate',
      condition: 'rate > 0 for 5m',
      description: 'Error responses are being dropped by sampling. Consider setting errorRate to 1.0 for full error visibility.',
      promqlExample: 'rate(aetheros_sampling_dropped_by_error_rate[5m]) > 0',
    },
  ];
}

/* ── Sampling metrics ── */

function addSamplingMetrics(metrics: MetricEntry[], sampling: SamplingMetricsInput): void {
  for (const channelName of ['default', 'audit'] as const) {
    const ch = sampling[channelName];
    if (!ch) continue;
    const labels = { channel: channelName };

    // Policy gauges
    metrics.push(
      gauge('aetheros_sampling_success_rate', 'Configured success sampling rate', labels, ch.policy.successRate),
      gauge('aetheros_sampling_error_rate', 'Configured error sampling rate', labels, ch.policy.errorRate),
      gauge('aetheros_sampling_slow_rate', 'Configured slow-request sampling rate', labels, ch.policy.slowRequests.rate),
      gauge('aetheros_sampling_slow_threshold_ms', 'Slow-request threshold in milliseconds', labels, ch.policy.slowRequests.thresholdMs),
    );

    // Counters
    counter(metrics, 'aetheros_sampling_total_requests', 'Total requests evaluated for sampling', labels, ch.counters.totalRequests);
    counter(metrics, 'aetheros_sampling_sampled_responses', 'Responses that passed sampling', labels, ch.counters.sampledResponses);
    counter(metrics, 'aetheros_sampling_dropped_by_success_rate', 'Responses dropped by success-rate sampling', labels, ch.counters.droppedBySuccessRate);
    counter(metrics, 'aetheros_sampling_dropped_by_error_rate', 'Responses dropped by error-rate sampling', labels, ch.counters.droppedByErrorRate);
    counter(metrics, 'aetheros_sampling_dropped_by_slow_rate', 'Responses dropped by slow-request sampling', labels, ch.counters.droppedBySlowRate);
  }
}

/* ── helpers ── */

const HEALTH_STATES: DeliverySummaryHealth[] = ['healthy', 'retrying', 'degraded', 'paused'];
const PRESSURE_LEVELS: DeliveryPressureLevel[] = ['idle', 'nominal', 'elevated', 'saturated'];

function gauge(name: string, help: string, labels: Record<string, string>, value: number): MetricEntry {
  return { name, type: 'gauge', help, labels, value };
}

function counter(metrics: MetricEntry[], name: string, help: string, labels: Record<string, string>, value: number): void {
  metrics.push({ name, type: 'counter', help, labels, value });
}

function defaultAlertPolicy(): ResolvedDeliveryConfig['thresholds'] {
  return {
    queueDepthPct: { warning: 50, critical: 90 },
    spilloverDepthPct: { warning: 1, critical: 10 },
    consecutiveFailures: { warning: 3, critical: 5 },
    dropRatePct: { warning: 1, critical: 5, minEvents: 100 },
    replayLagMs: { warning: 300_000, critical: 1_800_000 },
    degradedDestinations: { warning: 1, critical: 2 },
  };
}
