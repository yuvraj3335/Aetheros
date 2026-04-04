import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthoringGuide, AuthoringLeadBand, AuthoringStatStrip } from '../components/authoring.js';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import {
  Button,
  CodeBlock,
  DisclosureSection,
  EmptyState,
  Field,
  Notice,
  PageHeader,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { useApplyRecipeMutation, useRecipesQuery } from '../hooks/use-operator-data.js';
import { buildLearnTutorials, type LearnTutorial } from '../lib/learn.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { getOperatorRouteLabel } from '../navigation-model.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import type { RecipesResponse } from '../types/api.js';

type ConfigRecipe = RecipesResponse['recipes'][number];
type RecipeCollectionId = 'first-log' | 'partner-delivery' | 'guardrails';

interface RecipeCollectionDefinition {
  id: RecipeCollectionId;
  title: string;
  summary: string;
  comparisonLabel: string;
  recipeIds: string[];
}

interface RecipeCollection extends RecipeCollectionDefinition {
  recipes: ConfigRecipe[];
}

const RECIPE_COLLECTIONS: RecipeCollectionDefinition[] = [
  {
    id: 'first-log',
    title: 'See the first log',
    summary: 'Start with the fastest five-minute path when the job is confidence, visibility, and local proof.',
    comparisonLabel: 'Best for local validation',
    recipeIds: ['local-dev'],
  },
  {
    id: 'partner-delivery',
    title: 'Ship to a destination',
    summary: 'Compare managed delivery paths side by side before you commit to the transport, auth, and verification surface.',
    comparisonLabel: 'Best for managed delivery',
    recipeIds: ['datadog', 'elastic', 'loki', 'otlp-collector'],
  },
  {
    id: 'guardrails',
    title: 'Protect or scale production',
    summary: 'Choose the stricter audit posture or the heavier-volume baseline when safety and operational resilience matter most.',
    comparisonLabel: 'Best for production hardening',
    recipeIds: ['compliance-audit', 'high-volume-production'],
  },
];

const RECIPE_VERIFY_FALLBACKS: Record<string, { label: string; to: string }> = {
  'local-dev': { label: `Open ${getOperatorRouteLabel('/events')}`, to: '/events' },
  datadog: { label: `Open ${getOperatorRouteLabel('/delivery')}`, to: '/delivery' },
  elastic: { label: `Open ${getOperatorRouteLabel('/outputs')}`, to: '/outputs' },
  loki: { label: `Open ${getOperatorRouteLabel('/outputs')}`, to: '/outputs' },
  'otlp-collector': { label: `Open ${getOperatorRouteLabel('/delivery')}`, to: '/delivery' },
  'compliance-audit': { label: `Open ${getOperatorRouteLabel('/processing')}`, to: '/processing' },
  'high-volume-production': { label: `Open ${getOperatorRouteLabel('/channels')}`, to: '/channels' },
};

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

function getRecipeCollectionId(recipeId: string): RecipeCollectionId {
  const collection = RECIPE_COLLECTIONS.find((entry) => entry.recipeIds.includes(recipeId));
  return collection?.id ?? 'partner-delivery';
}

function buildRecipeCollections(recipes: ConfigRecipe[]): RecipeCollection[] {
  return RECIPE_COLLECTIONS
    .map((collection) => ({
      ...collection,
      recipes: collection.recipeIds
        .map((recipeId) => recipes.find((recipe) => recipe.id === recipeId) ?? null)
        .filter((recipe): recipe is ConfigRecipe => recipe !== null),
    }))
    .filter((collection) => collection.recipes.length > 0);
}

function getRecipeVerification(
  recipe: ConfigRecipe,
  tutorial: LearnTutorial | null,
): { label: string; to: string } {
  if (tutorial) {
    return {
      label: tutorial.verifyLabel,
      to: tutorial.verifyTo,
    };
  }

  return RECIPE_VERIFY_FALLBACKS[recipe.id] ?? {
    label: `Open ${getOperatorRouteLabel('/configuration')}`,
    to: '/configuration',
  };
}

function formatEnvRequirement(tutorial: LearnTutorial | null): string {
  if (!tutorial || tutorial.envVars.length === 0) {
    return 'No extra secrets';
  }

  return tutorial.envVars.join(', ');
}

function formatEnvVarCount(tutorial: LearnTutorial | null): string {
  if (!tutorial || tutorial.envVars.length === 0) {
    return 'Target only';
  }

  return tutorial.envVars.length === 1 ? '1 extra var' : `${tutorial.envVars.length} extra vars`;
}

function buildGuidedCompanionSteps(tutorial: LearnTutorial): LearnTutorial['steps'] {
  const candidates = [tutorial.steps[0], tutorial.steps[1], tutorial.steps[tutorial.steps.length - 1]];
  const seen = new Set<string>();

  return candidates.filter((step): step is LearnTutorial['steps'][number] => {
    if (!step || seen.has(step.title)) {
      return false;
    }
    seen.add(step.title);
    return true;
  });
}

export function RecipesPage(): JSX.Element {
  const recipesQuery = useRecipesQuery();
  const applyMutation = useApplyRecipeMutation();
  const { pushToast } = useOperatorUiState();
  const recipes = recipesQuery.data?.recipes ?? [];
  const recipeCollections = useMemo(() => buildRecipeCollections(recipes), [recipes]);
  const recipeTutorials = useMemo(
    () => buildLearnTutorials(recipesQuery.data, undefined),
    [recipesQuery.data],
  );

  const [selectedCollectionId, setSelectedCollectionId] = useState<RecipeCollectionId | ''>('');
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [customizeMode, setCustomizeMode] = useState(false);
  const [configText, setConfigText] = useState('');
  const [changeSummary, setChangeSummary] = useState('');

  const selectedCollection = useMemo(
    () => recipeCollections.find((collection) => collection.id === selectedCollectionId)
      ?? recipeCollections.find((collection) => collection.recipes.some((recipe) => recipe.id === selectedRecipeId))
      ?? recipeCollections[0]
      ?? null,
    [recipeCollections, selectedCollectionId, selectedRecipeId],
  );

  const selectedRecipe = useMemo(
    () => recipes.find((recipe) => recipe.id === selectedRecipeId) ?? null,
    [recipes, selectedRecipeId],
  );

  const selectedTutorial = useMemo(
    () => selectedRecipe
      ? recipeTutorials.find((tutorial) => tutorial.recipeId === selectedRecipe.id) ?? null
      : null,
    [recipeTutorials, selectedRecipe],
  );

  const selectedVerification = selectedRecipe
    ? getRecipeVerification(selectedRecipe, selectedTutorial)
    : { label: `Open ${getOperatorRouteLabel('/configuration')}`, to: '/configuration' };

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
    setSelectedCollectionId(getRecipeCollectionId(recipe.id));
    setSelectedRecipeId(recipe.id);
    setCustomizeMode(false);
    setConfigText(JSON.stringify(recipe.config, null, 2));
    setChangeSummary(defaultRecipeChangeSummary(recipe, false));
  };

  useEffect(() => {
    if (recipeCollections.length === 0) {
      return;
    }

    if (!selectedCollectionId || !recipeCollections.some((collection) => collection.id === selectedCollectionId)) {
      setSelectedCollectionId(recipeCollections[0]!.id);
    }
  }, [recipeCollections, selectedCollectionId]);

  useEffect(() => {
    if (!selectedCollection || selectedCollection.recipes.length === 0) {
      return;
    }

    const selectedStillVisible = selectedCollection.recipes.some((recipe) => recipe.id === selectedRecipeId);
    if (!selectedRecipeId || !selectedStillVisible) {
      selectRecipe(selectedCollection.recipes[0]!);
    }
  }, [selectedCollection, selectedRecipeId]);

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
    <DiscoveryPageTemplate
      className="discovery-page"
      header={(
        <PageHeader
          {...withHelpId({
            eyebrow: 'Discovery',
            title: 'Recipes',
            subtitle: 'Compare outcome-driven starting points, review the generated bundle in one place, and apply through the same config-history path as any other logging change.',
          }, 'config-recipes')}
        />
      )}
      bodyClassName="discovery-primary-layout recipe-primary-layout"
      main={recipes.length === 0 ? (
        <EmptyState
          actions={!recipesQuery.isLoading ? <Button onClick={() => void recipesQuery.refetch()}>Retry loading recipes</Button> : undefined}
          title={recipesQuery.isLoading ? 'Loading recipes.' : 'Recipes unavailable.'}
          message="PlugCore has not exposed the built-in recipe catalog yet."
          tone={recipesQuery.isLoading ? 'loading' : 'error'}
        />
      ) : (
        <section className="discovery-focus-card recipe-library-workspace">
          <section className="recipe-main-section recipe-collection-overview">
            <div className="discovery-section-heading">
              <div>
                <p className="eyebrow">Comparison flow</p>
                <h2>Pick the job before you inspect the JSON</h2>
                <p className="muted-copy">
                  Narrow the library by outcome first, then move one shortlisted recipe into the review surface below.
                </p>
              </div>
              <div className="discovery-inline-list">
                <span className="discovery-inline-meta">{recipeCollections.length} collections</span>
                <span className="discovery-inline-meta">{recipes.length} recipes</span>
              </div>
            </div>

            <section className="recipe-collection-grid" aria-label="Recipe comparison collections">
              {recipeCollections.map((collection) => {
                const selected = collection.id === selectedCollection?.id;

                return (
                  <button
                    key={collection.id}
                    className={selected ? 'recipe-collection-card recipe-collection-card-active' : 'recipe-collection-card'}
                    onClick={() => setSelectedCollectionId(collection.id)}
                    type="button"
                  >
                    <div className="recipe-collection-card-header">
                      <div>
                        <h3>{collection.title}</h3>
                        <p className="muted-copy">{collection.summary}</p>
                      </div>
                      <span className="discovery-inline-meta">{collection.recipes.length} recipes</span>
                    </div>
                    <div className="discovery-inline-list">
                      {collection.recipes.map((recipe) => (
                        <span key={recipe.id} className="discovery-inline-meta">{recipe.name}</span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </section>
          </section>

          {selectedCollection ? (
            <section className="recipe-main-section recipe-selection-panel">
              <div className="discovery-section-heading">
                <div>
                  <p className="eyebrow">{selectedCollection.title}</p>
                  <h2>Compare the shortlist before you apply</h2>
                  <p className="muted-copy">{selectedCollection.summary}</p>
                </div>
                <span className="discovery-inline-meta">{selectedCollection.recipes.length} options in view</span>
              </div>

              <div className="recipe-selection-list">
                {selectedCollection.recipes.map((recipe) => {
                  const tutorial = recipeTutorials.find((entry) => entry.recipeId === recipe.id) ?? null;
                  const verification = getRecipeVerification(recipe, tutorial);
                  const selected = recipe.id === selectedRecipeId;

                  return (
                    <article
                      key={recipe.id}
                      className={selected ? 'recipe-selection-row recipe-selection-row-active' : 'recipe-selection-row'}
                    >
                      <div className="recipe-selection-main">
                        <div className="recipe-selection-heading">
                          <h3>{recipe.name}</h3>
                          <span className="discovery-inline-meta">{selected ? 'In review' : 'Ready to review'}</span>
                        </div>
                        <p className="muted-copy">{recipe.description}</p>
                        <div className="discovery-inline-list recipe-selection-compare-list">
                          <span className="discovery-inline-meta">{selectedCollection.comparisonLabel}</span>
                          <span className="discovery-inline-meta">Needs {formatEnvRequirement(tutorial)}</span>
                          <span className="discovery-inline-meta">Verify in {verification.label.replace(/^Open /, '')}</span>
                        </div>
                        <ul className="feature-list">
                          {recipe.enables.map((entry) => (
                            <li key={entry}>{entry}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="button-row">
                        <Button tone={selected ? 'primary' : 'default'} onClick={() => selectRecipe(recipe)}>
                          {selected ? 'Reviewing now' : `Review ${recipe.name}`}
                        </Button>
                        {tutorial ? (
                          <Link className="docs-link" to={{ pathname: '/learn', hash: '#question-index' }}>
                            Open API & help
                          </Link>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : null}

          {selectedRecipe ? (
            <section className="recipe-main-section recipe-preview-panel recipe-review-workspace">
              <AuthoringLeadBand
                className="recipe-review-band"
                eyebrow="Selected recipe"
                title={selectedRecipe.name}
                summary={selectedRecipe.description}
                stats={[
                  {
                    label: 'Review mode',
                    value: customizeMode ? 'Customized JSON' : 'Stock recipe',
                    detail: 'Keep stock compare and custom edits on the same apply path.',
                  },
                  {
                    label: 'Needed setup',
                    value: formatEnvVarCount(selectedTutorial),
                    detail: selectedTutorial
                      ? `Follow ${selectedTutorial.routeLabel.toLowerCase()} once the selection is clear.`
                      : 'This recipe is ready to review without a separate guided path.',
                  },
                  {
                    label: 'Verify next',
                    value: selectedVerification.label.replace(/^Open /, ''),
                    detail: 'Check the runtime surface tied to this recipe after you apply it.',
                  },
                ]}
                sideEyebrow="Apply safety"
                sideTitle="One review surface"
                sideSummary="Compare, export, customize, and apply from the same workspace so the selection story stays intact."
                sideFacts={[
                  { label: 'Change trail', value: 'Config history' },
                  { label: 'Guide support', value: selectedTutorial ? 'Companion available' : 'Recipe review only' },
                ]}
                sideActions={(
                  <Link className="docs-link" to={selectedVerification.to}>
                    {selectedVerification.label}
                  </Link>
                )}
              />

              <div className="discovery-inline-list recipe-review-tags">
                {selectedRecipe.enables.map((entry) => (
                  <span key={entry} className="discovery-inline-meta">{entry}</span>
                ))}
              </div>

              <section className="recipe-review-stage">
                <div className="discovery-section-heading">
                  <div>
                    <p className="eyebrow">Review before apply</p>
                    <h2>Check the generated bundle in one place</h2>
                    <p className="muted-copy">
                      Keep raw JSON as supporting evidence. The decision-making path lives in the selected recipe summary,
                      the change summary, and the shared config-history apply action below.
                    </p>
                  </div>
                  <span className="discovery-inline-meta">{customizeMode ? 'Customized preview' : 'Stock preview'}</span>
                </div>

                <Notice tone="info">
                  Recipe apply still validates the selected JSON and records a normal config-history revision. Compare first,
                  customize only when needed, and apply from this review surface once the bundle reads clearly.
                </Notice>

                <Field {...withHelpId({ label: 'Change summary' }, 'config-recipes')}>
                  <TextInput
                    value={changeSummary}
                    onChange={(event) => setChangeSummary(event.currentTarget.value)}
                    placeholder={`Apply ${selectedRecipe.name} recipe`}
                  />
                </Field>

                {customizeMode ? (
                  <Field
                    {...withHelpId({
                      label: 'Recipe config JSON',
                      hint: 'Edit the generated JSON only when the stock recipe is close but not quite right for this rollout.',
                    }, 'config-recipes')}
                  >
                    <TextArea
                      className="recipe-config-editor"
                      rows={20}
                      value={configText}
                      onChange={(event) => setConfigText(event.currentTarget.value)}
                    />
                  </Field>
                ) : (
                  <div className="recipe-code-stage">
                    <p className="table-subtle">Generated logging config</p>
                    <CodeBlock
                      className="code-block-review recipe-code-block"
                      language="json"
                      value={JSON.stringify(selectedRecipe.config, null, 2)}
                    />
                  </div>
                )}

                {preview && 'error' in preview ? (
                  <Notice tone="danger">{preview.error}</Notice>
                ) : null}

                <div className="button-row recipe-review-actions">
                  <Button onClick={() => setCustomizeMode((current) => !current)}>
                    {customizeMode ? 'Use stock recipe preview' : 'Customize JSON before applying'}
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
                  <Button
                    busy={applyMutation.isPending}
                    tone="primary"
                    disabled={!preview || ('error' in preview)}
                    onClick={applySelectedRecipe}
                  >
                    {customizeMode ? `Apply customized ${selectedRecipe.name}` : `Apply ${selectedRecipe.name}`}
                  </Button>
                </div>
              </section>
            </section>
          ) : null}
        </section>
      )}
      summary={recipes.length > 0 ? (
        <>
          {selectedRecipe ? (
            <AuthoringGuide
              eyebrow="Selection summary"
              title={selectedRecipe.name}
              summary="Keep the rollout checklist, env requirements, and next verification route close after the review workspace instead of splitting attention with a detached side rail."
              className="recipe-guide-rail"
              facts={[
                { label: 'Collection', value: selectedCollection?.title ?? 'Recipe library' },
                { label: 'Needs', value: formatEnvRequirement(selectedTutorial) },
                { label: 'Verify next', value: selectedVerification.label.replace(/^Open /, '') },
              ]}
              actions={selectedTutorial ? (
                <>
                  <Link className="docs-link" to={selectedTutorial.routeTo}>{selectedTutorial.routeLabel}</Link>
                  <Link className="button button-ghost" to={{ pathname: '/learn', hash: '#question-index' }}>
                    Open API & help
                  </Link>
                  <Link className="button button-ghost" to={selectedVerification.to}>{selectedVerification.label}</Link>
                </>
              ) : (
                <>
                  <Link className="docs-link" to={selectedVerification.to}>{selectedVerification.label}</Link>
                  <Link className="button button-ghost" to="/configuration">{`Open ${getOperatorRouteLabel('/configuration')}`}</Link>
                </>
              )}
            >
              <div className="recipe-guide-disclosure">
                {selectedTutorial ? (
                  <DisclosureSection
                    title="Guided path companion"
                    summary="Use the guided checklist only when it helps the selected recipe move into rollout. It stays secondary to the recipe review surface."
                    meta={selectedTutorial.title}
                    defaultOpen={false}
                    openLabel="Show guided path"
                    closeLabel="Hide guided path"
                  >
                    <ol className="docs-step-list">
                      {buildGuidedCompanionSteps(selectedTutorial).map((step) => (
                        <li key={`${selectedTutorial.id}:${step.title}`} className="docs-step-item">
                          <div>
                            <strong>{step.title}</strong>
                            <p className="muted-copy">{step.description}</p>
                          </div>
                          <Link className="learn-more-link" to={step.to}>
                            {step.label}
                          </Link>
                        </li>
                      ))}
                    </ol>

                    <div className="discovery-inline-list">
                      {selectedTutorial.envVars.length > 0 ? (
                        selectedTutorial.envVars.map((entry) => (
                          <span key={entry} className="discovery-inline-meta discovery-inline-meta-mono">{entry}</span>
                        ))
                      ) : (
                        <span className="discovery-inline-meta">No extra env vars</span>
                      )}
                    </div>
                  </DisclosureSection>
                ) : (
                  <Notice tone="info">
                    This recipe keeps the journey centered on the generated config preview instead of introducing a parallel tutorial surface.
                  </Notice>
                )}
              </div>
            </AuthoringGuide>
          ) : null}

          <AuthoringStatStrip
            className="discovery-stat-strip discovery-stat-strip-compact"
            stats={[
              {
                label: 'Recipe collections',
                value: recipeCollections.length,
                detail: 'One comparison flow for first-log proof, managed delivery, and production hardening.',
              },
              {
                label: 'Guided companions',
                value: recipeTutorials.length,
                detail: 'Compact step-by-step helpers stay subordinate to the selected recipe instead of competing as a second primary surface.',
              },
              {
                label: 'Apply safety',
                value: 'Config history',
                detail: 'Recipe apply still runs through PlugCore\'s normal validation and revision trail instead of a side path.',
              },
            ]}
          />
        </>
      ) : undefined}
    />
  );
}

function defaultRecipeChangeSummary(recipe: ConfigRecipe, customized: boolean): string {
  return customized
    ? `Applied customized recipe "${recipe.name}"`
    : `Applied recipe "${recipe.name}"`;
}
