import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthoringGuide, AuthoringStatStrip } from '../components/authoring.js';
import { Button, Card, CodeBlock, EmptyState, Field, Notice, PageHeader, TextArea, TextInput } from '../components/ui.js';
import { useCapabilitiesQuery, useOpenApiQuery, useRecipesQuery } from '../hooks/use-operator-data.js';
import { api } from '../lib/api.js';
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
  type LearnTutorial,
} from '../lib/learn.js';
import { safeJsonStringify } from '../lib/format.js';
import { useOperatorUiState } from '../lib/ui-state.js';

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

  const [howToSearch, setHowToSearch] = useState('');
  const [apiSearch, setApiSearch] = useState('');
  const [selectedOperationId, setSelectedOperationId] = useState('');
  const [draft, setDraft] = useState<LearnApiDraft>({
    pathParamsText: '',
    queryText: '',
    headersText: '',
    bodyText: '',
  });
  const [apiResult, setApiResult] = useState<LearnApiExecutionResult | null>(null);
  const [tutorialPreviewResults, setTutorialPreviewResults] = useState<Record<string, unknown>>({});
  const setDraftValue = <Key extends keyof LearnApiDraft>(key: Key, value: LearnApiDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const filteredHowToEntries = useMemo(
    () => filterLearnHowToEntries(howToEntries, howToSearch),
    [howToEntries, howToSearch],
  );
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
  }, [location.hash, openApiQuery.data, recipesQuery.data]);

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

  const tutorialPreviewMutation = useMutation({
    mutationFn: async (tutorial: LearnTutorial) => ({
      tutorialId: tutorial.id,
      result: await api.simulateEvent({
        source: tutorial.sample,
        configOverride: tutorial.config,
        target: tutorial.previewTarget,
      }),
    }),
    onSuccess: ({ tutorialId, result }) => {
      setTutorialPreviewResults((current) => ({
        ...current,
        [tutorialId]: result,
      }));
      pushToast('Expected-output preview ready', 'success');
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Preview failed', 'error');
    },
  });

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

  const loading = capabilitiesQuery.isLoading || recipesQuery.isLoading || openApiQuery.isLoading;
  const hasError = capabilitiesQuery.isError || recipesQuery.isError || openApiQuery.isError;
  const apiExplorerLoading = openApiQuery.isLoading && operations.length === 0;
  const apiExplorerUnavailable = !openApiQuery.isLoading && operations.length === 0;
  const apiFilterEmpty = operations.length > 0 && filteredOperations.length === 0;

  return (
    <div className="page-layout discovery-page">
      <PageHeader
        eyebrow="Operator Guides"
        title="Learn"
        helpId="guided-setup"
        description={(
          <p>
            PlugCore&apos;s tutorials, admin API reference, and workflow routing live here. Everything on this page is generated from the shipped recipe library,
            capability catalog, and OpenAPI-backed admin contract exposed by the running sidecar.
          </p>
        )}
      />

      {hasError ? (
        <Notice tone="danger">
          The Learn page could not load one of its source documents. Tutorials or API metadata may be incomplete until the admin endpoints recover.
        </Notice>
      ) : null}

      <AuthoringStatStrip
        className="discovery-stat-strip"
        stats={[
          {
            label: 'Guided tutorials',
            value: tutorials.length,
            detail: 'Scenario paths generated from the shipped recipe library and linked back into Setup, Outputs, runtime pages, and the simulator.',
          },
          {
            label: 'How-to prompts',
            value: howToEntries.length,
            detail: 'Searchable operator questions mapped to the right workflow or API entry point.',
          },
          {
            label: 'Live API endpoints',
            value: operations.length,
            detail: 'Endpoint descriptions, examples, and Try It flows come from the running OpenAPI document at /api-docs/json.',
          },
        ]}
      />

      <section className="discovery-focus-card learn-search-panel">
        <div className="discovery-section-heading">
          <div>
            <p className="eyebrow">Operator questions</p>
            <h2>What are you trying to do?</h2>
            <p className="muted-copy">Search the common "How do I...?" index and jump straight to the right workflow or API surface.</p>
          </div>
          <span className="discovery-inline-meta">{filteredHowToEntries.length} results</span>
        </div>

        <Field label="Search the index">
          <TextInput
            placeholder="datadog audit recent events simulate"
            value={howToSearch}
            onChange={(event) => setHowToSearch(event.currentTarget.value)}
          />
        </Field>

        {filteredHowToEntries.length === 0 ? (
          <EmptyState title="No matching questions" message="Try a destination name, workflow, or API concept." />
        ) : (
          <div className="stack-list docs-search-results">
            {filteredHowToEntries.map((entry) => (
              <div key={entry.id} className="docs-search-row">
                <div>
                  <div className="docs-search-question">
                    <strong>{entry.question}</strong>
                    <span className="discovery-inline-meta">{entry.kind}</span>
                  </div>
                  <p className="muted-copy">{entry.summary}</p>
                </div>
                <div className="button-row docs-action-row">
                  <Link className="docs-link" to={entry.primaryTo}>
                    {entry.primaryLabel}
                  </Link>
                  {entry.secondaryTo ? (
                    <Link className="button button-ghost" to={entry.secondaryTo}>
                      {entry.secondaryLabel}
                    </Link>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="discovery-lead-layout">
        <section className="discovery-focus-card discovery-lead-panel">
          <div className="discovery-section-heading">
            <div>
              <p className="eyebrow">Guide flow</p>
              <h2>Move from question to action</h2>
            </div>
          </div>
          <p className="muted-copy">
            Start with the question you have, use a generated tutorial when you want guardrails, and drop into
            the live API explorer when you need exact request-level control.
          </p>
          <ol className="discovery-sequence-list">
            <li className="discovery-sequence-item">
              <strong>Start with the question, not the route guess</strong>
              <p className="muted-copy">Search the index when you need the fastest route to a workflow instead of guessing which page owns it.</p>
            </li>
            <li className="discovery-sequence-item">
              <strong>Use a generated tutorial when you want guardrails</strong>
              <p className="muted-copy">Tutorials stay grounded in shipped recipes, expected-output previews, and the exact routes operators use in the product.</p>
            </li>
            <li className="discovery-sequence-item">
              <strong>Drop into the live API explorer when you need precision</strong>
              <p className="muted-copy">Inspect the request shape, tweak inputs, and execute the endpoint against the running instance without leaving the dashboard.</p>
            </li>
          </ol>
          <div className="discovery-quick-links">
            <Link className="docs-link" to={{ pathname: '/learn', hash: '#tutorials' }}>Jump to tutorials</Link>
            <Link className="button button-ghost" to={{ pathname: '/learn', hash: '#api-explorer' }}>Jump to API explorer</Link>
            <Link className="button button-ghost" to="/recipes">Open Recipes</Link>
          </div>
        </section>

        <AuthoringGuide
          eyebrow="Live sources"
          title="Generated from the running sidecar"
          summary="This page is assembled from the shipped recipe library, capability catalog, and OpenAPI contract exposed by the current PlugCore instance."
          className="discovery-guide-rail"
          facts={[
            { label: 'Recipes', value: recipesQuery.data?.recipes.length ?? 0 },
            { label: 'Capabilities', value: capabilitiesQuery.data?.categories.length ?? 0 },
            { label: 'Endpoints', value: operations.length },
          ]}
          actions={(
            <>
              <a className="docs-link" href="/api-docs">Open Swagger UI</a>
              <Link className="button button-ghost" to="/capabilities">View capability catalog</Link>
            </>
          )}
        />
      </section>

      <section className="discovery-section-stack" id="tutorials">
        <div className="discovery-section-heading">
          <div>
            <p className="eyebrow">Tutorials</p>
            <h2>Five-minute guided paths</h2>
          </div>
          <p className="muted-copy">
            Each tutorial starts from a shipped recipe, includes copy-paste env and YAML examples, and reuses PlugCore&apos;s simulator for the expected-output preview.
          </p>
        </div>

        {loading ? (
          <EmptyState title="Loading tutorials" message="Recipe and capability metadata are still loading." />
        ) : (
          <div className="docs-tutorial-grid discovery-card-grid">
            {tutorials.map((tutorial) => {
              const preview = tutorialPreviewResults[tutorial.id] as
                | {
                    targetPreview?: unknown;
                    shapedEvent?: unknown;
                    routing?: unknown;
                  }
                | undefined;

              return (
                <Card
                  key={tutorial.id}
                  title={tutorial.title}
                  subtitle={tutorial.summary}
                  helpId={tutorial.helpCapabilityId}
                  className="discovery-surface-card"
                  actions={(
                    <div className="button-row docs-action-row">
                      <Link className="docs-link" to={tutorial.routeTo}>
                        {tutorial.routeLabel}
                      </Link>
                      <Link className="button button-ghost" to={tutorial.capabilityTo}>
                        Capability reference
                      </Link>
                    </div>
                  )}
                >
                  <div className="docs-tutorial-card" id={tutorial.anchorId}>
                    <div className="discovery-inline-list">
                      {tutorial.enables.map((item) => (
                        <span key={item} className="discovery-inline-meta">{item}</span>
                      ))}
                    </div>

                    <ol className="docs-step-list">
                      {tutorial.steps.map((step) => (
                        <li key={`${tutorial.id}:${step.title}`} className="docs-step-item">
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

                    <div className="docs-code-grid">
                      <div>
                        <p className="table-subtle">Env-var example</p>
                        <CodeBlock language="bash" value={tutorial.envExample} />
                      </div>
                      <div>
                        <p className="table-subtle">YAML example</p>
                        <CodeBlock language="yaml" value={tutorial.yamlExample} />
                      </div>
                    </div>

                    <div className="docs-preview-header">
                      <div>
                        <strong>Expected-output preview</strong>
                        <p className="muted-copy">{tutorial.previewLabel}</p>
                      </div>
                      <Button
                        tone="primary"
                        aria-label={`Preview ${tutorial.title} expected output`}
                        disabled={tutorialPreviewMutation.isPending}
                        onClick={() => tutorialPreviewMutation.mutate(tutorial)}
                      >
                        Preview expected output
                      </Button>
                    </div>

                    {preview ? (
                      <CodeBlock
                        language="json"
                        value={safeJsonStringify({
                          routing: preview.routing,
                          output: preview.targetPreview ?? preview.shapedEvent,
                        })}
                      />
                    ) : (
                      <EmptyState
                        title="Preview not generated yet"
                        message="Run the preview to inspect the shaped event or destination payload for this recipe."
                      />
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section className="discovery-section-stack" id="api-explorer">
        <div className="discovery-section-heading">
          <div>
            <p className="eyebrow">Admin API</p>
            <h2>Interactive API explorer</h2>
          </div>
          <p className="muted-copy">
            The endpoint list, descriptions, and example payloads come from the live OpenAPI document at <code>/api-docs/json</code>.
          </p>
        </div>

        {apiExplorerLoading ? (
          <EmptyState
            title="Loading API endpoints"
            message="OpenAPI metadata is still loading from /api-docs/json."
          />
        ) : apiExplorerUnavailable ? (
          <EmptyState
            title="No API endpoints available"
            message="OpenAPI metadata is unavailable right now. Check the admin API contract endpoint and retry."
          />
        ) : apiFilterEmpty ? (
          <div className="docs-api-layout discovery-api-layout">
            <Card
              title="Endpoints"
              subtitle="Search all admin routes and pick one to inspect or execute."
              className="discovery-surface-card"
            >
              <Field label="Filter endpoints">
                <TextInput
                  placeholder="health metrics events rules"
                  value={apiSearch}
                  onChange={(event) => setApiSearch(event.currentTarget.value)}
                />
              </Field>
              <EmptyState
                title="No matching endpoints"
                message="Clear the filter or try health, metrics, events, or rules."
              />
            </Card>
            <Card
              title="Search again"
              subtitle="The current filter hides every admin endpoint."
              className="discovery-surface-card"
            >
              <EmptyState
                title="No endpoint selected"
                message="Update the filter to inspect a route or run a Try It request."
              />
            </Card>
          </div>
        ) : (
          <div className="docs-api-layout discovery-api-layout">
            <Card
              title="Endpoints"
              subtitle="Search all admin routes and pick one to inspect or execute."
              className="discovery-surface-card"
              actions={<span className="discovery-inline-meta">{filteredOperations.length} visible</span>}
            >
              <Field label="Filter endpoints">
                <TextInput
                  placeholder="health metrics events rules"
                  value={apiSearch}
                  onChange={(event) => setApiSearch(event.currentTarget.value)}
                />
              </Field>

              <div className="docs-api-list">
                {filteredOperations.map((operation) => (
                  <button
                    key={operation.id}
                    className={operation.id === activeOperation?.id ? 'docs-api-item docs-api-item-active' : 'docs-api-item'}
                    id={operation.anchorId}
                    onClick={() => setSelectedOperationId(operation.id)}
                    type="button"
                  >
                    <div className="docs-api-item-heading">
                      <span className="discovery-inline-meta">{operation.method}</span>
                      <span>{operation.path}</span>
                    </div>
                    <p className="muted-copy">{operation.description}</p>
                    <p className="table-subtle">{operation.tag}</p>
                  </button>
                ))}
              </div>
            </Card>

            <Card
              title={activeOperation?.label}
              subtitle={activeOperation?.description}
              className="discovery-surface-card"
              actions={(
                <div className="button-row docs-action-row">
                  <a className="button button-ghost" href="/api-docs">
                    Open Swagger UI
                  </a>
                  <Button
                    tone="primary"
                    aria-label={`Try ${activeOperation?.label ?? 'selected endpoint'}`}
                    disabled={apiExecutionMutation.isPending}
                    onClick={runApiRequest}
                  >
                    Try It
                  </Button>
                </div>
              )}
            >
              <div className="discovery-inline-list">
                <span className="discovery-inline-meta">{activeOperation?.tag}</span>
                <span className="discovery-inline-meta">
                  {activeOperation?.requiresAuth ? 'auth required' : 'read-safe'}
                </span>
              </div>

              <div className="docs-code-grid">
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

              <div className="docs-code-grid">
                <div>
                  <p className="table-subtle">Example request</p>
                  <CodeBlock language="http" value={buildRequestPreview(activeOperation?.method ?? 'GET', activeOperation?.path ?? '/', draft)} />
                </div>
                <div>
                  <p className="table-subtle">Example response</p>
                  <CodeBlock language="json" value={safeJsonStringify(activeOperation?.responseExample ?? { ok: true })} />
                </div>
              </div>

              {apiResult ? (
                <div className="docs-response-block">
                  <p className="table-subtle">
                    Last response: <strong>{apiResult.status}</strong> {apiResult.ok ? 'OK' : 'Error'} from <code>{apiResult.url}</code>
                  </p>
                  <CodeBlock language={apiResult.contentType.includes('application/json') ? 'json' : 'text'} value={apiResult.bodyText} />
                </div>
              ) : null}
            </Card>
          </div>
        )}
      </section>
    </div>
  );
}
