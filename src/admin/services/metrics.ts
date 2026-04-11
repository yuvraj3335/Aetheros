import {
  type DeliveryMetricsSnapshot,
  type SamplingMetricsInput,
  extractMetrics,
  getAlertRecommendations,
  toPrometheusText,
} from '../../plugins/logging/delivery-metrics.js';
import {
  type DeliveryThresholdAlert,
  type DeliveryThresholdChannelState,
  type DeliveryThresholdEvaluation,
  type DeliveryThresholdStatus,
  evaluateDeliveryThresholds,
} from '../../plugins/logging/delivery-thresholds.js';
import { normalizeConfig } from '../../plugins/logging/config-resolution.js';
import type {
  DeliveryThresholdsConfig,
  DropRateThresholdConfig,
  SeverityThresholdConfig,
} from '../../plugins/logging/transports.js';
import type { LoggingDeliveryHealthSummary } from '../../plugins/logging/runtime-health.js';
import type { LoggingConfig } from '../../plugins/logging/types.js';
import type {
  LoggingPluginRuntimeState,
  MetricsAlertsResponse,
  MetricsJsonResponse,
  MetricsPrometheusResponse,
  MetricsTransitionsResponse,
} from '../../shared/api-types.js';
import { getErrorMessage } from '../../utils/errors.js';
import type { MetricsServiceContext } from '../context.js';
import { AdminServiceError } from './errors.js';
import { createMutationQueue } from './mutation-queue.js';

type LoggingMetricsRuntimeState = Pick<LoggingPluginRuntimeState, 'deliveryHealth' | 'channels'>;
type LoggingPolicy = ReturnType<typeof normalizeConfig>;

interface AlertSnapshot {
  config: LoggingConfig;
  policy: LoggingPolicy;
  evaluation: DeliveryThresholdEvaluation | null;
  response: MetricsAlertsResponse;
}

interface MutedAlertEntry {
  expiresAt: number;
}

export interface MetricsService {
  getPrometheusMetrics(): MetricsPrometheusResponse;
  getMetricsJson(): MetricsJsonResponse;
  getTransitions(since?: string): MetricsTransitionsResponse;
  getAlerts(): MetricsAlertsResponse;
  muteAlert(id: string, durationMs: number): MetricsAlertsResponse;
  updateAlertThreshold(id: string, value: number, authenticatedActor?: string): Promise<MetricsAlertsResponse>;
  reset(): void;
}

