import type { FastifyInstance } from 'fastify';
import type {
  ApiErrorResponse,
  AuditEntriesQuery,
  AuditEntriesResponse,
} from '../../shared/api-types.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { AuditService } from '../services/audit.js';
import { sendServiceError } from './service-errors.js';

export function registerAuditRoutes(
  app: FastifyInstance,
  auditService: AuditService,
): void {
  app.get<{
    Querystring: AuditEntriesQuery;
    Reply: AuditEntriesResponse | ApiErrorResponse;
  }>('/audit', {
    schema: getAdminRouteSchema('getAuditEntries'),
  }, async (request, reply) => {
    try {
      return reply.send(await auditService.getEntries(request.query));
    } catch (error) {
      return sendServiceError(reply, error, { action: 'fetch admin audit entries' });
    }
  });
}
