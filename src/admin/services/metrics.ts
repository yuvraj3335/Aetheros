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
import type { DistributionSummary, RequestMetricsSnapshot } from '../../core/request-metrics.js';
import type { RuntimeMetricsSnapshot } from '../../telemetry/runtime-metrics.js';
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

function pushMetric(
  metrics: DeliveryMetricsSnapshot['metrics'],
  entry: DeliveryMetricsSnapshot['metrics'][number],
): void {
  metrics.push(entry);
}

function pushCounter(
  metrics: DeliveryMetricsSnapshot['metrics'],
  name: string,
  help: string,
  labels: Record<string, string>,
  value: number,
): void {
  pushMetric(metrics, {
    name,
    type: 'counter',
    help,
    labels,
    value,
  });
}

function pushGauge(
  metrics: DeliveryMetricsSnapshot['metrics'],
  name: string,
  help: string,
  labels: Record<string, string>,
  value: number,
): void {
  pushMetric(metrics, {
    name,
    type: 'gauge',
    help,
    labels,
    value,
  });
}

function formatWindowLabel(windowMs: number): string {
  return `${Math.max(1, Math.round(windowMs / 1_000))}s`;
}

function appendDistributionMetrics(
  metrics: DeliveryMetricsSnapshot['metrics'],
  options: {
    baseName: string;
    help: string;
    quantileName: string;
    avgName: string;
    maxName: string;
    summary: DistributionSummary;
    labels?: Record<string, string>;
  },
): void {
  const labels = options.labels ?? {};

  pushCounter(
    metrics,
    `${options.baseName}_count`,
    `${options.help} count since process start`,
    labels,
    options.summary.count,
  );
  pushCounter(
    metrics,
    `${options.baseName}_sum`,
    `${options.help} sum since process start`,
    labels,
    options.summary.sum,
  );

  for (const bucket of options.summary.buckets) {
    pushCounter(
      metrics,
      `${options.baseName}_bucket`,
      `${options.help} cumulative bucket counts since process start`,
      {
        ...labels,
        le: bucket.le === null ? '+Inf' : String(bucket.le),
      },
      bucket.count,
    );
  }

  const quantiles: Array<{ label: string; value: number | null }> = [
    { label: '0.5', value: options.summary.p50 },
    { label: '0.95', value: options.summary.p95 },
    { label: '0.99', value: options.summary.p99 },
  ];

  for (const quantile of quantiles) {
    if (quantile.value === null) {
      continue;
    }

    pushGauge(
      metrics,
      options.quantileName,
      `${options.help} quantiles over the rolling request window`,
      {
        ...labels,
        quantile: quantile.label,
      },
      quantile.value,
    );
  }

  if (options.summary.avg !== null) {
    pushGauge(
      metrics,
      options.avgName,
      `${options.help} average over the rolling request window`,
      labels,
      options.summary.avg,
    );
  }

  if (options.summary.max !== null) {
    pushGauge(
      metrics,
      options.maxName,
      `${options.help} maximum over the rolling request window`,
      labels,
      options.summary.max,
    );
  }
}

