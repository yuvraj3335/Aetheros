import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestMetricsCollector } from '../../../src/core/request-metrics.js';
import { RuntimeMetricsCollector } from '../../../src/telemetry/runtime-metrics.js';
import {
  createAdminApiHarness,
  type AdminApiHarness,
} from './admin-api.helpers.js';

function createDeliveryHealth(health: 'healthy' | 'degraded') {
  return {
    overallHealth: health,
    pressure: 'nominal',
    channels: {
      default: {
        enabled: true,
        totalDestinations: 1,
        activeDestinations: 1,
        pausedDestinations: 0,
        retryingDestinations: 0,
        degradedDestinations: health === 'degraded' ? 1 : 0,
        saturatedDestinations: 0,
        totalQueueSize: 0,
        totalQueuedBytes: 0,
        totalSpooledItems: 0,
        totalSpooledBytes: 0,
        acceptedEvents: 0,
        sentEvents: 0,
        droppedEvents: 0,
        filteredEvents: 0,
        maxQueueUtilizationPct: 0,
        transports: {
          http: {
            configured: true,
            destinations: [
              {
                id: 'primary-http',
                transport: 'http',
                health,
                pressure: 'nominal',
                acceptedEvents: 0,
                sentEvents: 0,
                droppedEvents: 0,
                filteredEvents: 0,
                queueSize: 0,
                queuedBytes: 0,
                queueUtilizationPct: 0,
                consecutiveFailures: 0,
                spilloverEnabled: false,
                spooledItems: 0,
                spooledBytes: 0,
                spilloverUtilizationPct: 0,
              },
            ],
          },
          otlp: { configured: false, destinations: [] },
          sinks: { configured: false, destinations: [] },
        },
      },
      audit: {
        enabled: false,
        totalDestinations: 0,
        activeDestinations: 0,
        pausedDestinations: 0,
        retryingDestinations: 0,
        degradedDestinations: 0,
        saturatedDestinations: 0,
        totalQueueSize: 0,
        totalQueuedBytes: 0,
        totalSpooledItems: 0,
        totalSpooledBytes: 0,
        acceptedEvents: 0,
        sentEvents: 0,
        droppedEvents: 0,
        filteredEvents: 0,
        maxQueueUtilizationPct: 0,
        transports: {
          http: { configured: false, destinations: [] },
          otlp: { configured: false, destinations: [] },
          sinks: { configured: false, destinations: [] },
        },
      },
    },
  };
}

