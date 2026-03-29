import type { FastifyInstance } from 'fastify';
import type {
  ApiErrorResponse,
  RecipeApplyRequest,
  RecipeApplyResponse,
  RecipesListResponse,
} from '../../shared/api-types.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { RecipesService } from '../services/recipes.js';
import { sendServiceError } from './service-errors.js';

export function registerRecipeRoutes(app: FastifyInstance, recipesService: RecipesService): void {
  app.get<{ Reply: RecipesListResponse | ApiErrorResponse }>('/recipes', {
    schema: getAdminRouteSchema('listRecipes'),
  }, async (_request, reply) => {
    try {
      return reply.send(recipesService.listRecipes());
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
      return reply.status(400).send({
        error: 'Request body must be a JSON object',
      } satisfies ApiErrorResponse);
    }

    try {
      return reply.send(await recipesService.applyRecipe(body, request.adminAuth?.actor));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });
}