function appendRequestMetrics(
  metrics: DeliveryMetricsSnapshot['metrics'],
  snapshot: RequestMetricsSnapshot | null | undefined,
): void {
  if (!snapshot) {
    return;
  }

  const windowLabel = formatWindowLabel(snapshot.windowMs);

  pushGauge(
    metrics,
    'aetheros_proxy_request_rate_per_second',
    'Completed proxied requests per second over the rolling request window',
    { window: windowLabel },
    snapshot.requestRatePerSecond,
  );

  for (const entry of snapshot.requestsByMethodStatus) {
    pushCounter(
      metrics,
      'aetheros_proxy_requests_total',
      'Total completed proxied requests since process start',
      {
        method: entry.method,
        status_class: entry.statusClass,
      },
      entry.count,
    );
  }

  appendDistributionMetrics(metrics, {
    baseName: 'aetheros_proxy_response_duration_ms',
    help: 'Proxy response duration in milliseconds',
    quantileName: 'aetheros_proxy_response_duration_quantile_ms',
    avgName: 'aetheros_proxy_response_duration_avg_ms',
    maxName: 'aetheros_proxy_response_duration_max_ms',
    summary: snapshot.responseDurationMs,
  });

  appendDistributionMetrics(metrics, {
    baseName: 'aetheros_proxy_body_size_bytes',
    help: 'Proxy request body size in bytes',
    quantileName: 'aetheros_proxy_body_size_quantile_bytes',
    avgName: 'aetheros_proxy_body_size_avg_bytes',
    maxName: 'aetheros_proxy_body_size_max_bytes',
    summary: snapshot.requestBodyBytes,
    labels: { direction: 'request' },
  });

  appendDistributionMetrics(metrics, {
    baseName: 'aetheros_proxy_body_size_bytes',
    help: 'Proxy response body size in bytes',
    quantileName: 'aetheros_proxy_body_size_quantile_bytes',
    avgName: 'aetheros_proxy_body_size_avg_bytes',
    maxName: 'aetheros_proxy_body_size_max_bytes',
    summary: snapshot.responseBodyBytes,
    labels: { direction: 'response' },
  });

  for (const error of snapshot.errors) {
    pushCounter(
      metrics,
      'aetheros_proxy_errors_total',
      'Total proxied request outcomes classified as errors since process start',
      {
        category: error.category,
      },
      error.total,
    );
    pushGauge(
      metrics,
      'aetheros_proxy_error_rate',
      'Rolling proxied request error rate by category',
      {
        category: error.category,
        window: windowLabel,
      },
      error.rate,
    );
  }

  for (const hook of snapshot.hookTimings) {
    const labels = {
      plugin: hook.plugin,
      hook: hook.hook,
    };

    pushCounter(
      metrics,
      'aetheros_plugin_hook_calls_total',
      'Total plugin hook executions since process start',
      labels,
      hook.count,
    );
    pushCounter(
      metrics,
      'aetheros_plugin_hook_errors_total',
      'Total plugin hook failures since process start',
      labels,
      hook.errors,
    );

    const quantiles: Array<{ quantile: string; value: number | null }> = [
      { quantile: '0.5', value: hook.p50Ms },
      { quantile: '0.95', value: hook.p95Ms },
      { quantile: '0.99', value: hook.p99Ms },
    ];

    for (const quantile of quantiles) {
      if (quantile.value === null) {
        continue;
      }

      pushGauge(
        metrics,
        'aetheros_plugin_hook_duration_quantile_ms',
        'Plugin hook duration quantiles over the rolling request window',
        {
          ...labels,
          quantile: quantile.quantile,
        },
        quantile.value,
      );
    }

    if (hook.avgMs !== null) {
      pushGauge(
        metrics,
        'aetheros_plugin_hook_duration_avg_ms',
        'Average plugin hook duration over the rolling request window',
        labels,
        hook.avgMs,
      );
    }

    if (hook.maxMs !== null) {
      pushGauge(
        metrics,
        'aetheros_plugin_hook_duration_max_ms',
        'Maximum plugin hook duration over the rolling request window',
        labels,
        hook.maxMs,
      );
    }
  }
}