export function createMetricsService(ctx: MetricsServiceContext): MetricsService {
  const mutationQueue = ctx.mutationQueue ?? createMutationQueue();
  const mutedAlerts = new Map<string, MutedAlertEntry>();

  function getLoggingRuntime(): LoggingMetricsRuntimeState | null {
    if (!ctx.logging) {
      return null;
    }

    return (ctx.logging.getRuntimeState() as LoggingMetricsRuntimeState) ?? null;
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

  function buildDefaultAlertsResponse(config: LoggingConfig, policy: LoggingPolicy): MetricsAlertsResponse {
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

  function pruneExpiredMutedAlerts(now = Date.now()): void {
    for (const [id, entry] of mutedAlerts.entries()) {
      if (entry.expiresAt <= now) {
        mutedAlerts.delete(id);
      }
    }
  }

  function resolveAlertStatus(alerts: DeliveryThresholdAlert[]): DeliveryThresholdStatus {
    if (alerts.some((alert) => alert.severity === 'critical')) {
      return 'critical';
    }

    if (alerts.some((alert) => alert.severity === 'warning')) {
      return 'warning';
    }

    return 'healthy';
  }

  function dedupeGuidance(values: string[]): string[] {
    return [...new Set(values.filter(Boolean))];
  }

  function buildChannelGuidance(
    observed: boolean,
    alerts: DeliveryThresholdAlert[],
  ): string[] {
    const guidance = dedupeGuidance(alerts.map((alert) => alert.guidance)).slice(0, 4);
    if (guidance.length > 0) {
      return guidance;
    }

    return observed
      ? ['No delivery thresholds are currently breached in this channel.']
      : [];
  }

  function filterChannelState(
    state: DeliveryThresholdChannelState,
    mutedIds: Set<string>,
  ): DeliveryThresholdChannelState {
    const alerts = state.alerts.filter((alert) => !mutedIds.has(alert.id));

    return {
      ...state,
      status: resolveAlertStatus(alerts),
      activeAlerts: alerts.length,
      warningAlerts: alerts.filter((alert) => alert.severity === 'warning').length,
      criticalAlerts: alerts.filter((alert) => alert.severity === 'critical').length,
      guidance: buildChannelGuidance(state.observed, alerts),
      alerts,
    };
  }

  function buildSummaryGuidance(
    observed: boolean,
    alerts: DeliveryThresholdAlert[],
    noisy: boolean,
    noisyTransitions: number,
    mutedCount: number,
  ): string[] {
    if (!observed) {
      return ['No remote delivery destinations are currently configured, so threshold posture is waiting on live traffic.'];
    }

    const guidance: string[] = [];
    if (alerts.length === 0) {
      guidance.push('No delivery thresholds are currently breached.');
    }
    if (mutedCount > 0) {
      guidance.push(`${mutedCount} active alert${mutedCount === 1 ? ' is' : 's are'} temporarily muted.`);
    }
    if (noisy) {
      guidance.push(`Delivery health changed ${noisyTransitions} times in the last 15 minutes. Review downstream stability or widen overly-chatty thresholds if the current posture is too noisy for operators.`);
    }

    return guidance;
  }

  function applyMutedAlerts(evaluation: DeliveryThresholdEvaluation): DeliveryThresholdEvaluation {
    pruneExpiredMutedAlerts();
    if (mutedAlerts.size === 0) {
      return evaluation;
    }

    const mutedIds = new Set(mutedAlerts.keys());
    const defaultChannel = filterChannelState(evaluation.channels.default, mutedIds);
    const auditChannel = filterChannelState(evaluation.channels.audit, mutedIds);
    const alerts = [...defaultChannel.alerts, ...auditChannel.alerts];
    const mutedCount = evaluation.alerts.length - alerts.length;
    const guidance = dedupeGuidance([
      ...defaultChannel.guidance,
      ...auditChannel.guidance,
      ...buildSummaryGuidance(
        evaluation.summary.observed,
        alerts,
        evaluation.summary.noisy,
        evaluation.summary.noisyTransitions,
        mutedCount,
      ),
    ]).slice(0, 6);

    return {
      ...evaluation,
      summary: {
        ...evaluation.summary,
        status: resolveAlertStatus(alerts),
        activeAlerts: alerts.length,
        warningAlerts: alerts.filter((alert) => alert.severity === 'warning').length,
        criticalAlerts: alerts.filter((alert) => alert.severity === 'critical').length,
        guidance: guidance.length > 0 ? guidance : ['No delivery thresholds are currently breached.'],
      },
      channels: {
        default: defaultChannel,
        audit: auditChannel,
      },
      alerts,
    };
  }

  function buildAlertsResponse(
    config: LoggingConfig,
    policy: LoggingPolicy,
    evaluation: DeliveryThresholdEvaluation | null,
    applyMuted = true,
  ): MetricsAlertsResponse {
    if (!evaluation) {
      return buildDefaultAlertsResponse(config, policy);
    }

    return {
      recommendations: getAlertRecommendations(policy.delivery.thresholds),
      ...(applyMuted ? applyMutedAlerts(evaluation) : evaluation),
    };
  }

  function buildAlertSnapshot(applyMuted = true): AlertSnapshot {
    const config = (ctx.logging?.getConfig() ?? {}) as LoggingConfig;
    const policy = normalizeConfig(config);
    const health = getDeliveryHealth();

    if (health) {
      ctx.metricsTracker.record(health);
    }

    const evaluation = health
      ? evaluateDeliveryThresholds({
        deliveryHealth: health,
        defaultPolicy: policy.delivery,
        auditPolicy: policy.audit.delivery,
        auditOverridesConfigured: !!config.audit?.delivery?.thresholds,
        transitions: ctx.metricsTracker.getTransitions(),
      })
      : null;

    return {
      config,
      policy,
      evaluation,
      response: buildAlertsResponse(config, policy, evaluation, applyMuted),
    };
  }

  function assertMuteDuration(durationMs: number): void {
    if (!Number.isFinite(durationMs) || durationMs < 1) {
      throw new AdminServiceError(400, 'Body must include a finite "durationMs" value greater than 0');
    }
  }

  function assertThresholdValue(value: number): void {
    if (!Number.isFinite(value) || value < 0) {
      throw new AdminServiceError(400, 'Body must include a finite "value" number greater than or equal to 0');
    }
  }

  function requireAlert(snapshot: AlertSnapshot, id: string): DeliveryThresholdAlert {
    const alert = snapshot.evaluation?.alerts.find((entry) => entry.id === id);
    if (!alert) {
      throw new AdminServiceError(404, `Metric alert "${id}" was not found in the current posture`);
    }

    return alert;
  }

  function ensureThresholds(
    config: LoggingConfig,
    channel: DeliveryThresholdAlert['channel'],
  ): DeliveryThresholdsConfig {
    if (channel === 'audit') {
      config.audit ??= {};
      config.audit.delivery ??= {};
      config.audit.delivery.thresholds ??= {};
      return config.audit.delivery.thresholds;
    }

    config.delivery ??= {};
    config.delivery.thresholds ??= {};
    return config.delivery.thresholds;
  }

  function updateSeverityThreshold<TThreshold extends SeverityThresholdConfig | DropRateThresholdConfig>(
    threshold: TThreshold | undefined,
    severity: DeliveryThresholdAlert['severity'],
    value: number,
  ): TThreshold {
    return {
      ...(threshold ?? {}),
      [severity]: value,
    } as TThreshold;
  }

  function buildThresholdPatchedConfig(
    config: LoggingConfig,
    alert: DeliveryThresholdAlert,
    value: number,
  ): LoggingConfig {
    const nextConfig = structuredClone(config);
    const thresholds = ensureThresholds(nextConfig, alert.channel);

    switch (alert.metric) {
      case 'queueDepthPct':
        thresholds.queueDepthPct = updateSeverityThreshold(thresholds.queueDepthPct, alert.severity, value);
        break;
      case 'spilloverDepthPct':
        thresholds.spilloverDepthPct = updateSeverityThreshold(thresholds.spilloverDepthPct, alert.severity, value);
        break;
      case 'consecutiveFailures':
        thresholds.consecutiveFailures = updateSeverityThreshold(thresholds.consecutiveFailures, alert.severity, value);
        break;
      case 'dropRatePct':
        thresholds.dropRatePct = updateSeverityThreshold(thresholds.dropRatePct, alert.severity, value);
        break;
      case 'replayLagMs':
        thresholds.replayLagMs = updateSeverityThreshold(thresholds.replayLagMs, alert.severity, value);
        break;
      case 'degradedDestinations':
        thresholds.degradedDestinations = updateSeverityThreshold(thresholds.degradedDestinations, alert.severity, value);
        break;
      default:
        throw new AdminServiceError(400, `Metric alert "${alert.id}" cannot update threshold "${alert.metric}"`);
    }

    return nextConfig;
  }

  function formatThresholdValue(value: number, unit: DeliveryThresholdAlert['unit']): string {
    if (unit === 'pct') {
      return `${value}%`;
    }

    if (unit === 'ms') {
      return `${value} ms`;
    }

    return String(value);
  }

  function toMetricLabel(metric: DeliveryThresholdAlert['metric']): string {
    switch (metric) {
      case 'queueDepthPct':
        return 'queue depth';
      case 'spilloverDepthPct':
        return 'spillover depth';
      case 'consecutiveFailures':
        return 'consecutive failures';
      case 'dropRatePct':
        return 'drop rate';
      case 'replayLagMs':
        return 'replay lag';
      case 'degradedDestinations':
        return 'degraded destinations';
      default:
        return metric;
    }
  }

  function buildThresholdChangeSummary(alert: DeliveryThresholdAlert, value: number): string {
    return `Adjusted ${alert.channel} ${toMetricLabel(alert.metric)} ${alert.severity} threshold to ${formatThresholdValue(value, alert.unit)}`;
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
      return buildAlertSnapshot().response;
    },

    muteAlert(id: string, durationMs: number): MetricsAlertsResponse {
      assertMuteDuration(durationMs);
      const snapshot = buildAlertSnapshot(false);
      requireAlert(snapshot, id);

      mutedAlerts.set(id, {
        expiresAt: Date.now() + durationMs,
      });

      return buildAlertSnapshot().response;
    },

    async updateAlertThreshold(
      id: string,
      value: number,
      authenticatedActor?: string,
    ): Promise<MetricsAlertsResponse> {
      assertThresholdValue(value);

      return mutationQueue.enqueue(async () => {
        const snapshot = buildAlertSnapshot(false);
        const alert = requireAlert(snapshot, id);
        if (alert.threshold === value) {
          return buildAlertsResponse(snapshot.config, snapshot.policy, snapshot.evaluation, true);
        }

        if (!ctx.logging) {
          throw new AdminServiceError(404, 'The logging plugin is unavailable');
        }

        const nextConfig = buildThresholdPatchedConfig(snapshot.config, alert, value);

        try {
          await ctx.logging.updateConfig(nextConfig, {
            source: 'admin-api',
            actor: authenticatedActor,
            changeSummary: buildThresholdChangeSummary(alert, value),
          });
        } catch (error) {
          throw new AdminServiceError(400, `Failed to update alert threshold: ${getErrorMessage(error)}`);
        }

        return buildAlertSnapshot().response;
      });
    },

    reset(): void {
      ctx.metricsTracker.clear();
      mutedAlerts.clear();
    },
  };
}
