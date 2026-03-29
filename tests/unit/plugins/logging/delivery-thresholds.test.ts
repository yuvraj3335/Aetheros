import { describe, expect, it } from 'vitest';
import { normalizeDeliveryConfig } from '../../../../src/plugins/logging/http-delivery.js';
import { evaluateDeliveryThresholds } from '../../../../src/plugins/logging/delivery-thresholds.js';
import type {
  DeliveryChannelSummary,
  DeliveryDestinationSummary,
  DeliveryTransportSummary,
  LoggingDeliveryHealthSummary,
} from '../../../../src/plugins/logging/runtime-health.js';

function makeDestination(overrides?: Partial<DeliveryDestinationSummary>): DeliveryDestinationSummary {
  return {
    id: 'dest-1',
    transport: 'http',
    health: 'healthy',
    pressure: 'nominal',
    queueSize: 10,
    queuedBytes: 2048,
    queueUtilizationPct: 5,
    oldestQueuedAgeMs: 1000,
    oldestSpooledAt: '2026-03-29T09:58:00Z',
    oldestSpooledAgeMs: 120000,
    spilloverEnabled: true,
    spooledItems: 10,
    spooledBytes: 1024,
    spilloverUtilizationPct: 2,
    acceptedEvents: 200,
    sentEvents: 190,
    droppedEvents: 10,
    filteredEvents: 0,
    consecutiveFailures: 0,
    lastSuccessAt: '2026-03-29T10:00:00Z',
    ...overrides,
  };
}

function makeTransportSummary(destinations: DeliveryDestinationSummary[]): DeliveryTransportSummary {
  return {
    configured: destinations.length > 0,
    overallHealth: destinations.length > 0 ? 'healthy' : 'unconfigured',
    pressure: destinations.length > 0 ? 'nominal' : 'idle',
    pressurePolicy: {
      overflow: 'drop-newest',
      requestPathBehavior: 'never-block',
      queueFullBehavior: 'spill-then-drop',
      queueDepthPct: { warning: 50, critical: 90 },
      spilloverDepthPct: { warning: 1, critical: 10 },
    },
    destinationCount: destinations.length,
    activeDestinations: destinations.length,
    pausedDestinations: 0,
    retryingDestinations: destinations.filter((destination) => destination.health === 'retrying').length,
    degradedDestinations: destinations.filter((destination) => destination.health === 'degraded').length,
    saturatedDestinations: destinations.filter((destination) => destination.pressure === 'saturated').length,
    queuedDestinations: destinations.filter((destination) => destination.queueSize > 0).length,
    totalQueueSize: destinations.reduce((sum, destination) => sum + destination.queueSize, 0),
    totalQueuedBytes: destinations.reduce((sum, destination) => sum + destination.queuedBytes, 0),
    totalSpooledItems: destinations.reduce((sum, destination) => sum + destination.spooledItems, 0),
    totalSpooledBytes: destinations.reduce((sum, destination) => sum + destination.spooledBytes, 0),
    acceptedEvents: destinations.reduce((sum, destination) => sum + destination.acceptedEvents, 0),
    sentEvents: destinations.reduce((sum, destination) => sum + destination.sentEvents, 0),
    droppedEvents: destinations.reduce((sum, destination) => sum + destination.droppedEvents, 0),
    filteredEvents: destinations.reduce((sum, destination) => sum + destination.filteredEvents, 0),
    maxQueueUtilizationPct: Math.max(0, ...destinations.map((destination) => destination.queueUtilizationPct)),
    oldestQueuedAgeMs: destinations.length > 0 ? Math.max(...destinations.map((destination) => destination.oldestQueuedAgeMs ?? 0)) : undefined,
    oldestSpooledAgeMs: destinations.length > 0 ? Math.max(...destinations.map((destination) => destination.oldestSpooledAgeMs ?? 0)) : undefined,
    destinations,
  };
}

function makeChannelSummary(destinations: DeliveryDestinationSummary[]): DeliveryChannelSummary {
  const http = makeTransportSummary(destinations);
  const empty = makeTransportSummary([]);
  return {
    enabled: true,
    overallHealth: destinations.some((destination) => destination.health === 'degraded') ? 'degraded' : 'healthy',
    pressure: destinations.some((destination) => destination.pressure === 'saturated') ? 'saturated' : 'nominal',
    pressurePolicy: http.pressurePolicy,
    totalDestinations: destinations.length,
    activeDestinations: destinations.length,
    pausedDestinations: 0,
    retryingDestinations: destinations.filter((destination) => destination.health === 'retrying').length,
    degradedDestinations: destinations.filter((destination) => destination.health === 'degraded').length,
    saturatedDestinations: destinations.filter((destination) => destination.pressure === 'saturated').length,
    queuedDestinations: destinations.filter((destination) => destination.queueSize > 0).length,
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
    oldestSpooledAgeMs: http.oldestSpooledAgeMs,
    transports: {
      http,
      otlp: empty,
      sinks: empty,
    },
  };
}

