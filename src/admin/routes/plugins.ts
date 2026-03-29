import type { FastifyInstance } from 'fastify';
import type {
  AnyPluginDetailResponse,
  ApiErrorResponse,
  PluginConfigHistoryApplyRequest,
  PluginConfigHistoryDiffQuery,
  PluginConfigHistoryDiffResponse,
  PluginConfigHistoryListResponse,
  PluginConfigHistoryRevisionParams,
  PluginConfigHistoryRevisionResponse,
  PluginConfigMutationResponse,
  PluginConfigRollbackRequest,
  PluginConfigRollbackResponse,
  PluginConfigUpdateRequest,
  PluginNameParams,
  PluginPreflightRequest,
  PluginPreflightResponse,
  PluginsListResponse,
  PluginRuntimeActionParams,
  PluginRuntimeActionRequest,
  PluginToggleResponse,
} from '../../shared/api-types.js';
import { matchesIfNoneMatch } from '../http-cache.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { ConfigHistoryService } from '../services/config-history.js';
import type { PluginService } from '../services/plugins.js';
import { sendServiceError } from './service-errors.js';

export function registerPluginRoutes(
  app: FastifyInstance,
  services: {
    plugins: PluginService;
    configHistory: ConfigHistoryService;
  },
): void {
  app.get<{ Reply: PluginsListResponse | ApiErrorResponse }>('/plugins', {
    schema: getAdminRouteSchema('listPlugins'),
  }, async (_request, reply) => {
    try {
      return reply.send(services.plugins.listPlugins());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'list plugins' });
    }
  });

  app.get<{
    Params: PluginNameParams;
    Reply: AnyPluginDetailResponse | ApiErrorResponse;
  }>('/plugins/:name', {
    schema: getAdminRouteSchema('getPluginDetail'),
  }, async (request, reply) => {
    try {
      return reply.send(services.plugins.getPluginDetail(request.params.name));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.get<{
    Params: PluginNameParams;
    Reply: PluginConfigHistoryListResponse | ApiErrorResponse | '';
  }>('/plugins/:name/config/history', {
    schema: getAdminRouteSchema('listPluginConfigHistory'),
  }, async (request, reply) => {
    try {
      const etag = services.configHistory.getListEtag(request.params.name);
      reply.header('ETag', etag);
      if (matchesIfNoneMatch(request.headers['if-none-match'], etag)) {
        return reply.code(304).send('');
      }

      return reply.send(services.configHistory.listHistory(request.params.name));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.get<{
    Params: PluginNameParams;
    Querystring: PluginConfigHistoryDiffQuery;
    Reply: PluginConfigHistoryDiffResponse | ApiErrorResponse;
  }>(
    '/plugins/:name/config/history/diff',
    {
      schema: getAdminRouteSchema('diffPluginConfigHistory'),
    },
    async (request, reply) => {
      const fromToken = request.query.from;
      const toToken = request.query.to;
      if (!fromToken || !toToken) {
        return reply.status(400).send({
          error: 'Query params "from" and "to" are required',
        } satisfies ApiErrorResponse);
      }

      try {
        return reply.send(services.configHistory.getDiff(request.params.name, fromToken, toToken));
      } catch (error) {
        return sendServiceError(reply, error);
      }
    },
  );

  app.get<{
    Params: PluginConfigHistoryRevisionParams;
    Reply: PluginConfigHistoryRevisionResponse | ApiErrorResponse;
  }>(
    '/plugins/:name/config/history/:revisionId',
    {
      schema: getAdminRouteSchema('getPluginConfigHistoryRevision'),
    },
    async (request, reply) => {
      try {
        return reply.send(services.configHistory.getRevision(request.params.name, request.params.revisionId));
      } catch (error) {
        return sendServiceError(reply, error);
      }
    },
  );

  app.post<{
    Params: PluginRuntimeActionParams;
    Body: PluginRuntimeActionRequest | undefined;
    Reply: Record<string, unknown> | ApiErrorResponse;
  }>(
    '/plugins/:name/runtime/actions/:action',
    {
      schema: getAdminRouteSchema('runPluginRuntimeAction'),
    },
    async (request, reply) => {
      const body = request.body;
      if (body !== undefined && (typeof body !== 'object' || body === null || Array.isArray(body))) {
        return reply.status(400).send({
          error: 'Runtime action payload must be a JSON object when provided',
        } satisfies ApiErrorResponse);
      }

      try {
        return reply.send(await services.plugins.runRuntimeAction(
          request.params.name,
          request.params.action,
          body as Record<string, unknown> | undefined,
        ));
      } catch (error) {
        return sendServiceError(reply, error);
      }
    },
  );

  app.post<{
    Params: PluginNameParams;
    Body: PluginPreflightRequest | undefined;
    Reply: PluginPreflightResponse | Record<string, unknown> | ApiErrorResponse;
  }>(
    '/plugins/:name/preflight',
    {
      schema: getAdminRouteSchema('runPluginPreflight'),
    },
    async (request, reply) => {
      const body = request.body;
      if (body !== undefined && (typeof body !== 'object' || body === null || Array.isArray(body))) {
        return reply.status(400).send({
          error: 'Preflight payload must be a JSON object when provided',
        } satisfies ApiErrorResponse);
      }

      try {
        return reply.send(await services.plugins.runPreflight(
          request.params.name,
          body as Record<string, unknown> | undefined,
        ));
      } catch (error) {
        return sendServiceError(reply, error);
      }
    },
  );

  app.put<{
    Params: PluginNameParams;
    Body: PluginConfigUpdateRequest;
    Reply: PluginConfigMutationResponse | ApiErrorResponse;
  }>(
    '/plugins/:name/config',
    {
      schema: getAdminRouteSchema('updatePluginConfig'),
    },
    async (request, reply) => {
      const newConfig = request.body;
      if (!newConfig || typeof newConfig !== 'object' || Array.isArray(newConfig)) {
        return reply.status(400).send({
          error: 'Request body must be a JSON object',
        } satisfies ApiErrorResponse);
      }

      try {
        return reply.send(await services.plugins.updatePluginConfig(request.params.name, newConfig, {
          source: 'admin-api',
          actor: request.adminAuth?.actor,
        }));
      } catch (error) {
        return sendServiceError(reply, error);
      }
    },
  );

  app.post<{
    Params: PluginNameParams;
    Body: PluginConfigHistoryApplyRequest;
    Reply: PluginConfigMutationResponse | ApiErrorResponse;
  }>(
    '/plugins/:name/config/history/apply',
    {
      schema: getAdminRouteSchema('applyPluginConfigHistory'),
    },
    async (request, reply) => {
      const body = request.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return reply.status(400).send({
          error: 'Request body must be a JSON object',
        } satisfies ApiErrorResponse);
      }

      try {
        return reply.send(await services.plugins.applyConfigHistory(
          request.params.name,
          body,
          request.adminAuth?.actor,
        ));
      } catch (error) {
        return sendServiceError(reply, error);
      }
    },
  );

  app.post<{
    Params: PluginConfigHistoryRevisionParams;
    Body: PluginConfigRollbackRequest | undefined;
    Reply: PluginConfigRollbackResponse | ApiErrorResponse;
  }>(
    '/plugins/:name/config/history/:revisionId/rollback',
    {
      schema: getAdminRouteSchema('rollbackPluginConfigHistory'),
    },
    async (request, reply) => {
      const body = request.body;
      if (body !== undefined && (typeof body !== 'object' || body === null || Array.isArray(body))) {
        return reply.status(400).send({
          error: 'Rollback payload must be a JSON object when provided',
        } satisfies ApiErrorResponse);
      }

      try {
        return reply.send(await services.plugins.rollbackConfig(
          request.params.name,
          request.params.revisionId,
          body,
          request.adminAuth?.actor,
        ));
      } catch (error) {
        return sendServiceError(reply, error);
      }
    },
  );

  app.post<{
    Params: PluginNameParams;
    Reply: PluginToggleResponse | ApiErrorResponse;
  }>('/plugins/:name/enable', {
    schema: getAdminRouteSchema('enablePlugin'),
  }, async (request, reply) => {
    try {
      return reply.send(await services.plugins.setEnabledState(request.params.name, true));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.post<{
    Params: PluginNameParams;
    Reply: PluginToggleResponse | ApiErrorResponse;
  }>('/plugins/:name/disable', {
    schema: getAdminRouteSchema('disablePlugin'),
  }, async (request, reply) => {
    try {
      return reply.send(await services.plugins.setEnabledState(request.params.name, false));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });
}
