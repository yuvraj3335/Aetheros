import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type {
  ApiErrorResponse,
  CapabilitiesResponse,
  OperatorUiHtmlResponse,
} from '../../shared/api-types.js';
import type { AdminConfig } from '../../config/schema.js';
import { matchesIfNoneMatch } from '../http-cache.js';
import {
  buildAdminOidcLoginHref,
  isAdminOidcConfigured,
  readAdminOidcSessionIdentity,
} from '../oidc-auth.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { UiService } from '../services/ui.js';
import { getOperatorUiUnavailableHtml, hasBuiltOperatorUi } from '../ui-static.js';
import { sendServiceError } from './service-errors.js';

export function registerUiRoutes(
  app: FastifyInstance,
  uiService: UiService,
  options: {
    getAdminConfig?: () => AdminConfig | undefined;
    getAdminOidcSessionNamespace?: () => string;
  } = {},
): void {
  async function sendOperatorUi(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    if (!hasBuiltOperatorUi()) {
      return reply
        .code(503)
        .type('text/html; charset=utf-8')
        .send(getOperatorUiUnavailableHtml());
    }

    const adminConfig = options.getAdminConfig?.();
    if (
      isAdminOidcConfigured(adminConfig)
      && !(await readAdminOidcSessionIdentity(request, reply, adminConfig, {
        sessionNamespace: options.getAdminOidcSessionNamespace?.(),
      }))
    ) {
      return reply.redirect(buildAdminOidcLoginHref(request.url), 302);
    }

    return reply.type('text/html; charset=utf-8').sendFile('index.html');
  }

  app.get<{ Reply: CapabilitiesResponse | ApiErrorResponse | '' }>('/capabilities', {
    schema: getAdminRouteSchema('getCapabilities'),
  }, async (request, reply) => {
    try {
      const capabilities = uiService.getCapabilitiesDocument();
      reply.header('ETag', capabilities.etag);
      if (matchesIfNoneMatch(request.headers['if-none-match'], capabilities.etag)) {
        return reply.code(304).send('');
      }

      return reply.send(capabilities.body);
    } catch (error) {
      return sendServiceError(reply, error, { action: 'fetch capabilities' });
    }
  });

  app.get<{ Reply: OperatorUiHtmlResponse }>('/ui', {
    schema: getAdminRouteSchema('getOperatorUiHtml'),
  }, async (request, reply) => sendOperatorUi(request, reply));

  app.get<{ Reply: OperatorUiHtmlResponse }>('/ui-legacy', {
    schema: getAdminRouteSchema('getLegacyOperatorUiHtml'),
  }, async (request, reply) => sendOperatorUi(request, reply));

  app.get('/ui/*', async (request, reply) => {
    const pathOnly = request.url.split('?')[0] ?? '/ui';
    const requestedPath = decodeURIComponent(pathOnly.slice('/ui/'.length));

    if (requestedPath.startsWith('assets/')) {
      return reply.sendFile(requestedPath);
    }

    return sendOperatorUi(request, reply);
  });

  app.get('/ui-legacy/*', async (request, reply) => sendOperatorUi(request, reply));
}
