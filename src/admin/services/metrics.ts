import {
  type DeliveryMetricsSnapshot,
  type SamplingMetricsInput,
  extractMetrics,
  getAlertRecommendations,
  toPrometheusText,
} from '../../plugins/logging/delivery-metrics.js';
import { evaluateDeliveryThresholds } from '../../plugins/logging/delivery-thresholds.js';
import { normalizeConfig } from '../../plugins/logging/config-resolution.js';
import type { LoggingDeliveryHealthSummary } from '../../plugins/logging/runtime-health.js';
import type { LoggingConfig } from '../../plugins/logging/types.js';
import type {
  LoggingPluginRuntimeState,
  MetricsAlertsResponse,
  MetricsJsonResponse,
  MetricsPrometheusResponse,
  MetricsTransitionsResponse,
} from '../../shared/api-types.js';
import type { MetricsServiceContext } from '../context.js';

type LoggingMetricsRuntimeState = Pick<LoggingPluginRuntimeState, 'deliveryHealth' | 'channels'>;

export interface MetricsService {
  getPrometheusMetrics(): MetricsPrometheusResponse;
  getMetricsJson(): MetricsJsonResponse;
  getTransitions(since?: string): MetricsTransitionsResponse;
  getAlerts(): MetricsAlertsResponse;
  reset(): void;
}

export function createMetricsService(ctx: MetricsServiceContext): MetricsService {
  function getLoggingRuntime(): LoggingMetricsRuntimeState | null {
    const plugin = ctx.registry.get('logging');
    if (!plugin?.getRuntimeState) {
      return null;
    }

    return (plugin.getRuntimeState() as LoggingMetricsRuntimeState) ?? null;
  }

  function getDeliveryHealth(): LoggingDeliveryHealthSummary | null {
    return getLoggingRuntime()?.deliveryHealth ?? null;
  }

  function getSamplingInput(): SamplingMetricsInput | undefined {
    const runtime = getLoggingRuntime();
    if (!runtime?.channels) {
      return undefined;
    }

    const input: SamplingMetricsInput = {};
    if (runtime.channels.default?.sampling) {
      input.default = runtime.channels.default.sampling;
    }
    if (runtime.channels.audit?.sampling) {
      input.audit = runtime.channels.audit.sampling;
    }

    return input.default || input.audit ? input : undefined;
  }

  function buildDefaultAlertsResponse(): MetricsAlertsResponse {
    const config = ctx.registry.getConfig('logging') as LoggingConfig;
    const policy = normalizeConfig(config);

    return {
      recommendations: getAlertRecommendations(policy.delivery.thresholds),
      policy: {
        channels: {
          default: policy.delivery.thresholds,
          audit: policy.audit.delivery.thresholds,
        },
        auditOverridesConfigured: !!config.audit?.delivery?.thresholds,
      },
      summary: {
        observed: false,
        status: 'healthy',
        activeAlerts: 0,
        warningAlerts: 0,
        criticalAlerts: 0,
        noisy: false,
        noisyTransitions: 0,
        guidance: ['No remote delivery destinations are currently configured, so threshold posture is waiting on live traffic.'],
      },
      channels: {
        default: {
          observed: false,
          status: 'healthy',
          activeAlerts: 0,
          warningAlerts: 0,
          criticalAlerts: 0,
          guidance: [],
          alerts: [],
        },
        audit: {
          observed: false,
          status: 'healthy',
          activeAlerts: 0,
          warningAlerts: 0,
          criticalAlerts: 0,
          guidance: [],
          alerts: [],
        },
      },
      alerts: [],
    };
  }

  function getThresholdEvaluation() {
    const health = getDeliveryHealth();
    if (!health) {
      return null;
    }

    const config = ctx.registry.getConfig('logging') as LoggingConfig;
    const policy = normalizeConfig(config);

    return evaluateDeliveryThresholds({
      deliveryHealth: health,
      defaultPolicy: policy.delivery,
      auditPolicy: policy.audit.delivery,
      auditOverridesConfigured: !!config.audit?.delivery?.thresholds,
      transitions: ctx.metricsTracker.getTransitions(),
    });
  }

  return {
    getPrometheusMetrics(): MetricsPrometheusResponse {
      const health = getDeliveryHealth();
      if (!health) {
        return '';
      }

      ctx.metricsTracker.record(health);
      const sampling = getSamplingInput();
      const snapshot = extractMetrics(health, ctx.getUptime(), ctx.metricsTracker.getTransitions(), sampling);
      return toPrometheusText(snapshot);
    },

    getMetricsJson(): MetricsJsonResponse {
      const health = getDeliveryHealth();
      if (!health) {
        return {
          timestamp: new Date().toISOString(),
          uptime: ctx.getUptime(),
          overallHealth: 'unconfigured',
          overallPressure: 'idle',
          metrics: [],
          recentTransitions: [],
        } satisfies DeliveryMetricsSnapshot;
      }

      ctx.metricsTracker.record(health);
      const sampling = getSamplingInput();
      return extractMetrics(health, ctx.getUptime(), ctx.metricsTracker.getTransitions(), sampling);
    },

    getTransitions(since?: string): MetricsTransitionsResponse {
      const health = getDeliveryHealth();
      if (health) {
        ctx.metricsTracker.record(health);
      }

      return {
        transitions: ctx.metricsTracker.getTransitions(since),
      };
    },

    getAlerts(): MetricsAlertsResponse {
      const config = ctx.registry.getConfig('logging') as LoggingConfig;
      const policy = normalizeConfig(config);
      const health = getDeliveryHealth();
      if (health) {
        ctx.metricsTracker.record(health);
      }

      const evaluation = getThresholdEvaluation();
      if (!evaluation) {
        return buildDefaultAlertsResponse();
      }

      return {
        recommendations: getAlertRecommendations(policy.delivery.thresholds),
        ...evaluation,
      };
    },

    reset(): void {
      ctx.metricsTracker.clear();
    },
  };
}
