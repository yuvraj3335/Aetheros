import { describe, expect, it } from 'vitest';
import { createConfigHistoryService } from '../../../../src/admin/services/config-history.js';
import { createPluginService } from '../../../../src/admin/services/plugins.js';
import { createRecipesService } from '../../../../src/admin/services/recipes.js';
import { validatePluginConfig } from '../../../../src/config/validator.js';
import { createBaseConfig, createPluginCatalogWithLogging } from './helpers.js';

describe('recipes service', () => {
  it('returns built-in recipes that all pass logging validation', () => {
    const { plugins } = createPluginCatalogWithLogging();
    const configHistory = createConfigHistoryService({ plugins });
    const pluginService = createPluginService({ plugins, config: createBaseConfig() }, configHistory);
    const service = createRecipesService(pluginService);

    const recipes = service.listRecipes().recipes;

    expect(recipes).toHaveLength(7);
    expect(recipes.map((recipe) => recipe.id)).toEqual([
      'local-dev',
      'datadog',
      'elastic',
      'loki',
      'otlp-collector',
      'compliance-audit',
      'high-volume-production',
    ]);

    for (const recipe of recipes) {
      expect(validatePluginConfig('logging', recipe.config)).toEqual({
        valid: true,
        errors: [],
      });
    }
  });

  it('applies stock and customized recipes through logging config history', async () => {
    const { plugins } = createPluginCatalogWithLogging();
    const config = createBaseConfig();
    const configHistory = createConfigHistoryService({ plugins });
    const pluginService = createPluginService({ plugins, config }, configHistory);
    const service = createRecipesService(pluginService);

    await expect(service.applyRecipe({
      recipeId: 'datadog',
      actor: 'operator-ui',
    })).resolves.toMatchObject({
      ok: true,
      recipe: {
        id: 'datadog',
        name: 'Send to Datadog',
      },
      revision: expect.objectContaining({
        id: 'logging-cfg-2',
        source: 'operator-ui',
      }),
      config: expect.objectContaining({
        schemaProfile: 'ecs',
        outputs: expect.objectContaining({
          http: expect.arrayContaining([
            expect.objectContaining({
              profile: 'datadog',
            }),
          ]),
        }),
      }),
    });

    const stockRecipe = service.listRecipes().recipes.find((recipe) => recipe.id === 'local-dev');
    expect(stockRecipe).toBeDefined();

    const customizedConfig = JSON.parse(JSON.stringify(stockRecipe!.config)) as Record<string, unknown>;
    customizedConfig.service = {
      name: 'checkout-api',
      version: '2.1.0',
      environment: 'development',
    };

    await expect(service.applyRecipe({
      recipeId: 'local-dev',
      actor: 'operator-ui',
      config: customizedConfig,
      changeSummary: 'Tune Local Dev recipe for checkout debugging',
    })).resolves.toMatchObject({
      ok: true,
      recipe: {
        id: 'local-dev',
        name: 'Local Dev',
      },
      revision: expect.objectContaining({
        id: 'logging-cfg-3',
        changeSummary: 'Tune Local Dev recipe for checkout debugging',
      }),
      config: expect.objectContaining({
        preset: 'dev',
        service: expect.objectContaining({
          name: 'checkout-api',
        }),
      }),
    });

    expect(config.plugins.logging?.config).toMatchObject({
      preset: 'dev',
      service: expect.objectContaining({
        name: 'checkout-api',
      }),
    });
  });

  it('rejects unknown recipe ids', async () => {
    const { plugins } = createPluginCatalogWithLogging();
    const configHistory = createConfigHistoryService({ plugins });
    const pluginService = createPluginService({ plugins, config: createBaseConfig() }, configHistory);
    const service = createRecipesService(pluginService);

    await expect(service.applyRecipe({
      recipeId: 'not-real' as never,
    })).rejects.toMatchObject({
      statusCode: 404,
      message: 'Recipe "not-real" was not found',
    });
  });
});
