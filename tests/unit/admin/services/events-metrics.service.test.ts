import { describe, expect, it } from 'vitest';
import { HealthTransitionTracker } from '../../../../src/plugins/logging/delivery-metrics.js';
import { createEventsService } from '../../../../src/admin/services/events.js';
import { createMetricsService } from '../../../../src/admin/services/metrics.js';
import { createPluginCatalogWithLogging } from './helpers.js';

describe('events and metrics services', () => {
  it('clamps recent-event query parameters before calling the logging runtime', async () => {
    const { plugin } = createPluginCatalogWithLogging();
    const service = createEventsService({ logging: plugin });

    await service.getRecentEvents({
      limit: '900',
      statusMin: '200',
    });

    expect(plugin.controlRuntime).toHaveBeenCalledWith('inspector-query', {
      statusMin: 200,
      limit: 500,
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
});
