import type { FastifyInstance } from 'fastify';
import type { CapabilitiesResponse, OperatorUiHtmlResponse } from '../../shared/api-types.js';
import { matchesIfNoneMatch } from '../http-cache.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { UiService } from '../services/ui.js';

export function registerUiRoutes(app: FastifyInstance, uiService: UiService): void {
  app.get<{ Reply: CapabilitiesResponse | '' }>('/capabilities', {
    schema: getAdminRouteSchema('getCapabilities'),
  }, async (request, reply) => {
    const capabilities = uiService.getCapabilitiesDocument();
    reply.header('ETag', capabilities.etag);
    if (matchesIfNoneMatch(request.headers['if-none-match'], capabilities.etag)) {
      return reply.code(304).send('');
    }

    return reply.send(capabilities.body);
  });

  app.get<{ Reply: OperatorUiHtmlResponse }>('/ui', {
    schema: getAdminRouteSchema('getOperatorUiHtml'),
  }, async (_request, reply) => (
    reply.type('text/html; charset=utf-8').send(uiService.getOperatorUiHtml())
  ));
}
