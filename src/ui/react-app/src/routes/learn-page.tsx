import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthoringStatStrip } from '../components/authoring.js';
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
  PAGE_SUBTITLE_CLASS,
  SECTION_TITLE_CLASS,
  STACK_TIGHT_CLASS,
  SURFACE_LINK_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';

const DEFAULT_VISIBLE_QUESTION_COUNT = 8;
const WORKSPACE_CLASS = 'grid gap-8 px-[var(--route-content-inline)]';
const QUESTION_SECTION_CLASS = 'grid gap-4';
const QUESTION_HEADER_CLASS = 'grid gap-4 border-y border-[var(--border-subtle)] py-6';
const QUESTION_LIST_CLASS = 'grid gap-0';
const QUESTION_ROW_CLASS =
  'grid items-start gap-4 border-t border-[var(--border-subtle)] py-5 first:border-t-0 first:pt-0 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(12rem,var(--alignment-action-width))]';
const ACTION_COLUMN_CLASS = 'items-stretch justify-start [&>*]:w-full';
const API_SECTION_CLASS = 'grid gap-5 border-t border-[var(--border-subtle)] pt-6';
const API_LIST_CLASS = 'grid max-h-[24rem] gap-2 overflow-auto';
const API_ITEM_CLASS =
  'grid w-full gap-2 rounded-[var(--radius-lg)] border border-transparent bg-transparent px-4 py-4 text-left text-[var(--text)] transition-[border-color,background-color,box-shadow,color]';
const API_ITEM_ACTIVE_CLASS = 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] shadow-[inset_2px_0_0_var(--accent)]';
const API_ITEM_HEADING_CLASS = 'grid items-start gap-2 min-[720px]:grid-cols-[minmax(4.75rem,5.5rem)_minmax(0,1fr)]';
const ENDPOINT_CARD_CLASS =
  'grid gap-5 rounded-[var(--radius-lg)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.94)_0%,hsl(214_34%_99%_/_0.72)_100%)] px-5 py-5 shadow-none ring-1 ring-[var(--border-subtle)]/60';
