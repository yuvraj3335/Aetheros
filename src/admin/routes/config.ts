import type { FastifyInstance } from 'fastify';
import type {
  ApiErrorResponse,
  ConfigGetResponse,
  ConfigUpdateRequest,
  ConfigUpdateResponse,
} from '../../shared/api-types.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { ConfigService } from '../services/config.js';
import { resolveRuntimeConfigUpdate } from '../services/config.js';
import { sendServiceError } from './service-errors.js';

export function registerConfigRoutes(app: FastifyInstance, configService: ConfigService): void {
  app.get<{ Reply: ConfigGetResponse }>('/config', {
    schema: getAdminRouteSchema('getConfig'),
  }, async () => configService.getConfig());

  app.put<{
    Body: ConfigUpdateRequest;
    Reply: ConfigUpdateResponse | ApiErrorResponse;
  }>('/config', {
    schema: getAdminRouteSchema('updateConfig'),
  }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return reply.status(400).send({
        error: 'Request body must be a JSON object',
      } satisfies ApiErrorResponse);
    }

    try {
      const update = resolveRuntimeConfigUpdate(body);
      return reply.send(await configService.updateRuntimeConfig(update));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });
}
