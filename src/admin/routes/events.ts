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
import { getAdminRouteSchema } from '../openapi.js';
import type { EventsService } from '../services/events.js';
import { sendServiceError } from './service-errors.js';

export function registerEventRoutes(app: FastifyInstance, eventsService: EventsService): void {
  app.get<{
    Querystring: EventsRecentQuery;
    Reply: EventsRecentResponse | ApiErrorResponse;
  }>('/events/recent', {
    schema: getAdminRouteSchema('getRecentEvents'),
  }, async (request, reply) => {
    try {
      return reply.send(await eventsService.getRecentEvents(request.query));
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
      return reply.send(await eventsService.getAggregateEvents(request.query));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.delete<{ Reply: EventsClearResponse | ApiErrorResponse }>('/events', {
    schema: getAdminRouteSchema('clearRecentEvents'),
  }, async (_request, reply) => {
    try {
      return reply.send(await eventsService.clearRecentEvents());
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
      return reply.code(400).send({
        error: 'Simulation request body must be a JSON object',
      } satisfies ApiErrorResponse);
    }

    try {
      return reply.send(await eventsService.simulateEvent(body));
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
      return reply.code(400).send({
        error: 'Privacy preview request body must be a JSON object',
      } satisfies ApiErrorResponse);
    }

    try {
      return reply.send(await eventsService.previewPrivacy(body));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });
}
