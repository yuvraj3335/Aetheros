import type { FastifyInstance } from 'fastify';
import type {
  ApiErrorResponse,
  RecipeApplyRequest,
  RecipeApplyResponse,
  RecipesListResponse,
} from '../../shared/api-types.js';
import {
  type AdminAuditLog,
  buildAdminMutationAuditContext,
  resolveAdminAuditAction,
} from '../audit-log.js';
import { sendApiError } from '../api-errors.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { PluginService } from '../services/plugins.js';
import type { RecipesService } from '../services/recipes.js';
import { sendServiceError } from './service-errors.js';

export function registerRecipeRoutes(
  app: FastifyInstance,
  services: {
    recipes: RecipesService;
    plugins: PluginService;
  },
  options: {
    auditLog?: AdminAuditLog;
  } = {},
): void {
  const auditLog = options.auditLog;

  app.get<{ Reply: RecipesListResponse | ApiErrorResponse }>('/recipes', {
    schema: getAdminRouteSchema('listRecipes'),
  }, async (_request, reply) => {
    try {
      return reply.send(services.recipes.listRecipes());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'list recipes' });
    }
  });

  app.post<{
    Body: RecipeApplyRequest;
    Reply: RecipeApplyResponse | ApiErrorResponse;
  }>('/recipes/apply', {
    schema: getAdminRouteSchema('applyRecipe'),
  }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(reply, {
        statusCode: 400,
        message: 'Request body must be a JSON object',
      });
    }

    try {
      const beforeConfig = auditLog?.enabled
        ? getLoggingRecipeAuditSnapshot(services.plugins)
        : null;
      const result = await services.recipes.applyRecipe(body, request.adminAuth?.actor);
      if (auditLog?.enabled) {
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request, result.recipe.id),
          before: beforeConfig,
          after: {
            recipe: result.recipe,
            config: result.config,
            revisionId: result.revision.id,
            currentRevisionId: result.configHistory.currentRevisionId,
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
}

function getLoggingRecipeAuditSnapshot(pluginService: PluginService): {
  plugin: string;
  enabled: boolean;
  config: Record<string, unknown>;
  currentRevisionId: string | null;
} {
  const detail = pluginService.getPluginDetail('logging');

  return {
    plugin: 'logging',
    enabled: detail.enabled,
    config: detail.config,
    currentRevisionId: detail.configHistory.currentRevisionId,
  };
}
