import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, CodeBlock, EmptyState, Field, Notice, PageHeader, TextArea, TextInput } from '../components/ui.js';
import { useApplyRecipeMutation, useRecipesQuery } from '../hooks/use-operator-data.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import type { RecipesResponse } from '../types/api.js';

type ConfigRecipe = RecipesResponse['recipes'][number];

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

export function RecipesPage(): JSX.Element {
  const recipesQuery = useRecipesQuery();
  const applyMutation = useApplyRecipeMutation();
  const { pushToast } = useOperatorUiState();
  const recipes = recipesQuery.data?.recipes ?? [];
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [customizeMode, setCustomizeMode] = useState(false);
  const [configText, setConfigText] = useState('');
  const [changeSummary, setChangeSummary] = useState('');

  const selectedRecipe = useMemo(
    () => recipes.find((recipe) => recipe.id === selectedRecipeId) ?? null,
    [recipes, selectedRecipeId],
  );

  useEffect(() => {
    if (selectedRecipeId || recipes.length === 0) {
      return;
    }

    const firstRecipe = recipes[0];
    setSelectedRecipeId(firstRecipe.id);
    setCustomizeMode(false);
    setConfigText(JSON.stringify(firstRecipe.config, null, 2));
    setChangeSummary(defaultRecipeChangeSummary(firstRecipe, false));
  }, [recipes, selectedRecipeId]);

  const preview = useMemo(() => {
    if (!selectedRecipe) {
      return null;
    }

    if (!customizeMode) {
      return {
        config: selectedRecipe.config as Record<string, unknown>,
      };
    }

    const parsed = parseJsonText<Record<string, unknown>>(configText, 'Recipe config JSON');
    if (!parsed.ok) {
      return {
        error: parsed.error,
      };
    }

    return {
      config: parsed.value ?? {},
    };
  }, [configText, customizeMode, selectedRecipe]);

  const selectRecipe = (recipe: ConfigRecipe) => {
    setSelectedRecipeId(recipe.id);
    setCustomizeMode(false);
    setConfigText(JSON.stringify(recipe.config, null, 2));
    setChangeSummary(defaultRecipeChangeSummary(recipe, false));
  };

  const applyRecipe = async (recipe: ConfigRecipe, customized: boolean, summary?: string) => {
    const response = await applyMutation.mutateAsync({
      recipeId: recipe.id,
      actor: 'operator-ui',
      changeSummary: summary?.trim() || defaultRecipeChangeSummary(recipe, customized),
      ...(customized && preview && !('error' in preview) ? { config: preview.config } : {}),
    });

    if (response.ok) {
      pushToast(`${recipe.name} recipe applied.`, 'success');
      return;
    }

    pushToast(
      response.body && 'error' in response.body
        ? response.body.error
        : `Failed to apply ${recipe.name} recipe`,
      'error',
    );
  };

  const applySelectedRecipe = async () => {
    if (!selectedRecipe) {
      pushToast('Choose a recipe first.', 'error');
      return;
    }

    if (!preview || 'error' in preview) {
      pushToast(preview?.error ?? 'Recipe config JSON is invalid.', 'error');
      return;
    }

    await applyRecipe(selectedRecipe, customizeMode, changeSummary);
  };

  return (
    <div className="page-layout">
      <PageHeader
        {...withHelpId({
          title: 'Recipes',
          subtitle: 'Scenario-driven logging bundles you can preview, customize, and apply without starting from a blank config.',
        }, 'config-recipes')}
      />

      <Notice tone="info">
        Quick apply keeps you on the stock recipe. Customize before applying opens the full JSON bundle so you can tweak it first.
      </Notice>

      {recipes.length === 0 ? (
        <EmptyState
          title={recipesQuery.isLoading ? 'Loading recipes.' : 'Recipes unavailable.'}
          message="PlugCore has not exposed the built-in recipe catalog yet."
        />
      ) : (
        <>
          <div className="card-grid">
            {recipes.map((recipe) => {
              const selected = recipe.id === selectedRecipeId;

              return (
                <Card
                  key={recipe.id}
                  {...withHelpId({
                    title: recipe.name,
                    tone: selected ? 'info' : 'default',
                    actions: <Badge tone={selected ? 'info' : 'muted'}>{selected ? 'Previewing' : 'Ready'}</Badge>,
                  }, 'config-recipes')}
                >
                  <p className="muted-copy">{recipe.description}</p>
                  <ul className="compact-list">
                    {recipe.enables.map((entry) => (
                      <li key={entry}>{entry}</li>
                    ))}
                  </ul>
                  <div className="button-row">
                    <Button tone={selected ? 'primary' : 'default'} onClick={() => selectRecipe(recipe)}>
                      Preview {recipe.name}
                    </Button>
                    <Button
                      onClick={() => applyRecipe(recipe, false, defaultRecipeChangeSummary(recipe, false))}
                      disabled={applyMutation.isPending}
                    >
                      Apply {recipe.name}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          {selectedRecipe ? (
            <Card
              {...withHelpId({
                title: `Preview: ${selectedRecipe.name}`,
                subtitle: 'Review the full recipe bundle, export it, or switch into JSON editing before you apply it.',
              }, 'config-recipes')}
            >
              <p className="muted-copy">{selectedRecipe.description}</p>
              <ul className="compact-list">
                {selectedRecipe.enables.map((entry) => (
                  <li key={entry}>{entry}</li>
                ))}
              </ul>

              <Field {...withHelpId({ label: 'Change summary' }, 'config-recipes')}>
                <TextInput
                  value={changeSummary}
                  onChange={(event) => setChangeSummary(event.currentTarget.value)}
                  placeholder={`Apply ${selectedRecipe.name} recipe`}
                />
              </Field>

              {customizeMode ? (
                <Field {...withHelpId({ label: 'Recipe config JSON' }, 'config-recipes')}>
                  <TextArea
                    rows={20}
                    value={configText}
                    onChange={(event) => setConfigText(event.currentTarget.value)}
                  />
                </Field>
              ) : (
                <CodeBlock language="json" value={JSON.stringify(selectedRecipe.config, null, 2)} />
              )}

              {preview && 'error' in preview ? (
                <Notice tone="danger">{preview.error}</Notice>
              ) : null}

              <div className="button-row">
                <Button onClick={() => setCustomizeMode((current) => !current)}>
                  {customizeMode ? 'Use stock recipe preview' : 'Customize before applying'}
                </Button>
                <Button
                  disabled={!preview || ('error' in preview)}
                  onClick={() => {
                    if (!preview || 'error' in preview) {
                      return;
                    }

                    downloadLoggingConfig(
                      cloneLoggingConfig(preview.config as never),
                      `plugcore-${selectedRecipe.id}.yaml`,
                    );
                  }}
                >
                  Export YAML
                </Button>
                <Button tone="primary" disabled={applyMutation.isPending} onClick={applySelectedRecipe}>
                  {customizeMode
                    ? `Apply customized ${selectedRecipe.name} from preview`
                    : `Apply preview for ${selectedRecipe.name}`}
                </Button>
              </div>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}

function defaultRecipeChangeSummary(recipe: ConfigRecipe, customized: boolean): string {
  return customized
    ? `Applied customized recipe "${recipe.name}"`
    : `Applied recipe "${recipe.name}"`;
}
