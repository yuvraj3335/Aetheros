import type { FastifyInstance } from 'fastify';
import type {
  MetricsAlertsResponse,
  MetricsJsonResponse,
  MetricsPrometheusResponse,
  MetricsTransitionsQuery,
  MetricsTransitionsResponse,
} from '../../shared/api-types.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { MetricsService } from '../services/metrics.js';

export function registerMetricsRoutes(app: FastifyInstance, metricsService: MetricsService): void {
  app.get<{ Reply: MetricsPrometheusResponse }>('/metrics', {
    schema: getAdminRouteSchema('getPrometheusMetrics'),
  }, async (_request, reply) => (
    reply
      .type('text/plain; version=0.0.4; charset=utf-8')
      .send(metricsService.getPrometheusMetrics())
  ));

  app.get<{ Reply: MetricsJsonResponse }>('/metrics/json', {
    schema: getAdminRouteSchema('getMetricsJson'),
  }, async (_request, reply) => (
    reply.send(metricsService.getMetricsJson())
  ));

  app.get<{
    Querystring: MetricsTransitionsQuery;
    Reply: MetricsTransitionsResponse;
  }>('/metrics/transitions', {
    schema: getAdminRouteSchema('getMetricTransitions'),
  }, async (request, reply) => (
    reply.send(metricsService.getTransitions(request.query.since))
  ));

  app.get<{ Reply: MetricsAlertsResponse }>('/metrics/alerts', {
    schema: getAdminRouteSchema('getMetricAlerts'),
  }, async () => metricsService.getAlerts());
}

export function resetMetricsTracker(metricsService?: MetricsService): void {
  metricsService?.reset();
}
