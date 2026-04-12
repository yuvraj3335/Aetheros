import { useMutation } from '@tanstack/react-query';
import { ChevronDownIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type JSX } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import {
  Button,
  ButtonAnchor,
  ConfigViewer,
  EmptyState,
  MethodRoute,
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
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  DISCOVERY_INLINE_META_CLASS,
  ICON_BUTTON_FOCUS_CLASS,
  TEXT_LINK_CLASS,
} from '../lib/ui-classnames.js';

const DEFAULT_VISIBLE_QUESTION_COUNT = 8;
const DEFAULT_VISIBLE_ENDPOINT_COUNT = 20;

// ─── Layout ──────────────────────────────────────────────────────────────────
const WORKSPACE_CLASS = 'grid gap-10 px-[var(--route-content-inline)]';

// ─── Question index ───────────────────────────────────────────────────────────
const QUESTION_SECTION_CLASS = 'grid gap-5';
const SECTION_HEADER_CLASS =
  'flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] pb-3';
const QUESTION_LIST_CLASS = 'grid gap-0';
const QUESTION_ROW_CLASS =
  'group flex flex-col gap-3 border-b border-[var(--border-subtle)] py-4 first:pt-0 last:border-b-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6';
const QUESTION_ACTIONS_CLASS = 'flex shrink-0 items-center gap-3 sm:mt-0 mt-1';

// ─── API explorer ─────────────────────────────────────────────────────────────
const API_SECTION_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-6';

// Endpoint switcher trigger row
const SWITCHER_TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-left transition-[border-color,background-color] duration-[var(--motion-fast)] hover:border-[var(--border)] hover:bg-[var(--surface-hover)]';
const SWITCHER_TRIGGER_OPEN_CLASS =
  'border-[var(--border)] bg-[var(--surface-hover)]';

// Endpoint list
const ENDPOINT_LIST_CLASS =
  'grid gap-px rounded-[var(--radius-sm)] border border-[var(--border-subtle)] overflow-hidden bg-[var(--border-subtle)]';
const ENDPOINT_ITEM_CLASS =
  'flex w-full items-baseline gap-2.5 bg-[var(--bg-panel)] px-3 py-2 text-left transition-[background-color,color] duration-[var(--motion-fast)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-ring)]';
const ENDPOINT_ITEM_ACTIVE_CLASS =
  'bg-[var(--surface-accent-soft)] shadow-[inset_2px_0_0_var(--accent)] hover:bg-[var(--surface-accent-soft)]';
const ENDPOINT_ITEM_FOCUSED_CLASS =
  'bg-[var(--surface-hover)]';

// Endpoint detail
const ENDPOINT_BAR_CLASS =
  'flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-[var(--border-subtle)] pb-4';
const ENDPOINT_META_CLASS = 'flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1';
const ENDPOINT_ACTIONS_CLASS = 'flex shrink-0 items-center gap-2';
const DETAIL_SECTION_CLASS = 'grid gap-5';
const CODE_GRID_CLASS =
  'grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]';

// Request inputs
const INPUTS_TOGGLE_CLASS =
  'flex w-full items-center justify-between gap-2 py-2 text-left';
const INPUT_FIELD_CLASS = 'grid gap-1.5';
const INPUT_LABEL_CLASS =
  'text-[0.7rem] font-[600] uppercase tracking-[0.06em] text-[var(--text-muted)]';
const TEXTAREA_CLASS =
  '[font-family:var(--font-family-mono)] text-[0.8rem] leading-[1.6] min-h-[80px] resize-y bg-[var(--surface-code)] border-[var(--border-subtle)] shadow-inner';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildRequestPreview(
  selectedMethod: string,
  selectedPath: string,
  draft: LearnApiDraft,
): string {
  const parts = [`${selectedMethod} ${selectedPath}`];
  if (draft.headersText.trim()) parts.push('\nHeaders:\n' + draft.headersText.trim());
  if (draft.pathParamsText.trim()) parts.push('\nPath params:\n' + draft.pathParamsText.trim());
  if (draft.queryText.trim()) parts.push('\nQuery params:\n' + draft.queryText.trim());
  if (draft.bodyText.trim()) parts.push('\nBody:\n' + draft.bodyText.trim());
  return parts.join('\n');
}

