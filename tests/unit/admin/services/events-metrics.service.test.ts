import { describe, expect, it } from 'vitest';
import { HealthTransitionTracker } from '../../../../src/plugins/logging/delivery-metrics.js';
import { createEventsService } from '../../../../src/admin/services/events.js';
import { createMetricsService } from '../../../../src/admin/services/metrics.js';
import { createPluginCatalogWithLogging } from './helpers.js';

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
