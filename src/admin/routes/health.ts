import type { FastifyInstance } from 'fastify';
import type { HealthResponse } from '../../shared/api-types.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { HealthService } from '../services/health.js';

export function registerHealthRoutes(app: FastifyInstance, healthService: HealthService): void {
  app.get<{ Reply: HealthResponse }>('/health', {
    schema: getAdminRouteSchema('getHealth'),
  }, async () => healthService.getHealth());
}
