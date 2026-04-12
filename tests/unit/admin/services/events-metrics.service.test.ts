import { describe, expect, it } from 'vitest';
import { HealthTransitionTracker } from '../../../../src/plugins/logging/delivery-metrics.js';
import type { LoggingPluginRuntimeState } from '../../../../src/shared/api-types.js';
import { createEventsService } from '../../../../src/admin/services/events.js';
import { createMetricsService } from '../../../../src/admin/services/metrics.js';
import { createMockLoggingRuntimeState, createPluginCatalogWithLogging } from './helpers.js';

function createDeliveryHealth(health: 'healthy' | 'degraded'): LoggingPluginRuntimeState['deliveryHealth'] {
  const base = createMockLoggingRuntimeState().deliveryHealth;

  return {
    ...base,
    overallHealth: health,
    pressure: 'nominal',
    channels: {
      default: {
        ...base.channels.default,
        enabled: true,
        overallHealth: health,
        pressure: 'nominal',
        totalDestinations: 1,
        activeDestinations: 1,
        pausedDestinations: 0,
        retryingDestinations: 0,
        degradedDestinations: health === 'degraded' ? 1 : 0,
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
          http: {
            ...base.channels.default.transports.http,
            configured: true,
            overallHealth: health,
            pressure: 'nominal',
            pressurePolicy: base.channels.default.transports.http.pressurePolicy,
            destinationCount: 1,
            activeDestinations: 1,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: health === 'degraded' ? 1 : 0,
            saturatedDestinations: 0,
            queuedDestinations: 0,
            totalQueueSize: 0,
            totalQueuedBytes: 0,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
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
          otlp: {
            ...base.channels.default.transports.otlp,
            configured: false,
            destinations: [],
          },
          sinks: {
            ...base.channels.default.transports.sinks,
            configured: false,
            destinations: [],
          },
        },
      },
      audit: {
        ...base.channels.audit,
      },
    },
  };
}

describe('events and metrics services', () => {
  it('clamps recent-event query parameters before calling the logging runtime', async () => {
    const { plugin } = createPluginCatalogWithLogging();
    plugin.controlRuntime.mockResolvedValueOnce({
      ok: true,
      events: [],
      stats: {
        enabled: true,
        bufferSize: 200,
        currentCount: 0,
        totalCaptured: 0,
        oldestSeq: null,
        newestSeq: null,
      },
    });
    const service = createEventsService({ logging: plugin });

    await service.getRecentEvents({
      limit: '1500',
      statusMin: '200',
    });

    expect(plugin.controlRuntime).toHaveBeenCalledWith('inspector-query', {
      statusMin: 200,
      limit: 1000,
    });
  });

  it('returns unconfigured metrics snapshots and default alert posture without runtime state', async () => {
    const { plugin } = createPluginCatalogWithLogging();
    plugin.getRuntimeState.mockReturnValue(undefined);

    const service = createMetricsService({
      logging: plugin,
      metricsTracker: new HealthTransitionTracker(),
      getUptime: () => 1234,
    });

    expect(service.getMetricsJson()).toMatchObject({
      uptime: 1234,
      overallHealth: 'unconfigured',
      overallPressure: 'idle',
      metrics: [],
    });
    expect(service.getPrometheusMetrics()).toBe('');
    expect(service.getAlerts()).toMatchObject({
      recommendations: expect.any(Array),
      summary: expect.objectContaining({
        observed: false,
        status: 'healthy',
      }),
    });
  });

  it('mutes active metric alerts without mutating logging config', () => {
    const { plugin } = createPluginCatalogWithLogging();
    plugin.getRuntimeState.mockReturnValue(createMockLoggingRuntimeState({
      deliveryHealth: createDeliveryHealth('degraded'),
    }));
    const service = createMetricsService({
      logging: plugin,
      metricsTracker: new HealthTransitionTracker(),
      getUptime: () => 1234,
    });

    const muted = service.muteAlert('default-degraded-destinations', 60_000);

    expect(muted.summary.activeAlerts).toBe(0);
    expect(muted.alerts).toEqual([]);
    expect(plugin.updateConfig).not.toHaveBeenCalled();
  });

  it('updates alert thresholds through the validated logging config path', async () => {
    const { plugin } = createPluginCatalogWithLogging();
    plugin.getRuntimeState.mockReturnValue(createMockLoggingRuntimeState({
      deliveryHealth: createDeliveryHealth('degraded'),
    }));
    const service = createMetricsService({
      logging: plugin,
      metricsTracker: new HealthTransitionTracker(),
      getUptime: () => 1234,
    });

    const updated = await service.updateAlertThreshold('default-degraded-destinations', 2, 'ops-primary');

    expect(plugin.updateConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        delivery: expect.objectContaining({
          thresholds: expect.objectContaining({
            degradedDestinations: expect.objectContaining({
              warning: 2,
            }),
          }),
        }),
      }),
      expect.objectContaining({
        actor: 'ops-primary',
        source: 'admin-api',
      }),
    );
    expect(updated.summary.activeAlerts).toBe(0);
    expect(updated.policy.channels.default.degradedDestinations.warning).toBe(2);
  });

  it('rejects invalid recent-event runtime payloads instead of trusting casted shapes', async () => {
    const { plugin } = createPluginCatalogWithLogging();
    plugin.controlRuntime.mockResolvedValueOnce({
      ok: true,
      events: {},
      stats: {},
    } as never);

    const service = createEventsService({ logging: plugin });

    await expect(service.getRecentEvents({})).rejects.toMatchObject({
      statusCode: 500,
      message: expect.stringContaining('Logging runtime returned an invalid recent events response'),
    });
  });

  it('rejects invalid aggregated-event runtime payloads instead of trusting casted shapes', async () => {
    const { plugin } = createPluginCatalogWithLogging();
    plugin.controlRuntime.mockResolvedValueOnce({
      ok: true,
      summary: [],
      stats: {},
    } as never);

    const service = createEventsService({ logging: plugin });

    await expect(service.getAggregateEvents({})).rejects.toMatchObject({
      statusCode: 500,
      message: expect.stringContaining('Logging runtime returned an invalid aggregate events response'),
    });
  });

  it('rejects invalid clear-event runtime payloads instead of trusting casted shapes', async () => {
    const { plugin } = createPluginCatalogWithLogging();
    plugin.controlRuntime.mockResolvedValueOnce({
      ok: true,
      stats: {
        enabled: true,
      },
    } as never);

    const service = createEventsService({ logging: plugin });

    await expect(service.clearRecentEvents()).rejects.toMatchObject({
      statusCode: 500,
      message: expect.stringContaining('Logging runtime returned an invalid clear events response'),
    });
  });
});
