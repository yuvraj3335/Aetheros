import { describe, expect, it, beforeEach } from 'vitest';
import {
  type SamplingMetricsInput,
  HealthTransitionTracker,
  extractMetrics,
  toPrometheusText,
  getAlertRecommendations,
} from '../../../../src/plugins/logging/delivery-metrics.js';
import type { LoggingDeliveryHealthSummary, DeliveryChannelSummary, DeliveryTransportSummary, DeliveryDestinationSummary } from '../../../../src/plugins/logging/runtime-health.js';

function makeDestination(overrides?: Partial<DeliveryDestinationSummary>): DeliveryDestinationSummary {
  return {
    id: 'dest-1',
    transport: 'http',
    health: 'healthy',
    pressure: 'nominal',
    queueSize: 10,
    queuedBytes: 2048,
    queueUtilizationPct: 5.0,
    oldestQueuedAgeMs: 500,
    spilloverEnabled: true,
    spooledItems: 2,
    spooledBytes: 512,
    spilloverUtilizationPct: 1.0,
    acceptedEvents: 100,
    sentEvents: 90,
    droppedEvents: 3,
    filteredEvents: 7,
    consecutiveFailures: 0,
    lastSuccessAt: '2026-03-28T10:00:00Z',
    ...overrides,
  };
}

function makeTransportSummary(destinations: DeliveryDestinationSummary[] = []): DeliveryTransportSummary {
  return {
    configured: destinations.length > 0,
    overallHealth: destinations.length > 0 ? 'healthy' : 'unconfigured',
    pressure: 'nominal',
    pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'spill-then-drop' },
    destinationCount: destinations.length,
    activeDestinations: destinations.length,
    pausedDestinations: 0,
    retryingDestinations: 0,
    degradedDestinations: 0,
    saturatedDestinations: 0,
    queuedDestinations: destinations.filter((d) => d.queueSize > 0).length,
    totalQueueSize: destinations.reduce((s, d) => s + d.queueSize, 0),
    totalQueuedBytes: destinations.reduce((s, d) => s + d.queuedBytes, 0),
    totalSpooledItems: destinations.reduce((s, d) => s + d.spooledItems, 0),
    totalSpooledBytes: destinations.reduce((s, d) => s + d.spooledBytes, 0),
    acceptedEvents: destinations.reduce((s, d) => s + d.acceptedEvents, 0),
    sentEvents: destinations.reduce((s, d) => s + d.sentEvents, 0),
    droppedEvents: destinations.reduce((s, d) => s + d.droppedEvents, 0),
    filteredEvents: destinations.reduce((s, d) => s + d.filteredEvents, 0),
    maxQueueUtilizationPct: Math.max(0, ...destinations.map((d) => d.queueUtilizationPct)),
    oldestQueuedAgeMs: undefined,
    destinations,
  };
}

function makeChannelSummary(httpDests: DeliveryDestinationSummary[] = []): DeliveryChannelSummary {
  const http = makeTransportSummary(httpDests);
  const otlp = makeTransportSummary();
  const sinks = makeTransportSummary();
  return {
    enabled: true,
    overallHealth: http.overallHealth,
    pressure: http.pressure,
    pressurePolicy: http.pressurePolicy,
    totalDestinations: http.destinationCount,
    activeDestinations: http.activeDestinations,
    pausedDestinations: 0,
    retryingDestinations: 0,
    degradedDestinations: 0,
    saturatedDestinations: 0,
    queuedDestinations: http.queuedDestinations,
    totalQueueSize: http.totalQueueSize,
    totalQueuedBytes: http.totalQueuedBytes,
    totalSpooledItems: http.totalSpooledItems,
    totalSpooledBytes: http.totalSpooledBytes,
    acceptedEvents: http.acceptedEvents,
    sentEvents: http.sentEvents,
    droppedEvents: http.droppedEvents,
    filteredEvents: http.filteredEvents,
    maxQueueUtilizationPct: http.maxQueueUtilizationPct,
    oldestQueuedAgeMs: http.oldestQueuedAgeMs,
    transports: { http, otlp, sinks },
  };
}

function makeHealthSummary(httpDests: DeliveryDestinationSummary[] = [makeDestination()]): LoggingDeliveryHealthSummary {
  const disabled: DeliveryChannelSummary = {
    ...makeChannelSummary(),
    enabled: false,
    overallHealth: 'disabled',
    pressure: 'idle',
  };
  return {
    overallHealth: 'healthy',
    pressure: 'nominal',
    channels: {
      default: makeChannelSummary(httpDests),
      audit: disabled,
    },
  };
}

