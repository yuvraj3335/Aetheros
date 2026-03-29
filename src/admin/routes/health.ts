import type { FastifyInstance } from 'fastify';
import type { ApiErrorResponse, HealthResponse } from '../../shared/api-types.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { HealthService } from '../services/health.js';
import { sendServiceError } from './service-errors.js';

export function registerHealthRoutes(app: FastifyInstance, healthService: HealthService): void {
  app.get<{ Reply: HealthResponse | ApiErrorResponse }>('/health', {
    schema: getAdminRouteSchema('getHealth'),
  }, async (_request, reply) => {
    try {
      return reply.send(healthService.getHealth());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'fetch health status' });
    }
  });
}
