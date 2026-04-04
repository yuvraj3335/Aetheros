import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthoringGuide, AuthoringLeadBand, AuthoringStatStrip } from '../components/authoring.js';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import {
  Button,
  ButtonLink,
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
import {
  BUTTON_ROW_CLASS,
  DISCOVERY_INLINE_LIST_CLASS,
  DISCOVERY_INLINE_META_CLASS,
  DISCOVERY_INLINE_META_MONO_CLASS,
  EMPHASIS_CODE_BLOCK_CLASS,
  EYEBROW_CLASS,
  FEATURE_LIST_CLASS,
  MUTED_COPY_CLASS,
  SECTION_TITLE_CLASS,
  TABLE_SUBTLE_CLASS,
  TEXT_LINK_CLASS,
} from '../lib/ui-classnames.js';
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
const WORKSPACE_CLASS = 'grid min-w-0 gap-6 px-[var(--route-content-inline)]';
const SECTION_CLASS = 'grid gap-5';
const SECTION_HEADER_CLASS =
  'flex flex-col gap-4 min-[721px]:flex-row min-[721px]:items-end min-[721px]:justify-between';
const COLLECTION_GRID_CLASS = 'grid gap-4 min-[721px]:grid-cols-3';
const COLLECTION_CARD_CLASS =
  'grid w-full gap-4 rounded-[var(--radius-lg)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.94)_0%,hsl(214_34%_99%_/_0.72)_100%)] px-5 py-5 text-left shadow-none ring-1 ring-[var(--border-subtle)]/60 transition-[border-color,background-color,box-shadow,color]';
const COLLECTION_CARD_ACTIVE_CLASS =
  `${COLLECTION_CARD_CLASS} bg-[var(--surface-accent-soft)] ring-[var(--accent-border)] shadow-[inset_2px_0_0_var(--accent)]`;
const SELECTION_LIST_CLASS = 'grid gap-4';
const SELECTION_ROW_CLASS =
  'grid items-start gap-4 rounded-[var(--radius-lg)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.94)_0%,hsl(214_34%_99%_/_0.72)_100%)] px-5 py-5 shadow-none ring-1 ring-[var(--border-subtle)]/60 min-[961px]:grid-cols-[minmax(0,1fr)_minmax(11.5rem,var(--alignment-action-width))]';
const SELECTION_ROW_ACTIVE_CLASS =
  `${SELECTION_ROW_CLASS} bg-[var(--surface-accent-soft)] ring-[var(--accent-border)] shadow-[inset_2px_0_0_var(--accent)]`;
const SELECTION_MAIN_CLASS = 'grid min-w-0 gap-4';
const SELECTION_HEADING_CLASS = 'flex flex-wrap items-start justify-between gap-2';
const SELECTION_COMPARE_LIST_CLASS = 'flex flex-wrap items-center gap-x-4 gap-y-2';
const SELECTION_ACTIONS_CLASS = `${BUTTON_ROW_CLASS} items-start justify-start [&>*]:w-full`;
const REVIEW_WORKSPACE_CLASS = 'grid gap-6';
const REVIEW_TAGS_CLASS = DISCOVERY_INLINE_LIST_CLASS;
const REVIEW_STAGE_CLASS = 'grid gap-5 rounded-[var(--radius-lg)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.94)_0%,hsl(214_34%_99%_/_0.72)_100%)] px-5 py-5 shadow-none ring-1 ring-[var(--border-subtle)]/60';
const CODE_STAGE_CLASS = 'grid min-w-0 gap-4';
const CODE_PREVIEW_CLASS = 'max-h-[28rem] overflow-auto';
const CONFIG_EDITOR_CLASS = 'min-h-[24rem] [font-family:var(--font-family-mono)]';
const REVIEW_ACTIONS_CLASS = `${BUTTON_ROW_CLASS} items-stretch`;
const GUIDE_RAIL_CLASS = 'grid gap-4';
const GUIDE_DISCLOSURE_CLASS = 'border-t border-[var(--border-subtle)] pt-4';
const DOC_STEP_LIST_CLASS = 'm-0 list-decimal grid gap-4 pl-4';
const DOC_STEP_ITEM_CLASS = 'grid gap-2';
const STAT_STRIP_CLASS =
  'grid gap-4 border-b border-[var(--border-subtle)] pb-4 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]';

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
      header={(
        <PageHeader
          {...withHelpId({
            eyebrow: 'Discovery',
            title: 'Recipes',
            subtitle: 'Compare outcome-driven starting points, review the generated bundle in one place, and apply through the same config-history path as any other logging change.',
          }, 'config-recipes')}
        />
      )}
      main={recipes.length === 0 ? (
        <EmptyState
          actions={!recipesQuery.isLoading ? <Button onClick={() => void recipesQuery.refetch()}>Retry loading recipes</Button> : undefined}
          title={recipesQuery.isLoading ? 'Loading recipes.' : 'Recipes unavailable.'}
          message="PlugCore has not exposed the built-in recipe catalog yet."
          tone={recipesQuery.isLoading ? 'loading' : 'error'}
        />
      ) : (
        <section className={WORKSPACE_CLASS}>
          <section className={SECTION_CLASS}>
            <div className={SECTION_HEADER_CLASS}>
              <div>
                <p className={EYEBROW_CLASS}>Comparison flow</p>
                <h2 className={SECTION_TITLE_CLASS}>Pick the job before you inspect the JSON</h2>
                <p className={MUTED_COPY_CLASS}>
                  Narrow the library by outcome first, then move one shortlisted recipe into the review surface below.
                </p>
              </div>
              <div className={DISCOVERY_INLINE_LIST_CLASS}>
                <span className={DISCOVERY_INLINE_META_CLASS}>{recipeCollections.length} collections</span>
                <span className={DISCOVERY_INLINE_META_CLASS}>{recipes.length} recipes</span>
              </div>
            </div>

            <section className={COLLECTION_GRID_CLASS} aria-label="Recipe comparison collections">
              {recipeCollections.map((collection) => {
                const selected = collection.id === selectedCollection?.id;

                return (
                  <button
                    key={collection.id}
                    className={selected ? COLLECTION_CARD_ACTIVE_CLASS : COLLECTION_CARD_CLASS}
                    onClick={() => setSelectedCollectionId(collection.id)}
                    type="button"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className={SECTION_TITLE_CLASS}>{collection.title}</h3>
                        <p className={MUTED_COPY_CLASS}>{collection.summary}</p>
                      </div>
                      <span className={DISCOVERY_INLINE_META_CLASS}>{collection.recipes.length} recipes</span>
                    </div>
                    <div className={DISCOVERY_INLINE_LIST_CLASS}>
                      {collection.recipes.map((recipe) => (
                        <span key={recipe.id} className={DISCOVERY_INLINE_META_CLASS}>{recipe.name}</span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </section>
          </section>

          {selectedCollection ? (
            <section className={SECTION_CLASS}>
              <div className={SECTION_HEADER_CLASS}>
                <div>
                  <p className={EYEBROW_CLASS}>{selectedCollection.title}</p>
                  <h2 className={SECTION_TITLE_CLASS}>Compare the shortlist before you apply</h2>
                </div>
                <span className={DISCOVERY_INLINE_META_CLASS}>{selectedCollection.recipes.length} options in view</span>
              </div>

              <div className={SELECTION_LIST_CLASS}>
                {selectedCollection.recipes.map((recipe) => {
                  const tutorial = recipeTutorials.find((entry) => entry.recipeId === recipe.id) ?? null;
                  const verification = getRecipeVerification(recipe, tutorial);
                  const selected = recipe.id === selectedRecipeId;

                  return (
                    <article
                      key={recipe.id}
                      className={selected ? SELECTION_ROW_ACTIVE_CLASS : SELECTION_ROW_CLASS}
                    >
                      <div className={SELECTION_MAIN_CLASS}>
                        <div className={SELECTION_HEADING_CLASS}>
                          <h3 className={SECTION_TITLE_CLASS}>{recipe.name}</h3>
                          <span className={DISCOVERY_INLINE_META_CLASS}>{selected ? 'In review' : 'Ready to review'}</span>
                        </div>
                        <p className={MUTED_COPY_CLASS}>{recipe.description}</p>
                        <div className={SELECTION_COMPARE_LIST_CLASS}>
                          <span className={DISCOVERY_INLINE_META_CLASS}>{selectedCollection.comparisonLabel}</span>
                          <span className={DISCOVERY_INLINE_META_CLASS}>Needs {formatEnvRequirement(tutorial)}</span>
                          <span className={DISCOVERY_INLINE_META_CLASS}>Verify in {verification.label.replace(/^Open /, '')}</span>
                        </div>
                        <ul className={FEATURE_LIST_CLASS}>
                          {recipe.enables.map((entry) => (
                            <li key={entry}>{entry}</li>
                          ))}
                        </ul>
                      </div>
                      <div className={SELECTION_ACTIONS_CLASS}>
                        <Button tone={selected ? 'primary' : 'default'} onClick={() => selectRecipe(recipe)}>
                          {selected ? 'Reviewing now' : `Review ${recipe.name}`}
                        </Button>
                        {tutorial ? (
                          <Link className={TEXT_LINK_CLASS} to={{ pathname: '/learn', hash: '#question-index' }}>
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
            <section className={REVIEW_WORKSPACE_CLASS}>
              <AuthoringLeadBand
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
                  <Link className={TEXT_LINK_CLASS} to={selectedVerification.to}>
                    {selectedVerification.label}
                  </Link>
                )}
              />

              <div className={REVIEW_TAGS_CLASS}>
                {selectedRecipe.enables.map((entry) => (
                  <span key={entry} className={DISCOVERY_INLINE_META_CLASS}>{entry}</span>
                ))}
              </div>

              <section className={REVIEW_STAGE_CLASS}>
                <div className={SECTION_HEADER_CLASS}>
                  <div>
                    <p className={EYEBROW_CLASS}>Review before apply</p>
                    <h2 className={SECTION_TITLE_CLASS}>Check the generated bundle in one place</h2>
                    <p className={MUTED_COPY_CLASS}>
                      Keep raw JSON as supporting evidence. The decision-making path lives in the selected recipe summary,
                      the change summary, and the shared config-history apply action below.
                    </p>
                  </div>
                  <span className={DISCOVERY_INLINE_META_CLASS}>{customizeMode ? 'Customized preview' : 'Stock preview'}</span>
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
                      className={CONFIG_EDITOR_CLASS}
                      rows={20}
                      value={configText}
                      onChange={(event) => setConfigText(event.currentTarget.value)}
                    />
                  </Field>
                ) : (
                  <div className={CODE_STAGE_CLASS}>
                    <p className={TABLE_SUBTLE_CLASS}>Generated logging config</p>
                    <CodeBlock
                      className={`${EMPHASIS_CODE_BLOCK_CLASS} ${CODE_PREVIEW_CLASS}`}
                      language="json"
                      value={JSON.stringify(selectedRecipe.config, null, 2)}
                    />
                  </div>
                )}

                {preview && 'error' in preview ? (
                  <Notice tone="danger">{preview.error}</Notice>
                ) : null}

                <div className={REVIEW_ACTIONS_CLASS}>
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
              className={GUIDE_RAIL_CLASS}
              facts={[
                { label: 'Collection', value: selectedCollection?.title ?? 'Recipe library' },
                { label: 'Needs', value: formatEnvRequirement(selectedTutorial) },
                { label: 'Verify next', value: selectedVerification.label.replace(/^Open /, '') },
              ]}
              actions={selectedTutorial ? (
                <>
                  <Link className={TEXT_LINK_CLASS} to={selectedTutorial.routeTo}>{selectedTutorial.routeLabel}</Link>
                  <ButtonLink tone="ghost" to={{ pathname: '/learn', hash: '#question-index' }}>
                    Open API & help
                  </ButtonLink>
                  <ButtonLink tone="ghost" to={selectedVerification.to}>{selectedVerification.label}</ButtonLink>
                </>
              ) : (
                <>
                  <Link className={TEXT_LINK_CLASS} to={selectedVerification.to}>{selectedVerification.label}</Link>
                  <ButtonLink tone="ghost" to="/configuration">{`Open ${getOperatorRouteLabel('/configuration')}`}</ButtonLink>
                </>
              )}
            >
              <div className={GUIDE_DISCLOSURE_CLASS}>
                {selectedTutorial ? (
                  <DisclosureSection
                    title="Guided path companion"
                    summary="Use the guided checklist only when it helps the selected recipe move into rollout. It stays secondary to the recipe review surface."
                    meta={selectedTutorial.title}
                    defaultOpen={false}
                    openLabel="Show guided path"
                    closeLabel="Hide guided path"
                  >
                    <ol className={DOC_STEP_LIST_CLASS}>
                      {buildGuidedCompanionSteps(selectedTutorial).map((step) => (
                        <li key={`${selectedTutorial.id}:${step.title}`} className={DOC_STEP_ITEM_CLASS}>
                          <div>
                            <strong>{step.title}</strong>
                            <p className={MUTED_COPY_CLASS}>{step.description}</p>
                          </div>
                          <Link className={TEXT_LINK_CLASS} to={step.to}>
                            {step.label}
                          </Link>
                        </li>
                      ))}
                    </ol>

                    <div className={DISCOVERY_INLINE_LIST_CLASS}>
                      {selectedTutorial.envVars.length > 0 ? (
                        selectedTutorial.envVars.map((entry) => (
                          <span key={entry} className={DISCOVERY_INLINE_META_MONO_CLASS}>{entry}</span>
                        ))
                      ) : (
                        <span className={DISCOVERY_INLINE_META_CLASS}>No extra env vars</span>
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
            className={STAT_STRIP_CLASS}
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