describe('delivery-metrics', () => {
  describe('extractMetrics', () => {
    it('produces metrics for a single destination', () => {
      const snapshot = extractMetrics(makeHealthSummary(), 60000, []);

      expect(snapshot.overallHealth).toBe('healthy');
      expect(snapshot.overallPressure).toBe('nominal');
      expect(snapshot.uptime).toBe(60000);
      expect(snapshot.metrics.length).toBeGreaterThan(0);

      const uptime = snapshot.metrics.find((m) => m.name === 'aetheros_uptime_seconds');
      expect(uptime).toBeDefined();
      expect(uptime!.value).toBe(60);
      expect(uptime!.type).toBe('gauge');

      const sent = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_sent_events_total' && m.labels.destination === 'dest-1',
      );
      expect(sent).toBeDefined();
      expect(sent!.value).toBe(90);
      expect(sent!.type).toBe('counter');

      const dropped = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_dropped_events_total' && m.labels.destination === 'dest-1',
      );
      expect(dropped!.value).toBe(3);

      const queueDepth = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_queue_depth' && m.labels.destination === 'dest-1',
      );
      expect(queueDepth!.value).toBe(10);

      const spillDepth = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_spillover_depth' && m.labels.destination === 'dest-1',
      );
      expect(spillDepth!.value).toBe(2);

      const dropRate = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_drop_rate_pct' && m.labels.destination === 'dest-1',
      );
      expect(dropRate).toBeDefined();
      expect(dropRate!.value).toBe(3.2);

      const replayLag = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_replay_lag_ms' && m.labels.destination === 'dest-1',
      );
      expect(replayLag).toBeDefined();
      expect(replayLag!.value).toBe(0);

      // Health state gauge
      const healthyGauge = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_health' && m.labels.destination === 'dest-1' && m.labels.state === 'healthy',
      );
      expect(healthyGauge!.value).toBe(1);

      const degradedGauge = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_health' && m.labels.destination === 'dest-1' && m.labels.state === 'degraded',
      );
      expect(degradedGauge!.value).toBe(0);
    });

    it('includes channel-level aggregate metrics', () => {
      const snapshot = extractMetrics(makeHealthSummary(), 1000, []);

      const chSent = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_channel_sent_events_total' && m.labels.channel === 'default',
      );
      expect(chSent).toBeDefined();
      expect(chSent!.value).toBe(90);

      const chDropRate = snapshot.metrics.find(
        (m) => m.name === 'aetheros_delivery_channel_drop_rate_pct' && m.labels.channel === 'default',
      );
      expect(chDropRate).toBeDefined();
      expect(chDropRate!.value).toBe(3.2);
    });

    it('includes transition counters when transitions are provided', () => {
      const transitions = [
        { timestamp: '2026-03-28T10:00:00Z', channel: 'default', transport: 'http', destinationId: 'dest-1', from: 'healthy' as const, to: 'retrying' as const },
        { timestamp: '2026-03-28T10:01:00Z', channel: 'default', transport: 'http', destinationId: 'dest-1', from: 'retrying' as const, to: 'degraded' as const },
      ];
      const snapshot = extractMetrics(makeHealthSummary(), 1000, transitions);

      const tc = snapshot.metrics.filter((m) => m.name === 'aetheros_delivery_health_transitions_total');
      expect(tc.length).toBe(2);
      expect(tc.find((m) => m.labels.from === 'healthy' && m.labels.to === 'retrying')!.value).toBe(1);
    });

    it('handles multiple destinations across transports', () => {
      const dest1 = makeDestination({ id: 'd1', sentEvents: 50 });
      const dest2 = makeDestination({ id: 'd2', sentEvents: 40, transport: 'http' });
      const snapshot = extractMetrics(makeHealthSummary([dest1, dest2]), 5000, []);

      const sentMetrics = snapshot.metrics.filter((m) => m.name === 'aetheros_delivery_sent_events_total');
      expect(sentMetrics.length).toBe(2);
      expect(sentMetrics.map((m) => m.value).sort()).toEqual([40, 50]);
    });
  });

  describe('toPrometheusText', () => {
    it('produces valid Prometheus text format', () => {
      const snapshot = extractMetrics(makeHealthSummary(), 60000, []);
      const text = toPrometheusText(snapshot);

      expect(text).toContain('# HELP aetheros_uptime_seconds Process uptime in seconds');
      expect(text).toContain('# TYPE aetheros_uptime_seconds gauge');
      expect(text).toContain('aetheros_uptime_seconds 60');
      expect(text).toContain('aetheros_delivery_sent_events_total{channel="default",transport="http",destination="dest-1"} 90');
      expect(text).toContain('aetheros_delivery_health{channel="default",transport="http",destination="dest-1",state="healthy"} 1');
    });

    it('escapes label values correctly', () => {
      const dest = makeDestination({ id: 'dest "special\\name' });
      const snapshot = extractMetrics(makeHealthSummary([dest]), 1000, []);
      const text = toPrometheusText(snapshot);

      expect(text).toContain('dest \\"special\\\\name');
    });

    it('does not duplicate HELP/TYPE blocks for the same metric name', () => {
      const dest1 = makeDestination({ id: 'd1' });
      const dest2 = makeDestination({ id: 'd2' });
      const snapshot = extractMetrics(makeHealthSummary([dest1, dest2]), 1000, []);
      const text = toPrometheusText(snapshot);

      const helpCount = (text.match(/# HELP aetheros_delivery_sent_events_total/g) ?? []).length;
      expect(helpCount).toBe(1);
    });
  });

  describe('HealthTransitionTracker', () => {
    let tracker: HealthTransitionTracker;

    beforeEach(() => {
      tracker = new HealthTransitionTracker();
    });

    it('records no transitions on first observation', () => {
      tracker.record(makeHealthSummary());
      expect(tracker.getTransitions()).toHaveLength(0);
    });

    it('records a transition when health changes', () => {
      tracker.record(makeHealthSummary([makeDestination({ health: 'healthy' })]));
      tracker.record(makeHealthSummary([makeDestination({ health: 'retrying' })]));

      const transitions = tracker.getTransitions();
      expect(transitions).toHaveLength(1);
      expect(transitions[0].from).toBe('healthy');
      expect(transitions[0].to).toBe('retrying');
      expect(transitions[0].channel).toBe('default');
      expect(transitions[0].transport).toBe('http');
      expect(transitions[0].destinationId).toBe('dest-1');
    });

    it('does not record transition when health stays the same', () => {
      tracker.record(makeHealthSummary([makeDestination({ health: 'healthy' })]));
      tracker.record(makeHealthSummary([makeDestination({ health: 'healthy' })]));

      expect(tracker.getTransitions()).toHaveLength(0);
    });

    it('filters transitions by since timestamp', () => {
      tracker.record(makeHealthSummary([makeDestination({ health: 'healthy' })]));
      tracker.record(makeHealthSummary([makeDestination({ health: 'retrying' })]));

      const all = tracker.getTransitions();
      expect(all).toHaveLength(1);

      // Future timestamp should return nothing
      const future = tracker.getTransitions('2099-01-01T00:00:00Z');
      expect(future).toHaveLength(0);
    });

    it('caps the transition buffer at 200 entries', () => {
      // Record 201 transitions
      for (let i = 0; i <= 201; i++) {
        const health = i % 2 === 0 ? 'healthy' : 'retrying';
        tracker.record(makeHealthSummary([makeDestination({ health: health as 'healthy' | 'retrying' })]));
      }

      expect(tracker.getTransitions().length).toBeLessThanOrEqual(200);
    });

    it('clears all state', () => {
      tracker.record(makeHealthSummary([makeDestination({ health: 'healthy' })]));
      tracker.record(makeHealthSummary([makeDestination({ health: 'retrying' })]));
      expect(tracker.getTransitions()).toHaveLength(1);

      tracker.clear();
      expect(tracker.getTransitions()).toHaveLength(0);

      // After clear, first observation should not produce transition
      tracker.record(makeHealthSummary([makeDestination({ health: 'degraded' })]));
      expect(tracker.getTransitions()).toHaveLength(0);
    });

    it('drops health history for destinations removed from the runtime summary', () => {
      tracker.record(makeHealthSummary([makeDestination({ id: 'dest-1', health: 'healthy' })]));
      tracker.record(makeHealthSummary([]));
      tracker.record(makeHealthSummary([makeDestination({ id: 'dest-1', health: 'retrying' })]));

      expect(tracker.getTransitions()).toHaveLength(0);
    });
  });

  describe('sampling metrics', () => {
    const samplingInput: SamplingMetricsInput = {
      default: {
        policy: { successRate: 0.5, errorRate: 1.0, slowRequests: { thresholdMs: 3000, rate: 0.8, level: 'warn' } },
        counters: { totalRequests: 200, sampledResponses: 120, droppedBySuccessRate: 70, droppedByErrorRate: 0, droppedBySlowRate: 10 },
      },
      audit: {
        policy: { successRate: 1.0, errorRate: 1.0, slowRequests: { thresholdMs: 5000, rate: 1.0, level: 'warn' } },
        counters: { totalRequests: 50, sampledResponses: 50, droppedBySuccessRate: 0, droppedByErrorRate: 0, droppedBySlowRate: 0 },
      },
    };

    it('includes sampling metrics when sampling input is provided', () => {
      const snapshot = extractMetrics(makeHealthSummary(), 60000, [], samplingInput);

      const successRate = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_success_rate' && m.labels.channel === 'default',
      );
      expect(successRate).toBeDefined();
      expect(successRate!.value).toBe(0.5);
      expect(successRate!.type).toBe('gauge');

      const errorRate = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_error_rate' && m.labels.channel === 'default',
      );
      expect(errorRate!.value).toBe(1.0);

      const totalReqs = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_total_requests' && m.labels.channel === 'default',
      );
      expect(totalReqs!.value).toBe(200);
      expect(totalReqs!.type).toBe('counter');

      const sampled = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_sampled_responses' && m.labels.channel === 'default',
      );
      expect(sampled!.value).toBe(120);

      const droppedSuccess = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_dropped_by_success_rate' && m.labels.channel === 'default',
      );
      expect(droppedSuccess!.value).toBe(70);

      const droppedSlow = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_dropped_by_slow_rate' && m.labels.channel === 'default',
      );
      expect(droppedSlow!.value).toBe(10);
    });

    it('includes audit channel sampling metrics', () => {
      const snapshot = extractMetrics(makeHealthSummary(), 1000, [], samplingInput);

      const auditTotal = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_total_requests' && m.labels.channel === 'audit',
      );
      expect(auditTotal).toBeDefined();
      expect(auditTotal!.value).toBe(50);

      const auditSampled = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_sampled_responses' && m.labels.channel === 'audit',
      );
      expect(auditSampled!.value).toBe(50);
    });

    it('includes slow request threshold metric', () => {
      const snapshot = extractMetrics(makeHealthSummary(), 1000, [], samplingInput);

      const thresholdMs = snapshot.metrics.find(
        (m) => m.name === 'aetheros_sampling_slow_threshold_ms' && m.labels.channel === 'default',
      );
      expect(thresholdMs).toBeDefined();
      expect(thresholdMs!.value).toBe(3000);
    });

    it('renders sampling metrics in Prometheus text format', () => {
      const snapshot = extractMetrics(makeHealthSummary(), 1000, [], samplingInput);
      const text = toPrometheusText(snapshot);

      expect(text).toContain('# HELP aetheros_sampling_success_rate');
      expect(text).toContain('aetheros_sampling_success_rate{channel="default"} 0.5');
      expect(text).toContain('aetheros_sampling_total_requests{channel="default"} 200');
      expect(text).toContain('aetheros_sampling_sampled_responses{channel="audit"} 50');
    });

    it('omits sampling metrics when no sampling input is provided', () => {
      const snapshot = extractMetrics(makeHealthSummary(), 1000, []);
      const samplingMetrics = snapshot.metrics.filter((m) => m.name.startsWith('aetheros_sampling_'));
      expect(samplingMetrics).toHaveLength(0);
    });
  });

  describe('getAlertRecommendations', () => {
    it('returns non-empty recommendations with required fields', () => {
      const recs = getAlertRecommendations();
      expect(recs.length).toBeGreaterThan(0);

      for (const r of recs) {
        expect(r.name).toBeTruthy();
        expect(r.severity).toMatch(/^(warning|critical)$/);
        expect(r.metric).toMatch(/^aetheros_/);
        expect(r.condition).toBeTruthy();
        expect(r.description).toBeTruthy();
        expect(r.promqlExample).toBeTruthy();
      }
    });

    it('includes sampling-related alert recommendations', () => {
      const recs = getAlertRecommendations();
      const samplingRecs = recs.filter((r) => r.name.startsWith('Sampling'));
      expect(samplingRecs.length).toBeGreaterThanOrEqual(2);
      expect(samplingRecs.find((r) => r.name === 'SamplingDropRateHigh')).toBeDefined();
      expect(samplingRecs.find((r) => r.name === 'SamplingErrorDrops')).toBeDefined();
    });

    it('aligns delivery alert recommendations to the active threshold policy', () => {
      const recs = getAlertRecommendations({
        queueDepthPct: { warning: 60, critical: 95 },
        spilloverDepthPct: { warning: 2, critical: 15 },
        consecutiveFailures: { warning: 4, critical: 8 },
        dropRatePct: { warning: 2, critical: 8, minEvents: 250 },
        replayLagMs: { warning: 600000, critical: 3600000 },
        degradedDestinations: { warning: 1, critical: 3 },
      });

      expect(recs.find((rec) => rec.name === 'DeliveryQueueSaturated')?.condition).toContain('95');
      expect(recs.find((rec) => rec.name === 'DeliverySpilloverActive')?.condition).toContain('2');
      expect(recs.find((rec) => rec.name === 'DeliveryDropsIncreasing')?.condition).toContain('250');
      expect(recs.find((rec) => rec.name === 'DeliveryReplayLagHigh')?.promqlExample).toContain('600000');
    });
  });
});
