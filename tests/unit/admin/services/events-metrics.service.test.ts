import { describe, expect, it } from 'vitest';
import { HealthTransitionTracker } from '../../../../src/plugins/logging/delivery-metrics.js';
import { createEventsService } from '../../../../src/admin/services/events.js';
import { createMetricsService } from '../../../../src/admin/services/metrics.js';
import { createRegistryWithLogging } from './helpers.js';

describe('events and metrics services', () => {
  it('clamps recent-event query parameters before calling the logging runtime', async () => {
    const { registry, plugin } = await createRegistryWithLogging();
    const service = createEventsService({ registry });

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
    const { registry, plugin } = await createRegistryWithLogging();
    plugin.getRuntimeState = undefined;

    const service = createMetricsService({
      registry,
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
