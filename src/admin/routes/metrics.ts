import type { FastifyInstance } from 'fastify';
import type {
  ApiErrorResponse,
  MetricsAlertMuteRequest,
  MetricsAlertThresholdUpdateRequest,
  MetricsAlertsResponse,
  MetricsJsonResponse,
  MetricsPrometheusResponse,
  MetricsTransitionsQuery,
  MetricsTransitionsResponse,
} from '../../shared/api-types.js';
import {
  type AdminAuditLog,
  buildAdminMutationAuditContext,
  resolveAdminAuditAction,
} from '../audit-log.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { MetricsService } from '../services/metrics.js';
import { sendServiceError } from './service-errors.js';

export function registerMetricsRoutes(
  app: FastifyInstance,
  metricsService: MetricsService,
  options: {
    auditLog?: AdminAuditLog;
  } = {},
): void {
  const auditLog = options.auditLog;

  app.get<{ Reply: MetricsPrometheusResponse | ApiErrorResponse }>('/metrics', {
    schema: getAdminRouteSchema('getPrometheusMetrics'),
  }, async (_request, reply) => {
    try {
      return reply
        .type('text/plain; version=0.0.4; charset=utf-8')
        .send(metricsService.getPrometheusMetrics());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'fetch Prometheus metrics' });
    }
  });

  app.get<{ Reply: MetricsJsonResponse | ApiErrorResponse }>('/metrics/json', {
    schema: getAdminRouteSchema('getMetricsJson'),
  }, async (_request, reply) => {
    try {
      return reply.send(metricsService.getMetricsJson());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'fetch JSON metrics' });
    }
  });

  app.get<{
    Querystring: MetricsTransitionsQuery;
    Reply: MetricsTransitionsResponse | ApiErrorResponse;
  }>('/metrics/transitions', {
    schema: getAdminRouteSchema('getMetricTransitions'),
  }, async (request, reply) => {
    try {
      return reply.send(metricsService.getTransitions(request.query.since));
    } catch (error) {
      return sendServiceError(reply, error, { action: 'fetch metric transitions' });
    }
  });

  app.get<{ Reply: MetricsAlertsResponse | ApiErrorResponse }>('/metrics/alerts', {
    schema: getAdminRouteSchema('getMetricAlerts'),
  }, async (_request, reply) => {
    try {
      return reply.send(metricsService.getAlerts());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'fetch metric alerts' });
    }
  });

  app.post<{
    Params: { id: string };
    Body: MetricsAlertMuteRequest;
    Reply: MetricsAlertsResponse | ApiErrorResponse;
  }>('/metrics/alerts/:id/mute', {
    schema: getAdminRouteSchema('muteMetricAlert'),
  }, async (request, reply) => {
    try {
      const beforeAlerts = auditLog?.enabled
        ? getMetricAlertAuditSnapshot(metricsService, request.params.id)
        : null;
      const result = metricsService.muteAlert(request.params.id, request.body.durationMs);
      if (auditLog?.enabled) {
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request, request.params.id),
          before: beforeAlerts,
          after: getMetricAlertAuditSnapshotFromResponse(result, request.params.id),
          sourceIp: auditContext.sourceIp,
          requestId: auditContext.requestId,
          operationId: auditContext.operationId,
          route: auditContext.route,
          method: auditContext.method,
        });
      }
      return reply.send(result);
    } catch (error) {
      return sendServiceError(reply, error, { action: 'mute metric alert' });
    }
  });

  app.patch<{
    Params: { id: string };
    Body: MetricsAlertThresholdUpdateRequest;
    Reply: MetricsAlertsResponse | ApiErrorResponse;
  }>('/metrics/alerts/:id/threshold', {
    schema: getAdminRouteSchema('updateMetricAlertThreshold'),
  }, async (request, reply) => {
    try {
      const beforeAlerts = auditLog?.enabled
        ? getMetricAlertAuditSnapshot(metricsService, request.params.id)
        : null;
      const result = await metricsService.updateAlertThreshold(
        request.params.id,
        request.body.value,
        request.adminAuth?.actor,
      );
      if (auditLog?.enabled) {
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request, request.params.id),
          before: beforeAlerts,
          after: getMetricAlertAuditSnapshotFromResponse(result, request.params.id),
          sourceIp: auditContext.sourceIp,
          requestId: auditContext.requestId,
          operationId: auditContext.operationId,
          route: auditContext.route,
          method: auditContext.method,
        });
      }
      return reply.send(result);
    } catch (error) {
      return sendServiceError(reply, error, { action: 'update metric alert threshold' });
    }
  });
}

export function resetMetricsTracker(metricsService?: MetricsService): void {
  metricsService?.reset();
}

function getMetricAlertAuditSnapshot(
  metricsService: MetricsService,
  alertId: string,
): {
  alertId: string;
  alert: ReturnType<MetricsService['getAlerts']>['alerts'][number] | null;
  summary: ReturnType<MetricsService['getAlerts']>['summary'];
} {
  const alerts = metricsService.getAlerts();
  return getMetricAlertAuditSnapshotFromResponse(alerts, alertId);
}

function getMetricAlertAuditSnapshotFromResponse(
  response: ReturnType<MetricsService['getAlerts']>,
  alertId: string,
): {
  alertId: string;
  alert: ReturnType<MetricsService['getAlerts']>['alerts'][number] | null;
  summary: ReturnType<MetricsService['getAlerts']>['summary'];
} {
  return {
    alertId,
    alert: response.alerts.find((alert) => alert.id === alertId) ?? null,
    summary: response.summary,
  };
}
