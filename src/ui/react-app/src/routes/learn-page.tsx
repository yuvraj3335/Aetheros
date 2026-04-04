import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthoringGuide, AuthoringStatStrip } from '../components/authoring.js';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import {
  DisclosureSection,
  Button,
  ButtonAnchor,
  ButtonLink,
  CodeBlock,
  EmptyState,
  Field,
  Notice,
  PageHeader,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { useCapabilitiesQuery, useOpenApiQuery, useRecipesQuery } from '../hooks/use-operator-data.js';
import {
  buildLearnApiOperations,
  buildLearnHowToEntries,
  buildLearnTutorials,
  createLearnApiDraft,
  executeLearnApiRequest,
  filterLearnApiOperations,
  filterLearnHowToEntries,
  type LearnApiDraft,
  type LearnApiExecutionResult,
  type LearnHowToEntry,
} from '../lib/learn.js';
import { cn, safeJsonStringify } from '../lib/format.js';
import { getOperatorRouteLabel } from '../navigation-model.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  BUTTON_ROW_CLASS,
  DISCOVERY_INLINE_LIST_CLASS,
  DISCOVERY_INLINE_META_CLASS,
  MUTED_COPY_CLASS,
  SECTION_TITLE_CLASS,
  SURFACE_LINK_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';

const DEFAULT_VISIBLE_QUESTION_COUNT = 8;
const BODY_LAYOUT_CLASS =
  'grid items-start gap-4 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),var(--support-rail-max))]';
const WORKSPACE_CLASS = 'grid gap-6 px-[var(--route-content-inline)]';
const HEADING_CLASS = 'flex flex-wrap items-start justify-between gap-4';
const WORKBENCH_CLASS = 'grid gap-6 min-[1101px]:grid-cols-[minmax(0,1.14fr)_minmax(0,0.86fr)]';
const QUESTION_ROW_CLASS =
  'grid items-start gap-4 border-b border-[var(--border-subtle)] py-4 last:border-b-0 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(10rem,var(--alignment-action-width))]';
const ACTION_COLUMN_CLASS = 'items-stretch justify-start [&>*]:w-full';
const API_LIST_CLASS = 'grid max-h-[28rem] overflow-auto';
const API_ITEM_CLASS =
  'grid w-full gap-2 border-t border-[var(--border-subtle)] bg-transparent py-4 text-left text-[var(--text)] transition-colors first:border-t-0 first:pt-2 hover:text-[var(--accent-deep)]';
const API_ITEM_ACTIVE_CLASS = 'border-[var(--accent-border)] shadow-[inset_2px_0_0_var(--accent)]';
const API_ITEM_HEADING_CLASS = 'grid items-start gap-2 min-[720px]:grid-cols-[minmax(4.75rem,5.5rem)_minmax(0,1fr)]';
const CODE_GRID_CLASS = 'grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]';
const RESPONSE_BLOCK_CLASS = 'grid gap-4';
const ENDPOINT_WORKSPACE_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4';

function buildRequestPreview(selectedMethod: string, selectedPath: string, draft: LearnApiDraft): string {
  const parts = [`${selectedMethod} ${selectedPath}`];

  if (draft.headersText.trim()) {
    parts.push('\nHeaders:\n' + draft.headersText.trim());
  }
  if (draft.pathParamsText.trim()) {
    parts.push('\nPath params:\n' + draft.pathParamsText.trim());
  }
  if (draft.queryText.trim()) {
    parts.push('\nQuery params:\n' + draft.queryText.trim());
  }
  if (draft.bodyText.trim()) {
    parts.push('\nBody:\n' + draft.bodyText.trim());
  }

  return parts.join('\n');
}

function getHashTarget(to: LearnHowToEntry['primaryTo'] | LearnHowToEntry['secondaryTo']): string | null {
  if (!to) {
    return null;
  }

  if (typeof to === 'string') {
    const hashIndex = to.indexOf('#');
    return hashIndex === -1 ? null : to.slice(hashIndex + 1);
  }

  return typeof to.hash === 'string' && to.hash.startsWith('#')
    ? to.hash.slice(1)
    : null;
}

function getEntryKindLabel(kind: LearnHowToEntry['kind']): string {
  switch (kind) {
    case 'api':
      return 'API';
    case 'tutorial':
      return 'Workflow';
    case 'workflow':
    default:
      return 'Route';
  }
}

export function LearnPage(): JSX.Element {
  const { pushToast } = useOperatorUiState();
  const location = useLocation();
  const capabilitiesQuery = useCapabilitiesQuery();
  const recipesQuery = useRecipesQuery();
  const openApiQuery = useOpenApiQuery();

  const tutorials = useMemo(
    () => buildLearnTutorials(recipesQuery.data, capabilitiesQuery.data),
    [capabilitiesQuery.data, recipesQuery.data],
  );
  const operations = useMemo(
    () => buildLearnApiOperations(openApiQuery.data),
    [openApiQuery.data],
  );
  const howToEntries = useMemo(
    () => buildLearnHowToEntries(tutorials, operations),
    [operations, tutorials],
  );
  const operationsByAnchor = useMemo(
    () => new Map(operations.map((operation) => [operation.anchorId, operation])),
    [operations],
  );

  const [howToSearch, setHowToSearch] = useState('');
  const [showAllQuestions, setShowAllQuestions] = useState(false);
  const [apiSearch, setApiSearch] = useState('');
  const [selectedOperationId, setSelectedOperationId] = useState('');
  const [endpointListOpen, setEndpointListOpen] = useState(false);
  const [draft, setDraft] = useState<LearnApiDraft>({
    pathParamsText: '',
    queryText: '',
    headersText: '',
    bodyText: '',
  });
  const [apiResult, setApiResult] = useState<LearnApiExecutionResult | null>(null);
  const setDraftValue = <Key extends keyof LearnApiDraft>(key: Key, value: LearnApiDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const filteredHowToEntries = useMemo(
    () => filterLearnHowToEntries(howToEntries, howToSearch),
    [howToEntries, howToSearch],
  );
  const visibleHowToEntries = useMemo(() => {
    if (howToSearch.trim().length > 0 || showAllQuestions) {
      return filteredHowToEntries;
    }

    return filteredHowToEntries.slice(0, DEFAULT_VISIBLE_QUESTION_COUNT);
  }, [filteredHowToEntries, howToSearch, showAllQuestions]);
  const hasMoreQuestions = filteredHowToEntries.length > visibleHowToEntries.length;
  const filteredOperations = useMemo(
    () => filterLearnApiOperations(operations, apiSearch),
    [apiSearch, operations],
  );
  const activeOperation = useMemo(
    () => filteredOperations.find((operation) => operation.id === selectedOperationId) ?? filteredOperations[0] ?? null,
    [filteredOperations, selectedOperationId],
  );

  useEffect(() => {
    if (!location.hash) {
      return;
    }

    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [capabilitiesQuery.data, location.hash, openApiQuery.data, recipesQuery.data]);

  useEffect(() => {
    if (filteredOperations.length === 0) {
      return;
    }

    const selectedStillVisible = filteredOperations.some((operation) => operation.id === selectedOperationId);
    if (!selectedOperationId || !selectedStillVisible) {
      setSelectedOperationId(filteredOperations[0]!.id);
    }
  }, [filteredOperations, selectedOperationId]);

  useEffect(() => {
    if (!activeOperation) {
      return;
    }

    setDraft(createLearnApiDraft(activeOperation));
    setApiResult(null);
  }, [activeOperation?.id]);

  useEffect(() => {
    if (howToSearch.trim().length > 0) {
      setShowAllQuestions(true);
      return;
    }

    setShowAllQuestions(false);
  }, [howToSearch]);

  useEffect(() => {
    if (apiSearch.trim().length > 0) {
      setEndpointListOpen(true);
    }
  }, [apiSearch]);

  const apiExecutionMutation = useMutation({
    mutationFn: async () => {
      if (!activeOperation) {
        throw new Error('Choose an endpoint first');
      }

      return executeLearnApiRequest(activeOperation, draft);
    },
    onSuccess: (result) => {
      setApiResult(result);
      pushToast(`Executed ${result.method} ${result.url}`, 'success');
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Request failed', 'error');
    },
  });

  const focusOperation = (hashTarget: string | null): void => {
    if (!hashTarget) {
      return;
    }

    const operation = operationsByAnchor.get(hashTarget);
    if (!operation) {
      return;
    }

    setApiSearch('');
    setSelectedOperationId(operation.id);

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        document.getElementById('api-explorer')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
    }
  };

  const runApiRequest = (): void => {
    if (!activeOperation) {
      return;
    }

    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(activeOperation.method);
    if (isMutating && typeof window !== 'undefined') {
      const confirmed = window.confirm(
        `${activeOperation.method} ${activeOperation.path} can change the running PlugCore instance. Execute it anyway?`,
      );
      if (!confirmed) {
        return;
      }
    }

    apiExecutionMutation.mutate();
  };

  const hasError = capabilitiesQuery.isError || recipesQuery.isError || openApiQuery.isError;
  const apiExplorerLoading = openApiQuery.isLoading && operations.length === 0;
  const apiExplorerUnavailable = !openApiQuery.isLoading && operations.length === 0;
  const apiFilterEmpty = operations.length > 0 && filteredOperations.length === 0;
  const sourceFacts = [
    { label: 'Operator questions', value: howToEntries.length },
    { label: 'Recipes', value: recipesQuery.data?.recipes.length ?? 0 },
    { label: 'Capabilities', value: capabilitiesQuery.data?.categories.length ?? 0 },
    { label: 'Endpoints', value: operations.length },
  ];

  return (
    <DiscoveryPageTemplate
      className="grid gap-6"
      header={(
        <PageHeader
          eyebrow="Reference"
          title="Guides & API"
          subtitle="Route operator questions into the right workflow, then inspect the live admin endpoint behind the current sidecar."
          description={(
            <p>
              Starter recipes now own the outcome-led rollout guides. This route stays focused on one job: answer the question,
              open the owning PlugCore workflow, and inspect the live admin contract without leaving the product.
            </p>
          )}
        />
      )}
      notices={hasError ? (
        <Notice tone="danger">
          The help desk could not load one of its source documents. Workflow prompts or API metadata may be incomplete until the
          admin endpoints recover.
        </Notice>
      ) : undefined}
      bodyClassName={BODY_LAYOUT_CLASS}
      mainClassName="grid gap-4"
      main={(
        <section className={WORKSPACE_CLASS} id="api-explorer">
          <div className={HEADING_CLASS}>
            <div className="grid min-w-0 max-w-[38rem] gap-2">
              <p className={DISCOVERY_INLINE_META_CLASS}>Operator help desk</p>
              <h2 className={SECTION_TITLE_CLASS}>Start with the question, stay with the live route</h2>
              <p className={MUTED_COPY_CLASS}>
                Search the operator question index, jump to the owning workflow, and keep one live admin endpoint workspace ready for
                request previews and Try It calls.
              </p>
            </div>
            <div className={DISCOVERY_INLINE_LIST_CLASS}>
              <span className={DISCOVERY_INLINE_META_CLASS}>{filteredHowToEntries.length} answers</span>
              <span className={DISCOVERY_INLINE_META_CLASS}>{operations.length} endpoints</span>
            </div>
          </div>

          <div className={WORKBENCH_CLASS}>
            <section className="grid gap-4" id="question-index">
              <div className={HEADING_CLASS}>
                <div className="grid min-w-0 gap-2">
                  <p className={DISCOVERY_INLINE_META_CLASS}>Question index</p>
                  <h3 className={SECTION_TITLE_CLASS}>Start from the operator question</h3>
                  <p className={MUTED_COPY_CLASS}>
                    Search the answer desk first, then inspect the live endpoint only when you need contract-level detail or a real
                    request preview.
                  </p>
                </div>
                <span className={DISCOVERY_INLINE_META_CLASS}>{filteredHowToEntries.length} matching prompts</span>
              </div>

              <Field label="Search the question desk">
                <TextInput
                  placeholder="datadog audit recent events simulate"
                  value={howToSearch}
                  onChange={(event) => setHowToSearch(event.currentTarget.value)}
                />
              </Field>

              {filteredHowToEntries.length === 0 ? (
                <EmptyState
                  title="No matching guidance"
                  message={`Try a workflow, destination, or runtime surface like ${getOperatorRouteLabel('/delivery')}, ${getOperatorRouteLabel('/events')}, or Datadog.`}
                />
              ) : (
                <div className={API_LIST_CLASS}>
                  {visibleHowToEntries.map((entry) => (
                    <article key={entry.id} className={QUESTION_ROW_CLASS}>
                      <div className="grid min-w-0 gap-2">
                        <div className={DISCOVERY_INLINE_LIST_CLASS}>
                          <strong>{entry.question}</strong>
                          <span className={DISCOVERY_INLINE_META_CLASS}>{getEntryKindLabel(entry.kind)}</span>
                        </div>
                        <p className={MUTED_COPY_CLASS}>{entry.summary}</p>
                      </div>
                      <div className={cn(BUTTON_ROW_CLASS, ACTION_COLUMN_CLASS)}>
                        <Link
                          className={SURFACE_LINK_CLASS}
                          to={entry.primaryTo}
                          onClick={() => focusOperation(getHashTarget(entry.primaryTo))}
                        >
                          {entry.primaryLabel}
                        </Link>
                        {entry.secondaryLabel && entry.secondaryTo ? (
                          <ButtonLink
                            tone="ghost"
                            to={entry.secondaryTo}
                            onClick={() => focusOperation(getHashTarget(entry.secondaryTo))}
                          >
                            {entry.secondaryLabel}
                          </ButtonLink>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {hasMoreQuestions ? (
                <div className={BUTTON_ROW_CLASS}>
                  <Button onClick={() => setShowAllQuestions(true)}>
                    {`Show all ${filteredHowToEntries.length} answers`}
                  </Button>
                </div>
              ) : null}
            </section>

            <section className="grid gap-4">
              <div className={HEADING_CLASS}>
                <div className="grid min-w-0 gap-2">
                  <p className={DISCOVERY_INLINE_META_CLASS}>Live endpoint workspace</p>
                  <h3 className={SECTION_TITLE_CLASS}>Inspect the live admin endpoint</h3>
                  <p className={MUTED_COPY_CLASS}>
                    Keep the question desk primary, then use one quieter endpoint workspace for contract previews, Try It calls,
                    and request overrides only when you need them.
                  </p>
                </div>
                <span className={DISCOVERY_INLINE_META_CLASS}>{filteredOperations.length} visible</span>
              </div>

              <Field label="Filter live endpoints">
                <TextInput
                  placeholder="health metrics events rules"
                  value={apiSearch}
                  onChange={(event) => setApiSearch(event.currentTarget.value)}
                />
              </Field>

              {apiExplorerLoading ? (
                <EmptyState
                  title="Loading API endpoints"
                  message="OpenAPI metadata is still loading from /api-docs/json."
                  tone="loading"
                />
              ) : apiExplorerUnavailable ? (
                <EmptyState
                  actions={<Button onClick={() => void openApiQuery.refetch()}>Retry loading API endpoints</Button>}
                  title="Live API metadata unavailable"
                  message="The OpenAPI document is unavailable, so the live request preview cannot load yet."
                  tone="error"
                />
              ) : apiFilterEmpty ? (
                <>
                  <EmptyState
                    title="No matching endpoints"
                    message="Clear the filter or try health, metrics, events, or rules."
                  />
                  <EmptyState
                    title="Filter hides every endpoint"
                    message="Clear the endpoint filter to restore the live request preview and Try It controls."
                  />
                </>
              ) : activeOperation ? (
                <>
                  <DisclosureSection
                    title="Switch endpoint"
                    summary="Keep the full route list tucked behind one control until you need a different live contract."
                    meta={`${filteredOperations.length} visible`}
                    open={endpointListOpen}
                    onOpenChange={setEndpointListOpen}
                    openLabel="Show endpoint list"
                    closeLabel="Hide endpoint list"
                  >
                    <div className={API_LIST_CLASS}>
                      {filteredOperations.map((operation) => (
                        <button
                          key={operation.id}
                          className={cn(API_ITEM_CLASS, operation.id === activeOperation?.id && API_ITEM_ACTIVE_CLASS)}
                          id={operation.anchorId}
                          onClick={() => setSelectedOperationId(operation.id)}
                          type="button"
                        >
                          <div className={API_ITEM_HEADING_CLASS}>
                            <span className={DISCOVERY_INLINE_META_CLASS}>{operation.method}</span>
                            <span>{operation.path}</span>
                          </div>
                          <p className={MUTED_COPY_CLASS}>{operation.description}</p>
                          <p className={TABLE_SUBTLE_CLASS}>{operation.tag}</p>
                        </button>
                      ))}
                    </div>
                  </DisclosureSection>

                  <div className={HEADING_CLASS}>
                    <div className="grid min-w-0 gap-2">
                      <p className={DISCOVERY_INLINE_META_CLASS}>Selected endpoint</p>
                      <h3 className={SECTION_TITLE_CLASS}>{activeOperation.label}</h3>
                      <p className={MUTED_COPY_CLASS}>{activeOperation.description}</p>
                    </div>
                    <div className={DISCOVERY_INLINE_LIST_CLASS}>
                      <span className={DISCOVERY_INLINE_META_CLASS}>{activeOperation.tag}</span>
                      <span className={DISCOVERY_INLINE_META_CLASS}>
                        {activeOperation.requiresAuth ? 'auth required' : 'read-safe'}
                      </span>
                    </div>
                  </div>

                  <Notice tone="info">
                    Try It runs against the same admin surface the UI uses. Mutating endpoints stay behind an explicit browser
                    confirmation before the request is sent.
                  </Notice>

                  <div className={CODE_GRID_CLASS}>
                    <div>
                      <p className={TABLE_SUBTLE_CLASS}>Request preview</p>
                      <CodeBlock
                        language="http"
                        value={buildRequestPreview(activeOperation.method, activeOperation.path, draft)}
                      />
                    </div>
                    <div>
                      <p className={TABLE_SUBTLE_CLASS}>Example response</p>
                      <CodeBlock
                        language="json"
                        value={safeJsonStringify(activeOperation.responseExample ?? { ok: true })}
                      />
                    </div>
                  </div>

                  <DisclosureSection
                    className={ENDPOINT_WORKSPACE_CLASS}
                    title="Request inputs"
                    summary="Only open the raw JSON inputs when you want to override the selected endpoint's example request."
                    defaultOpen={false}
                    openLabel="Show request inputs"
                    closeLabel="Hide request inputs"
                  >
                    <div className={CODE_GRID_CLASS}>
                      <Field label="Path params JSON">
                        <TextArea
                          rows={4}
                          value={draft.pathParamsText}
                          onChange={(event) => setDraftValue('pathParamsText', event.currentTarget.value)}
                        />
                      </Field>
                      <Field label="Query params JSON">
                        <TextArea
                          rows={4}
                          value={draft.queryText}
                          onChange={(event) => setDraftValue('queryText', event.currentTarget.value)}
                        />
                      </Field>
                      <Field label="Headers JSON">
                        <TextArea
                          rows={4}
                          value={draft.headersText}
                          onChange={(event) => setDraftValue('headersText', event.currentTarget.value)}
                        />
                      </Field>
                      <Field label="Request body JSON">
                        <TextArea
                          rows={8}
                          value={draft.bodyText}
                          onChange={(event) => setDraftValue('bodyText', event.currentTarget.value)}
                        />
                      </Field>
                    </div>
                  </DisclosureSection>

                  <div className={BUTTON_ROW_CLASS}>
                    <ButtonAnchor href="/api-docs" tone="ghost">Open Swagger UI</ButtonAnchor>
                    <Button
                      tone="primary"
                      aria-label={`Try ${activeOperation.label}`}
                      disabled={apiExecutionMutation.isPending}
                      onClick={runApiRequest}
                    >
                      Try It
                    </Button>
                  </div>

                  {apiResult ? (
                    <div className={RESPONSE_BLOCK_CLASS}>
                      <p className={TABLE_SUBTLE_CLASS}>
                        Last response: <strong>{apiResult.status}</strong> {apiResult.ok ? 'OK' : 'Error'} from <code>{apiResult.url}</code>
                      </p>
                      <CodeBlock
                        language={apiResult.contentType.includes('application/json') ? 'json' : 'text'}
                        value={apiResult.bodyText}
                      />
                    </div>
                  ) : (
                    <EmptyState
                      title="No response captured yet"
                      message="Run Try It when you want to execute the selected endpoint against the current PlugCore instance."
                    />
                  )}
                </>
              ) : (
                <EmptyState
                  title="No endpoint selected"
                  message="Pick a route from the live endpoint list to inspect its request preview and example response."
                />
              )}
            </section>
          </div>
        </section>
      )}
      rail={(
        <AuthoringGuide
          eyebrow="Source of truth"
          title="One help desk, not a second tutorial library"
          summary={`Outcome-led rollout guidance now lives on ${getOperatorRouteLabel('/recipes')}. ${getOperatorRouteLabel('/capabilities')} owns feature inventory. This page stays focused on question routing plus the live admin contract.`}
          className="border-t-0 pt-0"
          facts={sourceFacts}
          actions={(
            <>
              <Link className={SURFACE_LINK_CLASS} to={{ pathname: '/learn', hash: '#question-index' }}>Open question index</Link>
              <ButtonAnchor href="/api-docs" tone="ghost">Open Swagger UI</ButtonAnchor>
              <ButtonLink tone="ghost" to="/recipes">{`Open ${getOperatorRouteLabel('/recipes')}`}</ButtonLink>
              <ButtonLink tone="ghost" to="/capabilities">{`Open ${getOperatorRouteLabel('/capabilities')}`}</ButtonLink>
            </>
          )}
        />
      )}
      summary={(
        <AuthoringStatStrip
          className="grid gap-4 border-b border-[var(--border-subtle)] pb-4 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]"
          stats={[
            {
              label: 'Operator questions',
              value: howToEntries.length,
              detail: 'Searchable prompts route operators to the owning workflow first and the live endpoint second.',
            },
            {
              label: 'Live API endpoints',
              value: operations.length,
              detail: 'Descriptions, examples, and Try It flows still come straight from /api-docs/json.',
            },
            {
              label: 'Guide ownership',
              value: getOperatorRouteLabel('/recipes'),
              detail: 'Outcome-led rollout companions stay with Starter recipes so Learn can stay single-purpose.',
            },
          ]}
        />
      )}
    />
  );
}
