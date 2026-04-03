import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthoringGuide, AuthoringStatStrip } from '../components/authoring.js';
import { Button, CodeBlock, EmptyState, Field, Notice, PageHeader, TextArea, TextInput } from '../components/ui.js';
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
    <div className="page-layout discovery-page">
      <PageHeader
        {...withHelpId({
          eyebrow: 'Discovery',
          title: 'Recipes',
          subtitle: 'Scenario-driven logging bundles that move you from a known outcome to a safe starting configuration without a blank editor.',
        }, 'config-recipes')}
      />

      <AuthoringStatStrip
        className="discovery-stat-strip"
        stats={[
          {
            label: 'Recipe paths',
            value: recipes.length,
            detail: 'Validated starting bundles across local dev, partner delivery, compliance, and high-volume production.',
          },
          {
            label: 'Preview modes',
            value: 'Stock + custom',
            detail: 'Stay on the shipped recipe or open the JSON bundle before apply when you need to tailor it.',
          },
          {
            label: 'Apply safety',
            value: 'Config history',
            detail: 'Recipe apply still runs through PlugCore\'s normal validation and revision trail instead of a side path.',
          },
        ]}
      />

      {recipes.length === 0 ? (
        <EmptyState
          title={recipesQuery.isLoading ? 'Loading recipes.' : 'Recipes unavailable.'}
          message="PlugCore has not exposed the built-in recipe catalog yet."
        />
      ) : (
        <>
          <section className="discovery-lead-layout">
            <section className="discovery-focus-card discovery-lead-panel">
              <div className="discovery-section-heading">
                <div>
                  <p className="eyebrow">Scenario library</p>
                  <h2>Pick the outcome you want</h2>
                </div>
              </div>
              <p className="muted-copy">
                Choose a scenario, review the generated bundle, then apply or export it through the same
                safe path as any other config change.
              </p>
              <ol className="discovery-sequence-list">
                <li className="discovery-sequence-item">
                  <strong>Start from the scenario, not from a blank config</strong>
                  <p className="muted-copy">Datadog, Elastic, Loki, OTLP, audit, and local development bundles are ready to preview immediately.</p>
                </li>
                <li className="discovery-sequence-item">
                  <strong>Inspect the exact bundle before you commit anything</strong>
                  <p className="muted-copy">Stay on the shipped recipe, export it as YAML, or switch into JSON customization when you need to tune the starting point.</p>
                </li>
                <li className="discovery-sequence-item">
                  <strong>Apply through the same audited workflow</strong>
                  <p className="muted-copy">Recipe apply creates the same config-history record as a manual edit, so the workflow stays reviewable.</p>
                </li>
              </ol>
              <div className="discovery-quick-links">
                <Link className="docs-link" to="/setup">Open Setup</Link>
                <Link className="button button-ghost" to="/outputs">Inspect Outputs</Link>
                <Link className="button button-ghost" to="/learn">Open Learn hub</Link>
              </div>
            </section>

            <AuthoringGuide
              eyebrow="Selected recipe"
              title={selectedRecipe?.name ?? 'Choose a scenario'}
              summary={selectedRecipe?.description ?? 'Select a recipe to review its full bundle, change summary, and export/apply path.'}
              className="discovery-guide-rail"
              facts={[
                { label: 'Recipes', value: recipes.length },
                { label: 'Mode', value: customizeMode ? 'Customized preview' : 'Stock preview' },
                { label: 'Enables', value: selectedRecipe?.enables.length ?? 0 },
              ]}
              actions={selectedRecipe ? (
                <Link className="button button-ghost" to="/configuration">Open Configuration</Link>
              ) : undefined}
            >
              {selectedRecipe ? (
                <div className="discovery-inline-list">
                  {selectedRecipe.enables.map((entry) => (
                    <span key={entry} className="discovery-inline-meta">{entry}</span>
                  ))}
                </div>
              ) : null}
            </AuthoringGuide>
          </section>

          <section className="discovery-workspace-layout recipe-workspace-layout">
            <section className="discovery-focus-card recipe-selection-panel">
              <div className="discovery-section-heading">
                <div>
                  <p className="eyebrow">Scenario library</p>
                  <h2>Compare starting points</h2>
                </div>
                <span className="discovery-inline-meta">{recipes.length} recipes</span>
              </div>
              <div className="recipe-selection-list">
                {recipes.map((recipe) => {
                  const selected = recipe.id === selectedRecipeId;

                  return (
                    <article
                      key={recipe.id}
                      className={selected ? 'recipe-selection-row recipe-selection-row-active' : 'recipe-selection-row'}
                    >
                      <div className="recipe-selection-main">
                        <div className="recipe-selection-heading">
                          <h3>{recipe.name}</h3>
                          <span className="discovery-inline-meta">{selected ? 'Previewing' : 'Ready'}</span>
                        </div>
                        <p className="muted-copy">{recipe.description}</p>
                        <ul className="feature-list">
                          {recipe.enables.map((entry) => (
                            <li key={entry}>{entry}</li>
                          ))}
                        </ul>
                      </div>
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
                    </article>
                  );
                })}
              </div>
            </section>

            {selectedRecipe ? (
              <section className="discovery-focus-card recipe-preview-panel">
                <div className="discovery-section-heading">
                  <div>
                    <p className="eyebrow">Selected preview</p>
                    <h2>{selectedRecipe.name}</h2>
                    <p className="muted-copy">{selectedRecipe.description}</p>
                  </div>
                </div>
                <div className="discovery-preview-stack">
                  <Notice tone="info">
                    Quick apply keeps you on the stock recipe. Customize before applying opens the full JSON
                    bundle so you can tweak it first.
                  </Notice>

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
                </div>
              </section>
            ) : null}
          </section>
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