const ENDPOINT_HEADER_CLASS = 'grid gap-4 border-b border-[var(--border-subtle)] pb-4';
const ENDPOINT_META_GRID_CLASS = 'grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]';
const ENDPOINT_META_CARD_CLASS = 'grid gap-1 border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:pt-0';
const CODE_GRID_CLASS = 'grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]';
const RESPONSE_BLOCK_CLASS = 'grid gap-4';
const REQUEST_DISCLOSURE_CLASS = 'border-t border-[var(--border-subtle)] pt-4';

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
  const hashOperationId = useMemo(() => {
    if (!location.hash) {
      return null;
    }

    return operationsByAnchor.get(location.hash.slice(1))?.id ?? null;
  }, [location.hash, operationsByAnchor]);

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

    const hashTarget = location.hash.slice(1);
    const operation = operationsByAnchor.get(hashTarget);
    if (operation) {
      setApiSearch('');
      setSelectedOperationId(operation.id);

      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          document.getElementById('api-explorer')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        });
      }
      return;
    }

    const target = document.getElementById(hashTarget);
    target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [capabilitiesQuery.data, location.hash, openApiQuery.data, operationsByAnchor, recipesQuery.data]);

  useEffect(() => {
    if (filteredOperations.length === 0) {
      return;
    }

    if (hashOperationId && filteredOperations.some((operation) => operation.id === hashOperationId)) {
      if (selectedOperationId !== hashOperationId) {
        setSelectedOperationId(hashOperationId);
      }
      return;
    }

    const selectedStillVisible = filteredOperations.some((operation) => operation.id === selectedOperationId);
    if (!selectedOperationId || !selectedStillVisible) {
      setSelectedOperationId(filteredOperations[0]!.id);
    }
  }, [filteredOperations, hashOperationId, selectedOperationId]);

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
      main={(
        <section className={WORKSPACE_CLASS}>
          <section className={QUESTION_SECTION_CLASS} id="question-index">
            <header className={QUESTION_HEADER_CLASS}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className={STACK_TIGHT_CLASS}>
                  <p className={DISCOVERY_INLINE_META_CLASS}>Operator help desk</p>
                  <h2 className={SECTION_TITLE_CLASS}>Start with the question, stay with the live route</h2>
                  <p className={PAGE_SUBTITLE_CLASS}>
                    Search the operator question index first, then inspect the live endpoint workspace only when you need
                    contract-level detail or a real request preview.
                  </p>
                </div>
                <div className={DISCOVERY_INLINE_LIST_CLASS}>
                  <span className={DISCOVERY_INLINE_META_CLASS}>{filteredHowToEntries.length} answers</span>
                  <span className={DISCOVERY_INLINE_META_CLASS}>{operations.length} endpoints</span>
                </div>
              </div>

              <div className={BUTTON_ROW_CLASS}>
                <Link className={SURFACE_LINK_CLASS} to={{ pathname: '/learn', hash: '#question-index' }}>
                  Open question index
                </Link>
                <ButtonLink tone="ghost" to="/recipes">{`Open ${getOperatorRouteLabel('/recipes')}`}</ButtonLink>
                <ButtonLink tone="ghost" to="/capabilities">{`Open ${getOperatorRouteLabel('/capabilities')}`}</ButtonLink>
              </div>
            </header>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className={STACK_TIGHT_CLASS}>
                <p className={DISCOVERY_INLINE_META_CLASS}>Question index</p>
                <h3 className={SECTION_TITLE_CLASS}>Start from the operator question</h3>
                <p className={PAGE_SUBTITLE_CLASS}>
                  Keep the question desk dominant. Each answer routes to the owning workflow first, then to the live endpoint
                  only when you want API-level detail.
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
              <div className={QUESTION_LIST_CLASS}>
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

          <section className={API_SECTION_CLASS} id="api-explorer">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className={STACK_TIGHT_CLASS}>
                <p className={DISCOVERY_INLINE_META_CLASS}>Live endpoint workspace</p>
                <h3 className={SECTION_TITLE_CLASS}>Inspect the live admin endpoint</h3>
                <p className={PAGE_SUBTITLE_CLASS}>
                  The question desk stays primary. Use the endpoint workspace as a subordinate tool for request previews,
                  examples, and Try It calls when the workflow needs live contract evidence.
                </p>
              </div>
              <div className={DISCOVERY_INLINE_LIST_CLASS}>
                <span className={DISCOVERY_INLINE_META_CLASS}>{filteredOperations.length} visible</span>
                <span className={DISCOVERY_INLINE_META_CLASS}>{operations.length} total endpoints</span>
              </div>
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
                        className={cn(API_ITEM_CLASS, operation.id === activeOperation.id && API_ITEM_ACTIVE_CLASS)}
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

                <section className={ENDPOINT_CARD_CLASS}>
                  <header className={ENDPOINT_HEADER_CLASS}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className={STACK_TIGHT_CLASS}>
                        <p className={DISCOVERY_INLINE_META_CLASS}>Selected endpoint</p>
                        <h3 className={SECTION_TITLE_CLASS}>{activeOperation.label}</h3>
                        <p className={PAGE_SUBTITLE_CLASS}>{activeOperation.description}</p>
                      </div>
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
                    </div>

                    <dl className={ENDPOINT_META_GRID_CLASS}>
                      <div className={ENDPOINT_META_CARD_CLASS}>
                        <dt className={DISCOVERY_INLINE_META_CLASS}>Tag</dt>
                        <dd className="m-0 text-[1rem] font-[620] tracking-[-0.02em] text-[var(--text)]">
                          {activeOperation.tag}
                        </dd>
                      </div>
                      <div className={ENDPOINT_META_CARD_CLASS}>
                        <dt className={DISCOVERY_INLINE_META_CLASS}>Config</dt>
                        <dd className="m-0 text-[1rem] font-[620] tracking-[-0.02em] text-[var(--text)]">
                          {activeOperation.requiresAuth ? 'auth required' : 'read-safe'}
                        </dd>
                      </div>
                      <div className={ENDPOINT_META_CARD_CLASS}>
                        <dt className={DISCOVERY_INLINE_META_CLASS}>Visible endpoints</dt>
                        <dd className="m-0 text-[1rem] font-[620] tracking-[-0.02em] text-[var(--text)]">
                          {filteredOperations.length}
                        </dd>
                      </div>
                    </dl>
                  </header>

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
                    className={REQUEST_DISCLOSURE_CLASS}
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
                </section>
              </>
            ) : (
              <EmptyState
                title="No endpoint selected"
                message="Pick a route from the live endpoint list to inspect its request preview and example response."
              />
            )}
          </section>
        </section>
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
            {
              label: 'Source coverage',
              value: `${sourceFacts[1]?.value ?? 0}/${sourceFacts[2]?.value ?? 0}/${sourceFacts[3]?.value ?? 0}`,
              detail: 'Recipes, capabilities, and endpoints still feed the same help desk data model after the layout reset.',
            },
          ]}
        />
      )}
    />
  );
}