describe('Admin API metrics', () => {
  let harness: AdminApiHarness;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('returns Prometheus text format at GET /metrics', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
  });

  it('returns structured JSON metrics at GET /metrics/json', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/json' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('timestamp');
    expect(body).toHaveProperty('uptime');
    expect(body).toHaveProperty('metrics');
    expect(body).toHaveProperty('recentTransitions');
    expect(Array.isArray(body.metrics)).toBe(true);
  });

  it('returns health transitions at GET /metrics/transitions', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/transitions' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('transitions');
    expect(Array.isArray(body.transitions)).toBe(true);
  });

  it('scopes metrics transition tracking per admin instance', async () => {
    const runtimeStates = [
      { deliveryHealth: createDeliveryHealth('healthy') },
      { deliveryHealth: createDeliveryHealth('degraded') },
    ];
    vi.mocked(harness.plugin.getRuntimeState!).mockImplementation(() => (
      runtimeStates.shift() ?? { deliveryHealth: createDeliveryHealth('degraded') }
    ));

    await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/json' });
    await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/json' });

    const firstTransitions = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/transitions' });
    expect(firstTransitions.statusCode).toBe(200);
    expect(firstTransitions.json().transitions).toHaveLength(1);

    const secondHarness = await createAdminApiHarness();

    try {
      vi.mocked(secondHarness.plugin.getRuntimeState!).mockReturnValue({
        deliveryHealth: createDeliveryHealth('healthy'),
      });

      const secondTransitions = await secondHarness.admin.fastify.inject({ method: 'GET', url: '/metrics/transitions' });
      expect(secondTransitions.statusCode).toBe(200);
      expect(secondTransitions.json().transitions).toEqual([]);
    } finally {
      await secondHarness.cleanup();
    }
  });

  it('returns alert recommendations at GET /metrics/alerts', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/alerts' });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toHaveProperty('recommendations');
    expect(Array.isArray(body.recommendations)).toBe(true);
    expect(body.recommendations.length).toBeGreaterThan(0);
    expect(body.recommendations[0]).toHaveProperty('name');
    expect(body.recommendations[0]).toHaveProperty('severity');
    expect(body.recommendations[0]).toHaveProperty('metric');
    expect(body.recommendations[0]).toHaveProperty('promqlExample');
    expect(body).toHaveProperty('policy.channels.default.queueDepthPct.warning');
    expect(body).toHaveProperty('policy.channels.audit.queueDepthPct.critical');
    expect(body).toHaveProperty('summary.status');
    expect(body).toHaveProperty('summary.guidance');
    expect(Array.isArray(body.alerts)).toBe(true);
  });

  it('mutes an active metric alert for one hour via POST /metrics/alerts/:id/mute', async () => {
    vi.mocked(harness.plugin.getRuntimeState!).mockReturnValue({
      deliveryHealth: createDeliveryHealth('degraded'),
    });

    const muted = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/metrics/alerts/default-degraded-destinations/mute',
      payload: {
        durationMs: 60 * 60 * 1000,
      },
    });

    expect(muted.statusCode).toBe(200);
    expect(muted.json()).toMatchObject({
      summary: expect.objectContaining({
        activeAlerts: 0,
        status: 'healthy',
      }),
      alerts: [],
    });

    const followUp = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/alerts' });
    expect(followUp.statusCode).toBe(200);
    expect(followUp.json()).toMatchObject({
      summary: expect.objectContaining({
        activeAlerts: 0,
      }),
      alerts: [],
    });
  });

  it('updates an active metric alert threshold via PATCH /metrics/alerts/:id/threshold', async () => {
    vi.mocked(harness.plugin.getRuntimeState!).mockReturnValue({
      deliveryHealth: createDeliveryHealth('degraded'),
    });

    const updated = await harness.admin.fastify.inject({
      method: 'PATCH',
      url: '/metrics/alerts/default-degraded-destinations/threshold',
      payload: {
        value: 2,
      },
    });

    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({
      policy: {
        channels: {
          default: {
            degradedDestinations: {
              warning: 2,
              critical: 2,
            },
          },
        },
      },
      summary: expect.objectContaining({
        activeAlerts: 0,
      }),
      alerts: [],
    });
    expect(harness.registry.getConfig('logging')).toMatchObject({
      delivery: {
        thresholds: {
          degradedDestinations: {
            warning: 2,
          },
        },
      },
    });
  });

  it('returns Prometheus metrics with delivery data when plugin has runtime state', async () => {
    vi.mocked(harness.plugin.getRuntimeState!).mockReturnValue({
      deliveryHealth: {
        overallHealth: 'healthy',
        pressure: 'nominal',
        channels: {
          default: {
            enabled: true,
            overallHealth: 'healthy',
            pressure: 'nominal',
            pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'spill-then-drop' },
            totalDestinations: 1,
            activeDestinations: 1,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: 0,
            saturatedDestinations: 0,
            queuedDestinations: 0,
            totalQueueSize: 5,
            totalQueuedBytes: 1024,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 50,
            sentEvents: 45,
            droppedEvents: 2,
            filteredEvents: 3,
            maxQueueUtilizationPct: 5.0,
            transports: {
              http: {
                configured: true,
                overallHealth: 'healthy',
                pressure: 'nominal',
                pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'spill-then-drop' },
                destinationCount: 1,
                activeDestinations: 1,
                pausedDestinations: 0,
                retryingDestinations: 0,
                degradedDestinations: 0,
                saturatedDestinations: 0,
                queuedDestinations: 0,
                totalQueueSize: 5,
                totalQueuedBytes: 1024,
                totalSpooledItems: 0,
                totalSpooledBytes: 0,
                acceptedEvents: 50,
                sentEvents: 45,
                droppedEvents: 2,
                filteredEvents: 3,
                maxQueueUtilizationPct: 5.0,
                destinations: [{
                  id: 'dd-logs',
                  transport: 'http',
                  health: 'healthy',
                  pressure: 'nominal',
                  queueSize: 5,
                  queuedBytes: 1024,
                  queueUtilizationPct: 5.0,
                  spilloverEnabled: false,
                  spooledItems: 0,
                  spooledBytes: 0,
                  spilloverUtilizationPct: 0,
                  acceptedEvents: 50,
                  sentEvents: 45,
                  droppedEvents: 2,
                  filteredEvents: 3,
                  consecutiveFailures: 0,
                }],
              },
              otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
            },
          },
          audit: {
            enabled: false,
            overallHealth: 'disabled',
            pressure: 'idle',
            pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' },
            totalDestinations: 0,
            activeDestinations: 0,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: 0,
            saturatedDestinations: 0,
            queuedDestinations: 0,
            totalQueueSize: 0,
            totalQueuedBytes: 0,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 0,
            sentEvents: 0,
            droppedEvents: 0,
            filteredEvents: 0,
            maxQueueUtilizationPct: 0,
            transports: {
              http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
            },
          },
        },
      },
    });

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('aetheros_uptime_seconds');
    expect(res.body).toContain('aetheros_delivery_sent_events_total{channel="default",transport="http",destination="dd-logs"} 45');
    expect(res.body).toContain('aetheros_delivery_dropped_events_total{channel="default",transport="http",destination="dd-logs"} 2');
    expect(res.body).toContain('aetheros_delivery_health{channel="default",transport="http",destination="dd-logs",state="healthy"} 1');

    const jsonRes = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/json' });
    expect(jsonRes.statusCode).toBe(200);
    const json = jsonRes.json();
    expect(json.overallHealth).toBe('healthy');
    expect(json.metrics.find((metric: { name: string; labels: Record<string, string> }) => metric.name === 'aetheros_delivery_sent_events_total' && metric.labels.destination === 'dd-logs').value).toBe(45);
  });

  it('includes sampling metrics in Prometheus output when runtime exposes sampling counters', async () => {
    vi.mocked(harness.plugin.getRuntimeState!).mockReturnValue({
      deliveryHealth: {
        overallHealth: 'healthy',
        pressure: 'nominal',
        channels: {
          default: { enabled: true, overallHealth: 'healthy', pressure: 'nominal', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, totalDestinations: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, transports: { http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] }, otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] }, sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] } } },
          audit: { enabled: false, overallHealth: 'disabled', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, totalDestinations: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, transports: { http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] }, otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] }, sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] } } },
        },
      },
      channels: {
        default: {
          sampling: {
            policy: { successRate: 0.5, errorRate: 1.0, slowRequests: { thresholdMs: 5000, rate: 0.8, level: 'warn' } },
            counters: { totalRequests: 100, sampledResponses: 60, droppedBySuccessRate: 35, droppedByErrorRate: 0, droppedBySlowRate: 5 },
          },
        },
        audit: {
          sampling: {
            policy: { successRate: 1.0, errorRate: 1.0, slowRequests: { thresholdMs: 5000, rate: 1.0, level: 'warn' } },
            counters: { totalRequests: 20, sampledResponses: 20, droppedBySuccessRate: 0, droppedByErrorRate: 0, droppedBySlowRate: 0 },
          },
        },
      },
    });

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('aetheros_sampling_success_rate{channel="default"} 0.5');
    expect(res.body).toContain('aetheros_sampling_error_rate{channel="default"} 1');
    expect(res.body).toContain('aetheros_sampling_total_requests{channel="default"} 100');
    expect(res.body).toContain('aetheros_sampling_sampled_responses{channel="default"} 60');
    expect(res.body).toContain('aetheros_sampling_dropped_by_success_rate{channel="default"} 35');
    expect(res.body).toContain('aetheros_sampling_dropped_by_slow_rate{channel="default"} 5');

    const jsonRes = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/json' });
    expect(jsonRes.statusCode).toBe(200);
    const json = jsonRes.json();
    const samplingMetrics = json.metrics.filter((metric: { name: string }) => metric.name.startsWith('aetheros_sampling_'));
    expect(samplingMetrics.length).toBeGreaterThan(0);
    expect(samplingMetrics.find((metric: { name: string; labels: Record<string, string> }) => metric.name === 'aetheros_sampling_total_requests' && metric.labels.channel === 'default').value).toBe(100);
  });

  it('merges request metrics into Prometheus and JSON exports', async () => {
    const requestMetrics = new RequestMetricsCollector(10_000);
    requestMetrics.record({
      method: 'GET',
      statusCode: 200,
      durationMs: 42,
      requestBytes: 128,
      responseBytes: 256,
      hookDurations: [
        { plugin: 'logging', hook: 'onRequest', durationMs: 2.5 },
      ],
    });
    await harness.restartAdmin({ requestMetrics });

    const promRes = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics' });
    expect(promRes.statusCode).toBe(200);
    expect(promRes.body).toContain('aetheros_proxy_requests_total{method="GET",status_class="2xx"} 1');
    expect(promRes.body).toContain('aetheros_proxy_request_rate_per_second{window="10s"} 0.1');
    expect(promRes.body).toContain('aetheros_plugin_hook_calls_total{plugin="logging",hook="onRequest"} 1');

    const jsonRes = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/json' });
    expect(jsonRes.statusCode).toBe(200);
    const json = jsonRes.json();

    expect(json.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        name: 'aetheros_proxy_requests_total',
        labels: { method: 'GET', status_class: '2xx' },
        value: 1,
      }),
      expect.objectContaining({
        name: 'aetheros_proxy_request_rate_per_second',
        labels: { window: '10s' },
        value: 0.1,
      }),
      expect.objectContaining({
        name: 'aetheros_proxy_response_duration_quantile_ms',
        labels: { quantile: '0.5' },
        value: 42,
      }),
      expect.objectContaining({
        name: 'aetheros_proxy_body_size_quantile_bytes',
        labels: { direction: 'request', quantile: '0.5' },
        value: 128,
      }),
      expect.objectContaining({
        name: 'aetheros_plugin_hook_duration_quantile_ms',
        labels: { plugin: 'logging', hook: 'onRequest', quantile: '0.5' },
        value: 2.5,
      }),
    ]));
  });

  it('merges config and rule runtime metrics into Prometheus and JSON exports', async () => {
    const runtimeMetrics = new RuntimeMetricsCollector(10_000);
    const now = Date.now();
    runtimeMetrics.recordConfigLoad(18, now - 800);
    runtimeMetrics.recordValidationErrors('bootstrap', 2);
    runtimeMetrics.recordRuleEvaluation(1.2, now - 600);
    runtimeMetrics.recordPolicyCacheLookup(false, now - 500);
    runtimeMetrics.recordPolicyCacheLookup(true, now - 200);
    runtimeMetrics.recordConfigMutation('history-apply');
    runtimeMetrics.recordConfigMutation('rollback');
    await harness.restartAdmin({ runtimeMetrics });

    const promRes = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics' });
    expect(promRes.statusCode).toBe(200);
    expect(promRes.body).toContain('aetheros_config_load_duration_ms_count 1');
    expect(promRes.body).toContain('aetheros_config_load_duration_ms_sum 18');
    expect(promRes.body).toContain('aetheros_rule_evaluation_duration_quantile_ms{quantile="0.5"} 1.2');
    expect(promRes.body).toContain('aetheros_config_validation_errors_total{scope="bootstrap"} 2');
    expect(promRes.body).toContain('aetheros_logging_policy_cache_hits_total 1');
    expect(promRes.body).toContain('aetheros_logging_policy_cache_hit_rate{window="10s"} 0.5');
    expect(promRes.body).toContain('aetheros_config_mutations_total{kind="history-apply"} 1');
    expect(promRes.body).toContain('aetheros_config_rollbacks_total 1');

    const jsonRes = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/json' });
    expect(jsonRes.statusCode).toBe(200);
    const json = jsonRes.json();
    expect(json.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({
        name: 'aetheros_config_load_duration_ms_count',
        labels: {},
        value: 1,
      }),
      expect.objectContaining({
        name: 'aetheros_config_load_duration_ms_sum',
        labels: {},
        value: 18,
      }),
      expect.objectContaining({
        name: 'aetheros_rule_evaluation_duration_quantile_ms',
        labels: { quantile: '0.5' },
        value: 1.2,
      }),
      expect.objectContaining({
        name: 'aetheros_config_validation_errors_total',
        labels: { scope: 'bootstrap' },
        value: 2,
      }),
      expect.objectContaining({
        name: 'aetheros_logging_policy_cache_hit_rate',
        labels: { window: '10s' },
        value: 0.5,
      }),
      expect.objectContaining({
        name: 'aetheros_config_rollbacks_total',
        labels: {},
        value: 1,
      }),
    ]));
  });
});