function appendRuntimeMetrics(
  metrics: DeliveryMetricsSnapshot['metrics'],
  snapshot: RuntimeMetricsSnapshot | null | undefined,
): void {
  if (!snapshot) {
    return;
  }

  const windowLabel = formatWindowLabel(snapshot.windowMs);

  appendDistributionMetrics(metrics, {
    baseName: 'aetheros_config_load_duration_ms',
    help: 'Configuration load duration in milliseconds',
    quantileName: 'aetheros_config_load_duration_quantile_ms',
    avgName: 'aetheros_config_load_duration_avg_ms',
    maxName: 'aetheros_config_load_duration_max_ms',
    summary: snapshot.configLoadDurationMs,
  });

  appendDistributionMetrics(metrics, {
    baseName: 'aetheros_rule_evaluation_duration_ms',
    help: 'Rule engine evaluation duration in milliseconds',
    quantileName: 'aetheros_rule_evaluation_duration_quantile_ms',
    avgName: 'aetheros_rule_evaluation_duration_avg_ms',
    maxName: 'aetheros_rule_evaluation_duration_max_ms',
    summary: snapshot.ruleEvaluationDurationMs,
  });

  for (const scope of snapshot.validation.scopes) {
    pushCounter(
      metrics,
      'aetheros_config_validation_errors_total',
      'Total configuration validation errors observed since process start',
      { scope: scope.scope },
      scope.totalErrors,
    );
  }

  pushCounter(
    metrics,
    'aetheros_logging_policy_cache_hits_total',
    'Total logging policy cache hits since process start',
    {},
    snapshot.policyCache.hits,
  );
  pushCounter(
    metrics,
    'aetheros_logging_policy_cache_misses_total',
    'Total logging policy cache misses since process start',
    {},
    snapshot.policyCache.misses,
  );
  if (snapshot.policyCache.hitRate !== null) {
    pushGauge(
      metrics,
      'aetheros_logging_policy_cache_hit_rate',
      'Rolling logging policy cache hit rate',
      { window: windowLabel },
      snapshot.policyCache.hitRate,
    );
  }

  for (const mutation of snapshot.configMutations.kinds) {
    pushCounter(
      metrics,
      'aetheros_config_mutations_total',
      'Total successful config mutations since process start',
      { kind: mutation.kind },
      mutation.count,
    );
  }
  pushCounter(
    metrics,
    'aetheros_config_rollbacks_total',
    'Total successful config rollbacks since process start',
    {},
    snapshot.configMutations.rollbacks,
  );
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

  function buildMetricsSnapshot(): DeliveryMetricsSnapshot {
    const health = getDeliveryHealth();
    const requestMetrics = ctx.requestMetrics?.getSnapshot() ?? null;
    const runtimeMetrics = ctx.runtimeMetrics?.getSnapshot() ?? null;

    if (!health) {
      const snapshot = {
        timestamp: new Date().toISOString(),
        uptime: ctx.getUptime(),
        overallHealth: 'unconfigured',
        overallPressure: 'idle',
        metrics: [],
        recentTransitions: [],
      } satisfies DeliveryMetricsSnapshot;

      appendRequestMetrics(snapshot.metrics, requestMetrics);
      appendRuntimeMetrics(snapshot.metrics, runtimeMetrics);
      return snapshot;
    }

    ctx.metricsTracker.record(health);
    const sampling = getSamplingInput();
    const snapshot = extractMetrics(health, ctx.getUptime(), ctx.metricsTracker.getTransitions(), sampling);
    appendRequestMetrics(snapshot.metrics, requestMetrics);
    appendRuntimeMetrics(snapshot.metrics, runtimeMetrics);
    return snapshot;
  }

  return {
    getPrometheusMetrics(): MetricsPrometheusResponse {
      return toPrometheusText(buildMetricsSnapshot());
    },

    getMetricsJson(): MetricsJsonResponse {
      return buildMetricsSnapshot();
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
          ctx.runtimeMetrics?.recordConfigMutation('threshold-update');
        } catch (error) {
          throw new AdminServiceError(400, `Failed to update alert threshold: ${getErrorMessage(error)}`);
        }

        return buildAlertSnapshot().response;
      });
    },

    reset(): void {
      ctx.metricsTracker.clear();
      ctx.requestMetrics?.clear();
      ctx.runtimeMetrics?.clear();
      mutedAlerts.clear();
    },
  };
}