function getHashTarget(
  to: LearnHowToEntry['primaryTo'] | LearnHowToEntry['secondaryTo'],
): string | null {
  if (!to) return null;
  if (typeof to === 'string') {
    const idx = to.indexOf('#');
    return idx === -1 ? null : to.slice(idx + 1);
  }
  return typeof to.hash === 'string' && to.hash.startsWith('#')
    ? to.hash.slice(1)
    : null;
}

function getEntryKindLabel(kind: LearnHowToEntry['kind']): string {
  switch (kind) {
    case 'api': return 'API';
    case 'tutorial': return 'Workflow';
    default: return 'Route';
  }
}

// ─── Endpoint switcher trigger ────────────────────────────────────────────────

function EndpointSwitcherTrigger({
  activeMethod,
  activePath,
  count,
  open,
  listId,
  onToggle,
  onKeyDown,
}: {
  activeMethod: string;
  activePath: string;
  count: number;
  open: boolean;
  listId: string;
  onToggle: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={listId}
      aria-haspopup="listbox"
      className={cn(
        SWITCHER_TRIGGER_CLASS,
        open && SWITCHER_TRIGGER_OPEN_CLASS,
        ICON_BUTTON_FOCUS_CLASS,
      )}
      onClick={onToggle}
      onKeyDown={onKeyDown}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="text-[0.72rem] font-[520] uppercase tracking-[0.05em] text-[var(--text-muted)]">
          Endpoint
        </span>
        <MethodRoute method={activeMethod} path={activePath} size="sm" />
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="tabular-nums text-[0.72rem] text-[var(--text-muted)]">{count}</span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-[var(--motion-fast)]',
            open && 'rotate-180',
          )}
        />
      </span>
    </button>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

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
    () => new Map(operations.map((op) => [op.anchorId, op])),
    [operations],
  );
  const hashOperationId = useMemo(() => {
    if (!location.hash) return null;
    return operationsByAnchor.get(location.hash.slice(1))?.id ?? null;
  }, [location.hash, operationsByAnchor]);

  const [howToSearch, setHowToSearch] = useState('');
  const [showAllQuestions, setShowAllQuestions] = useState(false);
  const [apiSearch, setApiSearch] = useState('');
  const [selectedOperationId, setSelectedOperationId] = useState('');
  const [endpointListOpen, setEndpointListOpen] = useState(false);
  const [showAllEndpoints, setShowAllEndpoints] = useState(false);
  // Keyboard-focused index within the visible endpoint list (-1 = none)
  const [focusedEndpointIndex, setFocusedEndpointIndex] = useState(-1);
  const [inputsOpen, setInputsOpen] = useState(false);
  const [draft, setDraft] = useState<LearnApiDraft>({
    pathParamsText: '',
    queryText: '',
    headersText: '',
    bodyText: '',
  });
  const [apiResult, setApiResult] = useState<LearnApiExecutionResult | null>(null);

  const endpointListRef = useRef<HTMLDivElement>(null);
  const endpointListId = 'endpoint-listbox';
  const pathParamsInputId = useId();
  const queryParamsInputId = useId();
  const headersInputId = useId();
  const bodyInputId = useId();

  const setDraftValue = <Key extends keyof LearnApiDraft>(
    key: Key,
    value: LearnApiDraft[Key],
  ) => setDraft((c) => ({ ...c, [key]: value }));

  const filteredHowToEntries = useMemo(
    () => filterLearnHowToEntries(howToEntries, howToSearch),
    [howToEntries, howToSearch],
  );
  const visibleHowToEntries = useMemo(
    () =>
      howToSearch.trim().length > 0 || showAllQuestions
        ? filteredHowToEntries
        : filteredHowToEntries.slice(0, DEFAULT_VISIBLE_QUESTION_COUNT),
    [filteredHowToEntries, howToSearch, showAllQuestions],
  );
  const hasMoreQuestions = filteredHowToEntries.length > visibleHowToEntries.length;

  const filteredOperations = useMemo(
    () => filterLearnApiOperations(operations, apiSearch),
    [apiSearch, operations],
  );
  const activeOperation = useMemo(
    () =>
      filteredOperations.find((op) => op.id === selectedOperationId) ??
      filteredOperations[0] ??
      null,
    [filteredOperations, selectedOperationId],
  );

  // The visible slice: always includes the active item even if it falls beyond the limit.
  const visibleOperations = useMemo(() => {
    if (showAllEndpoints) return filteredOperations;
    const slice = filteredOperations.slice(0, DEFAULT_VISIBLE_ENDPOINT_COUNT);
    if (
      activeOperation &&
      !slice.some((op) => op.id === activeOperation.id)
    ) {
      return [...slice, activeOperation];
    }
    return slice;
  }, [filteredOperations, showAllEndpoints, activeOperation]);

  const hasMoreEndpoints =
    !showAllEndpoints && filteredOperations.length > DEFAULT_VISIBLE_ENDPOINT_COUNT;

  // ── Effects ────────────────────────────────────────────────────────────────

  // Hash-driven scroll + selection
  useEffect(() => {
    if (!location.hash) return;
    const hashTarget = location.hash.slice(1);
    const operation = operationsByAnchor.get(hashTarget);
    if (operation) {
      setApiSearch('');
      setSelectedOperationId(operation.id);
      window.requestAnimationFrame(() => {
        document.getElementById('api-explorer')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
      return;
    }
    document.getElementById(hashTarget)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [capabilitiesQuery.data, location.hash, openApiQuery.data, operationsByAnchor, recipesQuery.data]);

  // Keep selected operation valid when filter changes
  useEffect(() => {
    if (filteredOperations.length === 0) return;
    if (hashOperationId && filteredOperations.some((op) => op.id === hashOperationId)) {
      if (selectedOperationId !== hashOperationId) setSelectedOperationId(hashOperationId);
      return;
    }
    const stillVisible = filteredOperations.some((op) => op.id === selectedOperationId);
    if (!selectedOperationId || !stillVisible) {
      setSelectedOperationId(filteredOperations[0]!.id);
    }
  }, [filteredOperations, hashOperationId, selectedOperationId]);

  // Reset draft + inputs when active endpoint changes
  useEffect(() => {
    if (!activeOperation) return;
    setDraft(createLearnApiDraft(activeOperation));
    setApiResult(null);
    setInputsOpen(false);
  }, [activeOperation]);

  // Question search resets show-all
  useEffect(() => {
    setShowAllQuestions(howToSearch.trim().length > 0);
  }, [howToSearch]);

  // API search opens list and resets show-all + focus
  useEffect(() => {
    if (apiSearch.trim().length > 0) setEndpointListOpen(true);
    setShowAllEndpoints(false);
    setFocusedEndpointIndex(-1);
  }, [apiSearch]);

  // Scroll focused item into view inside the list
  useEffect(() => {
    if (!endpointListOpen || focusedEndpointIndex < 0) return;
    const list = endpointListRef.current;
    if (!list) return;
    const item = list.querySelector<HTMLElement>(`[data-index="${focusedEndpointIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [endpointListOpen, focusedEndpointIndex]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const apiExecutionMutation = useMutation({
    mutationFn: async () => {
      if (!activeOperation) throw new Error('Choose an endpoint first');
      return executeLearnApiRequest(activeOperation, draft);
    },
    onSuccess: (result) => {
      setApiResult(result);
      pushToast(
        result.ok
          ? `Executed ${result.method} ${result.url}`
          : `${result.method} ${result.url} returned ${result.status}`,
        result.ok ? 'success' : 'error',
      );
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Request failed', 'error');
    },
  });

  const focusOperation = (hashTarget: string | null): void => {
    if (!hashTarget) return;
    const operation = operationsByAnchor.get(hashTarget);
    if (!operation) return;
    setApiSearch('');
    setSelectedOperationId(operation.id);
    window.requestAnimationFrame(() => {
      document.getElementById('api-explorer')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  };

  const runApiRequest = (): void => {
    if (!activeOperation) return;
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(activeOperation.method);
    if (isMutating) {
      const confirmed = window.confirm(
        `${activeOperation.method} ${activeOperation.path} can change the running Aetheros instance. Execute it anyway?`,
      );
      if (!confirmed) return;
    }
    apiExecutionMutation.mutate();
  };

  const handleSwitcherKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (!endpointListOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setEndpointListOpen(true);
        setFocusedEndpointIndex(
          visibleOperations.findIndex((op) => op.id === activeOperation?.id),
        );
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setEndpointListOpen(false);
      setFocusedEndpointIndex(-1);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedEndpointIndex((i) =>
        i < visibleOperations.length - 1 ? i + 1 : 0,
      );
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedEndpointIndex((i) =>
        i > 0 ? i - 1 : visibleOperations.length - 1,
      );
      return;
    }

    if ((e.key === 'Enter' || e.key === ' ') && focusedEndpointIndex >= 0) {
      e.preventDefault();
      const op = visibleOperations[focusedEndpointIndex];
      if (op) {
        setSelectedOperationId(op.id);
        setEndpointListOpen(false);
        setFocusedEndpointIndex(-1);
      }
    }
  };

  // ── Derived state ──────────────────────────────────────────────────────────

  const hasError = capabilitiesQuery.isError || recipesQuery.isError || openApiQuery.isError;
  const apiExplorerLoading = openApiQuery.isLoading && operations.length === 0;
  const apiExplorerUnavailable = !openApiQuery.isLoading && operations.length === 0;
  const apiFilterEmpty = operations.length > 0 && filteredOperations.length === 0;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <DiscoveryPageTemplate
      className="grid gap-6"
      header={(
        <PageHeader
          title="API reference"
          subtitle="Browse endpoints and inspect live admin API responses."
        />
      )}
      notices={hasError ? (
        <Notice tone="danger">
          Help desk could not load one or more source documents. Workflow prompts or API metadata may be incomplete.
        </Notice>
      ) : undefined}
      main={(
        <section className={WORKSPACE_CLASS}>

          {/* ── Question index ─────────────────────────────────────────── */}
          <section className={QUESTION_SECTION_CLASS} id="question-index">
            <header className={SECTION_HEADER_CLASS}>
              <h2 className="m-0 text-sm font-semibold text-[var(--text)]">
                Questions
                <span className="ml-2 text-[0.8rem] font-normal tabular-nums text-[var(--text-muted)]">
                  {filteredHowToEntries.length}
                </span>
              </h2>
            </header>

            <TextInput
              placeholder="Search — datadog audit events simulate…"
              value={howToSearch}
              onChange={(e) => setHowToSearch(e.currentTarget.value)}
              aria-label="Search the question index"
            />

            {filteredHowToEntries.length === 0 ? (
              <EmptyState
                title="No matching guidance"
                message="Try a workflow, destination, or runtime surface."
              />
            ) : (
              <div className={QUESTION_LIST_CLASS}>
                {visibleHowToEntries.map((entry) => (
                  <article key={entry.id} className={QUESTION_ROW_CLASS}>
                    <div className="grid min-w-0 gap-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-[0.9rem] font-[530] leading-snug text-[var(--text)]">
                          {entry.question}
                        </span>
                        <span className={cn(DISCOVERY_INLINE_META_CLASS, 'shrink-0')}>
                          {getEntryKindLabel(entry.kind)}
                        </span>
                      </div>
                      <p className="m-0 text-[0.8rem] text-[var(--text-muted)] leading-[1.5]">
                        {entry.summary}
                      </p>
                    </div>
                    <div className={QUESTION_ACTIONS_CLASS}>
                      <Link
                        className={cn(TEXT_LINK_CLASS, 'text-[0.85rem]')}
                        to={entry.primaryTo}
                        onClick={() => focusOperation(getHashTarget(entry.primaryTo))}
                      >
                        {entry.primaryLabel}
                      </Link>
                      {entry.secondaryLabel && entry.secondaryTo ? (
                        <Link
                          className={cn(TEXT_LINK_CLASS, 'text-[0.85rem]')}
                          to={entry.secondaryTo}
                          onClick={() => focusOperation(getHashTarget(entry.secondaryTo))}
                        >
                          {entry.secondaryLabel}
                        </Link>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}

            {hasMoreQuestions ? (
              <button
                type="button"
                className={cn(TEXT_LINK_CLASS, 'text-[0.85rem] self-start')}
                onClick={() => setShowAllQuestions(true)}
              >
                Show all {filteredHowToEntries.length} answers
              </button>
            ) : null}
          </section>

          {/* ── Live endpoint explorer ─────────────────────────────────── */}
          <section className={API_SECTION_CLASS} id="api-explorer">

            <header className={SECTION_HEADER_CLASS}>
              <h2 className="m-0 text-sm font-semibold text-[var(--text)]">
                Live endpoints
                <span className="ml-2 text-[0.8rem] font-normal tabular-nums text-[var(--text-muted)]">
                  {filteredOperations.length}/{operations.length}
                </span>
              </h2>
            </header>

            <TextInput
              placeholder="Filter — health metrics events rules…"
              value={apiSearch}
              onChange={(e) => setApiSearch(e.currentTarget.value)}
              aria-label="Filter live endpoints"
            />

            {apiExplorerLoading ? (
              <EmptyState
                title="Loading endpoints"
                message="OpenAPI metadata is loading from /api-docs/json."
                tone="loading"
              />
            ) : apiExplorerUnavailable ? (
              <EmptyState
                actions={<Button size="sm" onClick={() => void openApiQuery.refetch()}>Retry</Button>}
                title="Live API metadata unavailable"
                message="The OpenAPI document could not be loaded."
                tone="error"
              />
            ) : apiFilterEmpty ? (
              <EmptyState
                title="No matching endpoints"
                message="Clear the filter or try health, metrics, events, or rules."
              />
            ) : activeOperation ? (
              <div className="grid gap-3">

                {/* Switcher trigger */}
                <EndpointSwitcherTrigger
                  activeMethod={activeOperation.method}
                  activePath={activeOperation.path}
                  count={filteredOperations.length}
                  open={endpointListOpen}
                  listId={endpointListId}
                  onToggle={() => {
                    setEndpointListOpen((v) => !v);
                    setFocusedEndpointIndex(
                      endpointListOpen
                        ? -1
                        : visibleOperations.findIndex((op) => op.id === activeOperation.id),
                    );
                  }}
                  onKeyDown={handleSwitcherKeyDown}
                />

                {/* Endpoint list */}
                {endpointListOpen ? (
                  <div
                    ref={endpointListRef}
                    id={endpointListId}
                    role="listbox"
                    aria-label="Endpoints"
                    className={ENDPOINT_LIST_CLASS}
                  >
                    {visibleOperations.map((op, idx) => (
                      <button
                        key={op.id}
                        role="option"
                        aria-selected={op.id === activeOperation.id}
                        data-index={idx}
                        id={op.anchorId}
                        type="button"
                        className={cn(
                          ENDPOINT_ITEM_CLASS,
                          op.id === activeOperation.id && ENDPOINT_ITEM_ACTIVE_CLASS,
                          idx === focusedEndpointIndex &&
                            op.id !== activeOperation.id &&
                            ENDPOINT_ITEM_FOCUSED_CLASS,
                        )}
                        onClick={() => {
                          setSelectedOperationId(op.id);
                          setEndpointListOpen(false);
                          setFocusedEndpointIndex(-1);
                        }}
                        onMouseEnter={() => setFocusedEndpointIndex(idx)}
                      >
                        <MethodRoute method={op.method} path={op.path} size="sm" />
                        {op.id !== activeOperation.id ? (
                          <span className="min-w-0 truncate text-[0.75rem] text-[var(--text-muted)]">
                            {op.description}
                          </span>
                        ) : null}
                      </button>
                    ))}
                    {hasMoreEndpoints ? (
                      <button
                        type="button"
                        className="w-full bg-[var(--bg-panel)] px-3 py-2 text-left text-[0.78rem] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                        onClick={() => setShowAllEndpoints(true)}
                      >
                        Show all {filteredOperations.length} endpoints
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {/* Endpoint detail */}
                <section className={DETAIL_SECTION_CLASS}>

                  {/* Bar: method + path + tag + auth + actions */}
                  <div className={ENDPOINT_BAR_CLASS}>
                    <div className={ENDPOINT_META_CLASS}>
                      <MethodRoute method={activeOperation.method} path={activeOperation.path} />
                      <span aria-hidden className="select-none text-[var(--border-strong)]">·</span>
                      <span className="text-[0.78rem] text-[var(--text-muted)]">{activeOperation.tag}</span>
                      <span aria-hidden className="select-none text-[var(--border-strong)]">·</span>
                      <span className="text-[0.78rem] text-[var(--text-muted)]">
                        {activeOperation.requiresAuth ? 'auth required' : 'read-safe'}
                      </span>
                    </div>
                    <div className={ENDPOINT_ACTIONS_CLASS}>
                      <ButtonAnchor href="/api-docs" tone="ghost" size="xs">
                        Swagger
                      </ButtonAnchor>
                      <Button
                        tone="primary"
                        size="xs"
                        aria-label={`Run ${activeOperation.label}`}
                        disabled={apiExecutionMutation.isPending}
                        onClick={runApiRequest}
                      >
                        {apiExecutionMutation.isPending ? 'Running…' : 'Run'}
                      </Button>
                    </div>
                  </div>

                  {/* Description */}
                  {activeOperation.description ? (
                    <p className="m-0 text-[0.82rem] text-[var(--text-muted)] leading-[1.55]">
                      {activeOperation.description}
                    </p>
                  ) : null}

                  {/* Request + response panels */}
                  <div className={CODE_GRID_CLASS}>
                    <ConfigViewer
                      title="Request preview"
                      meta="HTTP"
                      value={buildRequestPreview(activeOperation.method, activeOperation.path, draft)}
                    />
                    <ConfigViewer
                      title="Example response"
                      meta="JSON"
                      value={safeJsonStringify(activeOperation.responseExample ?? { ok: true })}
                    />
                  </div>

                  {/* Request inputs — inline toggle */}
                  <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-3">
                    <button
                      type="button"
                      aria-expanded={inputsOpen}
                      className={cn(INPUTS_TOGGLE_CLASS, ICON_BUTTON_FOCUS_CLASS)}
                      onClick={() => setInputsOpen((v) => !v)}
                    >
                      <span className="text-[0.78rem] font-[510] text-[var(--text-muted)]">
                        Request inputs
                      </span>
                      <ChevronDownIcon
                        aria-hidden
                        className={cn(
                          'size-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-[var(--motion-fast)]',
                          inputsOpen && 'rotate-180',
                        )}
                      />
                    </button>

                    {inputsOpen ? (
                      <div className="grid gap-6 mt-2">
                        <div className="grid gap-6 min-[800px]:grid-cols-3">
                          <div className={INPUT_FIELD_CLASS}>
                            <label className={INPUT_LABEL_CLASS} htmlFor={pathParamsInputId}>Path params</label>
                            <TextArea
                              id={pathParamsInputId}
                              className={TEXTAREA_CLASS}
                              value={draft.pathParamsText}
                              onChange={(e) => setDraftValue('pathParamsText', e.currentTarget.value)}
                              aria-label="Path params JSON"
                            />
                          </div>
                          <div className={INPUT_FIELD_CLASS}>
                            <label className={INPUT_LABEL_CLASS} htmlFor={queryParamsInputId}>Query params</label>
                            <TextArea
                              id={queryParamsInputId}
                              className={TEXTAREA_CLASS}
                              value={draft.queryText}
                              onChange={(e) => setDraftValue('queryText', e.currentTarget.value)}
                              aria-label="Query params JSON"
                            />
                          </div>
                          <div className={INPUT_FIELD_CLASS}>
                            <label className={INPUT_LABEL_CLASS} htmlFor={headersInputId}>Headers</label>
                            <TextArea
                              id={headersInputId}
                              className={TEXTAREA_CLASS}
                              value={draft.headersText}
                              onChange={(e) => setDraftValue('headersText', e.currentTarget.value)}
                              aria-label="Headers JSON"
                            />
                          </div>
                        </div>
                        <div className={INPUT_FIELD_CLASS}>
                          <label className={INPUT_LABEL_CLASS} htmlFor={bodyInputId}>Body</label>
                          <TextArea
                            id={bodyInputId}
                            className={cn(TEXTAREA_CLASS, 'min-h-[200px]')}
                            value={draft.bodyText}
                            onChange={(e) => setDraftValue('bodyText', e.currentTarget.value)}
                            aria-label="Request body JSON"
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Response output */}
                  {apiResult ? (
                    <ConfigViewer
                      title={`${apiResult.status} ${apiResult.ok ? 'OK' : 'Error'}`}
                      meta={apiResult.contentType.includes('application/json') ? 'JSON' : 'TEXT'}
                      value={apiResult.bodyText}
                    />
                  ) : (
                    <p className="m-0 text-[0.78rem] text-[var(--text-muted)]">
                      Press{' '}
                      <span className="font-[560] text-[var(--text-soft)]">Run</span>{' '}
                      to execute this endpoint against the live Aetheros instance.
                    </p>
                  )}

                </section>
              </div>
            ) : (
              <EmptyState
                title="No endpoint selected"
                message="Pick a route from the endpoint list."
              />
            )}

          </section>

        </section>
      )}
    />
  );
}