function makeHealthSummary(destinations: DeliveryDestinationSummary[]): LoggingDeliveryHealthSummary {
  return {
    overallHealth: destinations.some((destination) => destination.health === 'degraded') ? 'degraded' : 'healthy',
    pressure: destinations.some((destination) => destination.pressure === 'saturated') ? 'saturated' : 'nominal',
    channels: {
      default: makeChannelSummary(destinations),
      audit: {
        ...makeChannelSummary([]),
        enabled: false,
        overallHealth: 'disabled',
        pressure: 'idle',
      },
    },
  };
}

describe('delivery-thresholds', () => {
  it('evaluates destination and channel alert posture from configured thresholds', () => {
    const health = makeHealthSummary([
      makeDestination({
        id: 'critical-dest',
        health: 'degraded',
        pressure: 'saturated',
        queueUtilizationPct: 95,
        spilloverUtilizationPct: 12,
        consecutiveFailures: 6,
        sentEvents: 80,
        droppedEvents: 20,
        oldestSpooledAgeMs: 2_000_000,
      }),
    ]);

    const evaluation = evaluateDeliveryThresholds({
      deliveryHealth: health,
      defaultPolicy: normalizeDeliveryConfig(),
      auditPolicy: normalizeDeliveryConfig(),
    });

    expect(evaluation.summary.observed).toBe(true);
    expect(evaluation.summary.status).toBe('critical');
    expect(evaluation.summary.criticalAlerts).toBeGreaterThan(0);
    expect(evaluation.alerts.find((alert) => alert.metric === 'queueDepthPct')?.severity).toBe('critical');
    expect(evaluation.alerts.find((alert) => alert.metric === 'spilloverDepthPct')?.severity).toBe('critical');
    expect(evaluation.alerts.find((alert) => alert.metric === 'consecutiveFailures')?.severity).toBe('critical');
    expect(evaluation.alerts.find((alert) => alert.metric === 'dropRatePct')?.severity).toBe('critical');
    expect(evaluation.alerts.find((alert) => alert.metric === 'replayLagMs')?.severity).toBe('critical');
    expect(evaluation.alerts.find((alert) => alert.metric === 'degradedDestinations')?.severity).toBe('warning');
  });

  it('marks posture noisy when delivery health keeps transitioning', () => {
    const evaluation = evaluateDeliveryThresholds({
      deliveryHealth: makeHealthSummary([makeDestination()]),
      defaultPolicy: normalizeDeliveryConfig(),
      auditPolicy: normalizeDeliveryConfig(),
      transitions: [
        { timestamp: new Date().toISOString(), channel: 'default', transport: 'http', destinationId: 'dest-1' },
        { timestamp: new Date().toISOString(), channel: 'default', transport: 'http', destinationId: 'dest-1' },
        { timestamp: new Date().toISOString(), channel: 'default', transport: 'http', destinationId: 'dest-1' },
        { timestamp: new Date().toISOString(), channel: 'default', transport: 'http', destinationId: 'dest-1' },
      ],
    });

    expect(evaluation.summary.noisy).toBe(true);
    expect(evaluation.summary.noisyTransitions).toBe(4);
    expect(evaluation.summary.guidance.some((message) => message.includes('too noisy') || message.includes('noisy'))).toBe(true);
  });

  it('tracks whether audit thresholds override the default policy', () => {
    const evaluation = evaluateDeliveryThresholds({
      deliveryHealth: makeHealthSummary([makeDestination()]),
      defaultPolicy: normalizeDeliveryConfig(),
      auditPolicy: normalizeDeliveryConfig({
        thresholds: {
          queueDepthPct: { warning: 60, critical: 95 },
        },
      }),
      auditOverridesConfigured: true,
    });

    expect(evaluation.policy.auditOverridesConfigured).toBe(true);
    expect(evaluation.policy.channels.audit.queueDepthPct.warning).toBe(60);
  });
});
