import { validatePluginConfig } from '../../config/validator.js';
import type {
  RecipeApplyRequest,
  RecipeApplyResponse,
  RecipesListResponse,
} from '../../shared/api-types.js';
import { getBuiltInConfigRecipe, listBuiltInConfigRecipes } from '../recipes/library.js';
import { AdminServiceError } from './errors.js';
import type { PluginService } from './plugins.js';

export interface RecipesService {
  listRecipes(): RecipesListResponse;
  applyRecipe(request: RecipeApplyRequest, authenticatedActor?: string): Promise<RecipeApplyResponse>;
}

export function createRecipesService(pluginService: PluginService): RecipesService {
  return {
    listRecipes(): RecipesListResponse {
      return {
        recipes: listBuiltInConfigRecipes(),
      };
    },

    async applyRecipe(
      request: RecipeApplyRequest,
      authenticatedActor?: string,
    ): Promise<RecipeApplyResponse> {
      if (typeof request.recipeId !== 'string' || request.recipeId.trim().length === 0) {
        throw new AdminServiceError(400, 'Body must include a "recipeId"');
      }

      const recipe = getBuiltInConfigRecipe(request.recipeId);
      if (!recipe) {
        throw new AdminServiceError(404, `Recipe "${request.recipeId}" was not found`);
      }

      if (
        request.config !== undefined
        && (!request.config || typeof request.config !== 'object' || Array.isArray(request.config))
      ) {
        throw new AdminServiceError(400, 'Recipe config override must be a JSON object when provided');
      }

      const nextConfig = (request.config ?? recipe.config) as Record<string, unknown>;
      const validation = validatePluginConfig('logging', nextConfig);
      if (!validation.valid) {
        const details = validation.errors
          .map((error) => `${error.path}: ${error.message}`)
          .join('; ');
        throw new AdminServiceError(400, `Recipe config is invalid: ${details}`);
      }

      const response = await pluginService.applyConfigHistory('logging', {
        config: nextConfig,
        actor: request.actor,
        changeSummary: resolveRecipeChangeSummary(request, recipe.name),
      }, authenticatedActor);

      return {
        ...response,
        recipe: {
          id: recipe.id,
          name: recipe.name,
        },
      };
    },
  };
}

function resolveRecipeChangeSummary(request: RecipeApplyRequest, recipeName: string): string {
  if (typeof request.changeSummary === 'string' && request.changeSummary.trim().length > 0) {
    return request.changeSummary.trim();
  }

  if (request.config !== undefined) {
    return `Applied customized recipe "${recipeName}"`;
  }

  return `Applied recipe "${recipeName}"`;
}
