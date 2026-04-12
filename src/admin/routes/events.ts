import type { FastifyInstance } from 'fastify';
import type {
  ApiErrorResponse,
  EventsAggregateQuery,
  EventsAggregateResponse,
  EventsClearResponse,
  EventsPrivacyPreviewRequest,
  EventsPrivacyPreviewResponse,
  EventsRecentQuery,
  EventsRecentResponse,
  EventsSimulateRequest,
  EventsSimulateResponse,
} from '../../shared/api-types.js';
import {
  type AdminAuditLog,
  buildAdminMutationAuditContext,
  resolveAdminAuditAction,
} from '../audit-log.js';
import { sendApiError } from '../api-errors.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { PluginService } from '../services/plugins.js';
import type { EventsService } from '../services/events.js';
import { sendServiceError } from './service-errors.js';

export function registerEventRoutes(
  app: FastifyInstance,
  services: {
    events: EventsService;
    plugins: PluginService;
  },
  options: {
    auditLog?: AdminAuditLog;
  } = {},
): void {
  const auditLog = options.auditLog;

  app.get<{
    Querystring: EventsRecentQuery;
    Reply: EventsRecentResponse | ApiErrorResponse;
  }>('/events/recent', {
    schema: getAdminRouteSchema('getRecentEvents'),
  }, async (request, reply) => {
    try {
      return reply.send(await services.events.getRecentEvents(request.query));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.get<{
    Querystring: EventsAggregateQuery;
    Reply: EventsAggregateResponse | ApiErrorResponse;
  }>('/events/aggregate', {
    schema: getAdminRouteSchema('getAggregateEvents'),
  }, async (request, reply) => {
    try {
      return reply.send(await services.events.getAggregateEvents(request.query));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.delete<{ Reply: EventsClearResponse | ApiErrorResponse }>('/events', {
    schema: getAdminRouteSchema('clearRecentEvents'),
  }, async (request, reply) => {
    try {
      const beforeRuntime = auditLog?.enabled
        ? getLoggingRuntimeAuditSnapshot(services.plugins)
        : null;
      const result = await services.events.clearRecentEvents();
      if (auditLog?.enabled) {
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request),
          before: beforeRuntime,
          after: {
            ...getLoggingRuntimeAuditSnapshot(services.plugins),
            result,
          },
          sourceIp: auditContext.sourceIp,
          requestId: auditContext.requestId,
          operationId: auditContext.operationId,
          route: auditContext.route,
          method: auditContext.method,
        });
      }
      return reply.send(result);
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.post<{
    Body: EventsSimulateRequest;
    Reply: EventsSimulateResponse | ApiErrorResponse;
  }>('/events/simulate', {
    schema: getAdminRouteSchema('simulateEvent'),
  }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(reply, {
        statusCode: 400,
        message: 'Simulation request body must be a JSON object',
      });
    }

    try {
      return reply.send(await services.events.simulateEvent(body));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.post<{
    Body: EventsPrivacyPreviewRequest;
    Reply: EventsPrivacyPreviewResponse | ApiErrorResponse;
  }>('/events/privacy-preview', {
    schema: getAdminRouteSchema('previewPrivacy'),
  }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(reply, {
        statusCode: 400,
        message: 'Privacy preview request body must be a JSON object',
      });
    }

    try {
      return reply.send(await services.events.previewPrivacy(body));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });
}

function getLoggingRuntimeAuditSnapshot(
  pluginService: PluginService,
): {
  plugin: string;
  runtime: Record<string, unknown> | null;
} {
  const detail = pluginService.getPluginDetail('logging');

  return {
    plugin: 'logging',
    runtime: detail.runtime ?? null,
  };
}
