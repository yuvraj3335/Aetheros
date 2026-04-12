import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useMemo, useState, type JSX } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { asConfigSnapshot, configQueryOptions, recentEventsQueryOptions } from '../lib/api.js';
import { cn, formatNumber, parseJsonObject, parseJsonStringRecord, safeJsonStringify } from '../lib/format.js';
import { buildSimulationTargetOptions, getLoggingConfig, parseSimulationTargetValue } from '../lib/runtime.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  Badge,
  Button,
  ConfigViewer,
  KeyValueList,
  Notice,
  PageHeader,
  SelectInput,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { api } from '../lib/api.js';
import {
  BUTTON_ROW_CLASS,
  RUNTIME_PAGE_CLASS,
} from '../lib/ui-classnames.js';

type SimulatorSource = 'recent' | 'sample';
type EvidenceViewId = 'target' | 'shaped' | 'canonical' | 'routing';

interface SimulatorSample {
  eventType: string;
  channel: string;
  method: string;
  path: string;
  statusCode: string;
  requestBody: string;
  responseBody: string;
  requestHeaders: string;
  responseHeaders: string;
  state: string;
}

const DEFAULT_SAMPLE: SimulatorSample = {
  eventType: 'http.response',
  channel: 'http',
  method: 'POST',
  path: '/orders',
  statusCode: '200',
  requestBody: '{\n  "customerId": "cust-123",\n  "orderId": "ord-42"\n}',
  responseBody: '{\n  "ok": true,\n  "orderId": "ord-42"\n}',
  requestHeaders: '{\n  "content-type": "application/json"\n}',
  responseHeaders: '{\n  "content-type": "application/json"\n}',
  state: '{\n  "_log.tenant": "acme"\n}',
};

interface SimulationPreview {
  source?: {
    type?: string;
    summary?: string;
    seq?: number;
    eventType?: string;
    channel?: string;
    method?: string;
    path?: string;
    statusCode?: number;
  };
  policy?: {
    schemaProfile?: string;
    enrichmentProfiles?: string[];
    processorTemplates?: string[];
    processors?: Array<{
      id?: string;
      name?: string;
      type?: string;
    }>;
    privacy?: {
      redaction?: {
        profile?: string;
        template?: string;
        headers?: string[];
        queryParams?: string[];
        bodyFields?: string[];
      };
      masking?: {
        enabled?: boolean;
        template?: string;
        builtinPatterns?: unknown[];
        customPatterns?: string[];
        maskFields?: string[];
      };
    };
  };
  baseEvent?: unknown;
  canonicalEvent?: unknown | null;
  shapedEvent?: unknown | null;
  droppedByProcessor?: unknown | null;
  routing?: unknown;
  targetPreview?: unknown | null;
}

interface SimulationRoutingEntry {
  id?: string;
  label?: string;
  transport?: string;
  matched?: boolean;
  profile?: string;
  template?: string;
}

interface EvidenceView {
  id: EvidenceViewId;
  tabLabel: string;
  stageTitle: string;
  stageSummary: string;
  value: unknown | null;
  emptyTitle: string;
  emptyMessage: string;
  meta: string;
}

// ─── Field label ─────────────────────────────────────────────────────────────
const FIELD_LABEL_CLASS =
  'text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]';

// ─── Status pill ─────────────────────────────────────────────────────────────
function RunStatusPill({
  isPending,
  hasResult,
  isError,
}: {
  isPending: boolean;
  hasResult: boolean;
  isError: boolean;
}) {
  if (isPending) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--accent-border)] bg-[var(--surface-accent)] px-2 py-0.5 text-[0.72rem] font-semibold text-[var(--accent-deep)] tracking-[0.02em]">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent)]" />
        Running
      </span>
    );
  }
  if (isError) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--error-border)] bg-[var(--error-soft)] px-2 py-0.5 text-[0.72rem] font-semibold text-[var(--error)] tracking-[0.02em]">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--error)]" />
        Failed
      </span>
    );
  }
  if (hasResult) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--success-border)] bg-[var(--success-soft)] px-2 py-0.5 text-[0.72rem] font-semibold text-[var(--success)] tracking-[0.02em]">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
        Ready
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-transparent px-2 py-0.5 text-[0.72rem] font-semibold text-[var(--text-muted)] tracking-[0.02em]">
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
      Idle
    </span>
  );
}

// ─── Routing entry row ────────────────────────────────────────────────────────
function RoutingEntryRow({ entry }: { entry: SimulationRoutingEntry }) {
  const matched = entry.matched ?? false;
  return (
    <div className="flex items-center gap-3 border-t border-[var(--border-subtle)] py-2.5 first:border-t-0 first:pt-0">
      <span
        className={cn(
          'mt-px h-2 w-2 shrink-0 rounded-full',
          matched ? 'bg-[var(--success)]' : 'bg-[var(--border-strong)]',
        )}
      />
      <span className="min-w-0 flex-1 truncate text-[0.84rem] font-[500] leading-[1.4] text-[var(--text)]">
        {entry.label ?? entry.id ?? 'Output'}
      </span>
      {(entry.transport ?? entry.profile ?? entry.template) ? (
        <span className="shrink-0 text-[0.72rem] uppercase tracking-[0.06em] text-[var(--text-muted)]">
          {[entry.transport?.toUpperCase(), entry.profile ?? entry.template].filter(Boolean).join(' · ')}
        </span>
      ) : null}
      <span
        className={cn(
          'shrink-0 rounded-[var(--radius-xs)] px-1.5 py-px text-[0.68rem] font-semibold uppercase tracking-[0.05em]',
          matched
            ? 'bg-[var(--success-soft)] text-[var(--success)]'
            : 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
        )}
      >
        {matched ? 'Matched' : 'Skipped'}
      </span>
    </div>
  );
}

// ─── Meta fact (inspector strip item) ────────────────────────────────────────
function MetaFact({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
        {label}
      </span>
      <span className="text-[0.82rem] font-[500] text-[var(--text-soft)]">{value}</span>
    </span>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export function SimulatorPage(): JSX.Element {
  const { pushToast } = useOperatorUiState();
  const configQuery = useQuery(configQueryOptions());
  const recentEventsQuery = useQuery(recentEventsQueryOptions(50));
  const [sourceType, setSourceType] = useState<SimulatorSource>('recent');
  const [selectedSeq, setSelectedSeq] = useState('');
  const [target, setTarget] = useState('');
  const [overrideConfig, setOverrideConfig] = useState('');
  const [showOverride, setShowOverride] = useState(false);
  const [sample, setSample] = useState<SimulatorSample>(DEFAULT_SAMPLE);
  const [selectedEvidenceViewPreference, setSelectedEvidenceViewPreference] = useState<EvidenceViewId | null>(null);
  const sourceInputId = useId();
  const recentEventInputId = useId();
  const targetInputId = useId();
  const eventTypeInputId = useId();
  const channelInputId = useId();
  const methodInputId = useId();
  const statusCodeInputId = useId();
  const pathInputId = useId();
  const requestHeadersInputId = useId();
  const responseHeadersInputId = useId();
  const requestBodyInputId = useId();
  const responseBodyInputId = useId();
  const stateInputId = useId();
  const overrideConfigInputId = useId();

  const loggingConfig = getLoggingConfig(asConfigSnapshot(configQuery.data));
  const targetOptions = buildSimulationTargetOptions(loggingConfig);
  const recentEvents = recentEventsQuery.data?.events ?? [];
  const recentEventsLoading = recentEventsQuery.isPending && !recentEventsQuery.data;
  const recentEventsUnavailable = recentEventsQuery.isError && !recentEventsQuery.data;
  const configLoading = configQuery.isPending && !configQuery.data;
  const configUnavailable = configQuery.isError && !configQuery.data;

  const mutation = useMutation({
    mutationFn: async () => {
      const configOverride = parseJsonObject<Record<string, unknown>>(overrideConfig, 'Config override JSON');
      const parsedTarget = parseSimulationTargetValue(target);

      if (sourceType === 'recent') {
        if (!selectedSeq) {
          throw new Error('Choose a recent event to simulate');
        }
        return await api.simulateEvent({
          source: { type: 'recent', seq: Number(selectedSeq) },
          configOverride,
          target: parsedTarget,
        });
      }

      return await api.simulateEvent({
        source: {
          type: 'sample',
          sample: {
            eventType: sample.eventType as 'http.request' | 'http.response' | 'http.error',
            channel: sample.channel === 'audit' ? 'audit' : 'http',
            request: {
              method: sample.method,
              path: sample.path,
              body: sample.requestBody || undefined,
              headers: parseJsonStringRecord(sample.requestHeaders, 'Request headers JSON'),
            },
            response: sample.eventType === 'http.request' ? undefined : {
              statusCode: parseOptionalStatusCode(sample.statusCode),
              body: sample.responseBody || undefined,
              headers: parseJsonStringRecord(sample.responseHeaders, 'Response headers JSON'),
            },
            state: parseJsonObject<Record<string, unknown>>(sample.state, 'State JSON'),
          },
        },
        configOverride,
        target: parsedTarget,
      });
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Simulation failed', 'error');
    },
    onSuccess: () => {
      setSelectedEvidenceViewPreference(null);
      pushToast('Simulation preview ready', 'success');
    },
  });

  const simulation = mutation.data as SimulationPreview | undefined;
  const responseFieldsDisabled = sample.eventType === 'http.request';
  const runDisabled = mutation.isPending || (sourceType === 'recent' && (!selectedSeq || recentEventsLoading || recentEventsUnavailable));
  const routingEntries = getRoutingEntries(simulation);
  const evidenceViews = buildEvidenceViews(simulation, routingEntries);
  const selectedEvidenceView = useMemo(() => (
    evidenceViews.find((view) => view.id === selectedEvidenceViewPreference)?.id
      ?? getDefaultEvidenceView(simulation)
  ), [evidenceViews, selectedEvidenceViewPreference, simulation]);
  const activeEvidence = evidenceViews.find((view) => view.id === selectedEvidenceView) ?? evidenceViews[0];
  const matchedRouteCount = routingEntries.filter((entry) => entry.matched).length;
  const targetOptionCount = Math.max(targetOptions.length - 1, 0);
  const processorCount = simulation?.policy?.processors?.length ?? 0;
  const hasOverride = overrideConfig.trim().length > 0;

  // ─── Setup bar ───────────────────────────────────────────────────────────
  const setupBar = (
    <div className="sim-setup-surface border-b border-[var(--border-subtle)] pb-5">
      {/* Primary control row */}
      <div className="flex flex-wrap items-end gap-3">
        {/* Source type */}
        <div className="grid gap-1 min-w-[9rem]">
          <label className={FIELD_LABEL_CLASS} htmlFor={sourceInputId}>Source</label>
          <SelectInput
            id={sourceInputId}
            aria-label="Simulation source"
            value={sourceType}
            onChange={(event) => setSourceType(event.currentTarget.value as SimulatorSource)}
          >
            <option value="recent">Recent event</option>
            <option value="sample">Guided sample</option>
          </SelectInput>
        </div>

        {/* Event picker (recent mode only) */}
        {sourceType === 'recent' && (
          <div className="grid min-w-[13rem] flex-1 gap-1">
            <label className={FIELD_LABEL_CLASS} htmlFor={recentEventInputId}>
              {recentEventsLoading
                ? 'Event — loading…'
                : recentEventsUnavailable
                  ? 'Event — unavailable'
                  : `Event${recentEvents.length > 0 ? ` · ${recentEvents.length} buffered` : ''}`}
            </label>
            <SelectInput
              aria-label="Recent event"
              disabled={recentEventsLoading || recentEventsUnavailable || recentEvents.length === 0}
              id={recentEventInputId}
              value={selectedSeq}
              onChange={(event) => setSelectedSeq(event.currentTarget.value)}
            >
              <option value="">
                {recentEvents.length === 0 && !recentEventsLoading && !recentEventsUnavailable
                  ? 'No events buffered yet'
                  : 'Choose an event'}
              </option>
              {recentEvents.map((entry) => (
                <option key={entry.seq} value={String(entry.seq)}>
                  #{entry.seq} {entry.method} {entry.path} [{entry.eventType}]
                </option>
              ))}
            </SelectInput>
          </div>
        )}

        {/* Target */}
        <div className="grid gap-1 min-w-[12rem]">
          <label className={FIELD_LABEL_CLASS} htmlFor={targetInputId}>Target</label>
          {configUnavailable && (
            <p className="m-0 text-[0.72rem] text-[var(--warning)]">Config unavailable</p>
          )}
          <SelectInput
            aria-label="Target output / template"
            id={targetInputId}
            value={target}
            onChange={(event) => setTarget(event.currentTarget.value)}
          >
            {targetOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </SelectInput>
        </div>

        {/* Spacer */}
        <div className="flex-1 min-w-0" />

        {/* Config override toggle */}
        <Button
          type="button"
          tone={showOverride ? 'default' : 'ghost'}
          className="self-end h-9 px-3 text-[0.84rem]"
          onClick={() => setShowOverride((v) => !v)}
        >
          {hasOverride ? 'Override active' : 'Config override'}
        </Button>

        {/* Run CTA */}
        <Button
          tone="primary"
          disabled={runDisabled}
          className="self-end min-w-[9rem]"
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? 'Running…' : simulation ? 'Rerun' : 'Run simulation'}
        </Button>
      </div>

      {/* Sample fields (guided sample mode) */}
      {sourceType === 'sample' && (
        <div className="mt-4 grid gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-4">
          <div className="grid grid-cols-2 gap-3 min-[700px]:grid-cols-4">
            <div className="grid gap-1">
              <label className={FIELD_LABEL_CLASS} htmlFor={eventTypeInputId}>Event type</label>
              <SelectInput
                id={eventTypeInputId}
                value={sample.eventType}
                onChange={(event) => setSample((c) => ({ ...c, eventType: event.currentTarget.value }))}
              >
                <option value="http.request">http.request</option>
                <option value="http.response">http.response</option>
                <option value="http.error">http.error</option>
              </SelectInput>
            </div>
            <div className="grid gap-1">
              <label className={FIELD_LABEL_CLASS} htmlFor={channelInputId}>Channel</label>
              <SelectInput
                id={channelInputId}
                value={sample.channel}
                onChange={(event) => setSample((c) => ({ ...c, channel: event.currentTarget.value }))}
              >
                <option value="http">default</option>
                <option value="audit">audit</option>
              </SelectInput>
            </div>
            <div className="grid gap-1">
              <label className={FIELD_LABEL_CLASS} htmlFor={methodInputId}>Method</label>
              <TextInput
                id={methodInputId}
                value={sample.method}
                onChange={(event) => setSample((c) => ({ ...c, method: event.currentTarget.value }))}
              />
            </div>
            <div className="grid gap-1">
              <label className={FIELD_LABEL_CLASS} htmlFor={statusCodeInputId}>Status code</label>
              <TextInput
                disabled={responseFieldsDisabled}
                id={statusCodeInputId}
                inputMode="numeric"
                placeholder="200"
                value={sample.statusCode}
                onChange={(event) => setSample((c) => ({ ...c, statusCode: event.currentTarget.value }))}
              />
            </div>
          </div>
          <div className="grid gap-1">
            <label className={FIELD_LABEL_CLASS} htmlFor={pathInputId}>Path</label>
            <TextInput
              id={pathInputId}
              value={sample.path}
              onChange={(event) => setSample((c) => ({ ...c, path: event.currentTarget.value }))}
            />
          </div>
          {/* Payload details — collapsible */}
          <details className="group">
            <summary className="flex cursor-pointer select-none list-none items-center gap-2 text-[0.78rem] font-semibold text-[var(--text-soft)] hover:text-[var(--text)]">
              <span className="transition-transform group-open:rotate-90">▶</span>
              Payload details
              <span className="ml-auto text-[0.68rem] font-normal text-[var(--text-muted)]">
                {responseFieldsDisabled ? 'Request only' : 'Request + response'}
              </span>
            </summary>
            <div className="mt-3 grid gap-3">
              <div className="grid grid-cols-1 gap-3 min-[700px]:grid-cols-2">
                <div className="grid gap-1">
                  <label className={FIELD_LABEL_CLASS} htmlFor={requestHeadersInputId}>Request headers JSON</label>
                  <TextArea className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]" id={requestHeadersInputId} rows={3} value={sample.requestHeaders} onChange={(event) => setSample((c) => ({ ...c, requestHeaders: event.currentTarget.value }))} />
                </div>
                <div className="grid gap-1">
                  <label className={FIELD_LABEL_CLASS} htmlFor={responseHeadersInputId}>Response headers JSON</label>
                  <TextArea className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]" disabled={responseFieldsDisabled} id={responseHeadersInputId} rows={3} value={sample.responseHeaders} onChange={(event) => setSample((c) => ({ ...c, responseHeaders: event.currentTarget.value }))} />
                </div>
                <div className="grid gap-1">
                  <label className={FIELD_LABEL_CLASS} htmlFor={requestBodyInputId}>Request body</label>
                  <TextArea className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]" id={requestBodyInputId} rows={4} value={sample.requestBody} onChange={(event) => setSample((c) => ({ ...c, requestBody: event.currentTarget.value }))} />
                </div>
                <div className="grid gap-1">
                  <label className={FIELD_LABEL_CLASS} htmlFor={responseBodyInputId}>Response body</label>
                  <TextArea className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]" disabled={responseFieldsDisabled} id={responseBodyInputId} rows={4} value={sample.responseBody} onChange={(event) => setSample((c) => ({ ...c, responseBody: event.currentTarget.value }))} />
                </div>
              </div>
              <div className="grid gap-1">
                <label className={FIELD_LABEL_CLASS} htmlFor={stateInputId}>State JSON</label>
                <TextArea className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]" id={stateInputId} rows={3} value={sample.state} onChange={(event) => setSample((c) => ({ ...c, state: event.currentTarget.value }))} />
              </div>
            </div>
          </details>
        </div>
      )}

      {/* Config override panel */}
      {showOverride && (
        <div className="mt-3 grid gap-2">
          <div className="flex items-baseline gap-3">
            <label className={FIELD_LABEL_CLASS} htmlFor={overrideConfigInputId}>Config override JSON</label>
            <span className="text-[0.72rem] text-[var(--text-muted)]">
              {hasOverride ? 'Draft loaded — next run uses this config.' : 'Optional. Simulate a proposed change without applying it.'}
            </span>
          </div>
          <TextArea
            className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
            id={overrideConfigInputId}
            placeholder='{ "logging": { ... } }'
            rows={6}
            value={overrideConfig}
            onChange={(event) => setOverrideConfig(event.currentTarget.value)}
          />
          {hasOverride && (
            <div className={BUTTON_ROW_CLASS}>
              <Button tone="ghost" className="h-8 px-3 text-[0.82rem]" onClick={() => setOverrideConfig('')}>
                Clear override
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  // ─── Idle state ──────────────────────────────────────────────────────────
  const idleWorkspace = (
    <div className="pt-8 pb-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <RunStatusPill isPending={mutation.isPending} hasResult={false} isError={mutation.isError} />
        <p className="m-0 text-[0.84rem] text-[var(--text-muted)]">
          {mutation.isError
            ? 'Simulation failed — adjust inputs and retry.'
            : 'No run yet. Configure above and run.'}
        </p>
      </div>

      {/* Compact next-run snapshot — no card, just a light inline strip */}
      <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2.5 border-t border-[var(--border-subtle)] pt-4">
        {buildPreviewSnapshotEntries(
          sourceType,
          recentEventsLoading,
          recentEventsUnavailable,
          recentEvents.length,
          targetOptionCount,
          hasOverride,
        ).map((entry) => (
          <div key={entry.label} className="flex items-baseline gap-2">
            <dt className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              {entry.label}
            </dt>
            <dd className="m-0 text-[0.82rem] text-[var(--text-soft)]">{entry.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );

  // ─── Result workspace ────────────────────────────────────────────────────
  const resultWorkspace = simulation ? (
    <div className="grid gap-0 pt-0">
      {/* Inspector header — one-line meta strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border-subtle)] py-4">
        <RunStatusPill isPending={mutation.isPending} hasResult={!!simulation} isError={mutation.isError} />
        <span className="h-3.5 w-px shrink-0 bg-[var(--border-subtle)]" aria-hidden="true" />
        <MetaFact
          label="Source"
          value={
            simulation.source?.type === 'recent'
              ? `Recent #${simulation.source?.seq ?? '?'}`
              : 'Guided sample'
          }
        />
        {[simulation.source?.method, simulation.source?.path].filter(Boolean).length > 0 && (
          <MetaFact
            label="Route"
            value={[simulation.source?.method, simulation.source?.path, typeof simulation.source?.statusCode === 'number' ? `→ ${simulation.source.statusCode}` : ''].filter(Boolean).join(' ')}
          />
        )}
        <MetaFact
          label="Matched"
          value={routingEntries.length > 0 ? `${matchedRouteCount} of ${routingEntries.length}` : '—'}
        />
        <MetaFact label="Schema" value={simulation.policy?.schemaProfile ?? 'aetheros'} />
        {processorCount > 0 && (
          <MetaFact label="Processors" value={String(processorCount)} />
        )}
        {simulation.droppedByProcessor ? (
          <Badge tone="warning">Dropped before emission</Badge>
        ) : null}
        <div className="ml-auto">
          <Badge tone={activeEvidence ? 'info' : 'default'}>{activeEvidence?.tabLabel ?? 'Routing'}</Badge>
        </div>
      </div>

      {simulation.droppedByProcessor ? (
        <div className="mt-4">
          <Notice tone="warning">
            A processor dropped this event before emission. Review routing and processor result before changing config.
          </Notice>
        </div>
      ) : null}

      {/* Run facts + Route coverage */}
      <div className="mt-5 grid gap-6 min-[820px]:grid-cols-2 min-[820px]:gap-8">
        {/* Run facts */}
        <div className="grid gap-3">
          <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Run facts
          </p>
          <KeyValueList entries={buildRunFactEntries(simulation, routingEntries, getTargetLabel(target, targetOptions))} />
        </div>

        {/* Route coverage */}
        <div className="grid content-start gap-3">
          <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Route coverage
            {routingEntries.length > 0 && (
              <span className="ml-2 font-normal normal-case tracking-normal text-[var(--text-muted)]">
                — {matchedRouteCount} of {routingEntries.length} matched
              </span>
            )}
          </p>
          {routingEntries.length > 0 ? (
            <div>
              {routingEntries.map((entry, index) => (
                <RoutingEntryRow key={entry.id ?? index} entry={entry} />
              ))}
            </div>
          ) : (
            <p className="m-0 text-[0.84rem] text-[var(--text-muted)]">
              Routing-only preview — no concrete outputs in this config.
            </p>
          )}
        </div>
      </div>

      {/* Evidence tabs */}
      <div className="mt-6 border-t border-[var(--border-subtle)]">
        <Tabs
          className="grid"
          value={activeEvidence?.id ?? selectedEvidenceView}
          onValueChange={(nextValue) => setSelectedEvidenceViewPreference(nextValue as EvidenceViewId)}
        >
          <div className="border-b border-[var(--border-subtle)] pt-5">
            <TabsList
              aria-label="Simulation evidence views"
              className="grid h-auto w-full grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-0 rounded-none border-0 bg-transparent p-0"
            >
              {evidenceViews.map((view) => (
                <TabsTrigger
                  key={view.id}
                  className="flex h-auto w-full flex-col items-start gap-1 rounded-none border-0 border-b-2 border-transparent bg-transparent px-3 pb-3 pt-1 text-left shadow-none transition-[border-color,color] duration-[var(--motion-fast)] hover:border-[var(--border)] hover:text-[var(--text)] data-[state=active]:border-[var(--accent)] data-[state=active]:text-[var(--accent-deep)]"
                  id={`simulation-evidence-tab-${view.id}`}
                  onClick={() => setSelectedEvidenceViewPreference(view.id)}
                  value={view.id}
                >
                  <span className="text-[0.84rem] font-[600] leading-[1.3] text-[var(--text)]">{view.tabLabel}</span>
                  <span className="text-[0.68rem] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
                    {view.meta}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <div className="pt-5">
            {evidenceViews.map((view) => (
              <TabsContent
                key={view.id}
                className="mt-0"
                id={`simulation-evidence-panel-${view.id}`}
                value={view.id}
              >
                <ConfigViewer
                  title={view.tabLabel}
                  meta="JSON"
                  value={view.value ? safeJsonStringify(view.value) : undefined}
                  empty={view.emptyMessage}
                />
              </TabsContent>
            ))}
          </div>
        </Tabs>
      </div>
    </div>
  ) : null;

  return (
    <OperationsPageTemplate
      className={RUNTIME_PAGE_CLASS}
      header={(
        <PageHeader
          title="Payload simulator"
          subtitle="Preview routing, shaping, and destination payloads without real delivery."
          helpId="payload-simulator"
        />
      )}
      notices={(
        <>
          {configUnavailable ? (
            <Notice tone="warning">
              Config unavailable. Routing-summary previews still work.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void configQuery.refetch()}>Retry</Button>
              </div>
            </Notice>
          ) : configLoading ? (
            <Notice tone="info">Loading config…</Notice>
          ) : null}

          {sourceType === 'recent' ? (
            recentEventsUnavailable ? (
              <Notice tone="danger">
                Recent events unavailable. Switch to guided sample or retry.
                <div className={BUTTON_ROW_CLASS}>
                  <Button onClick={() => void recentEventsQuery.refetch()}>Retry</Button>
                </div>
              </Notice>
            ) : null
          ) : null}
        </>
      )}
      workspace={(
        <div className="grid gap-0">
          {setupBar}
          {simulation ? resultWorkspace : idleWorkspace}
        </div>
      )}
    />
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseOptionalStatusCode(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 100 || parsed > 599) {
    throw new Error('Status code must be a whole number between 100 and 599');
  }

  return parsed;
}

function getRoutingEntries(simulation: SimulationPreview | undefined): SimulationRoutingEntry[] {
  return Array.isArray(simulation?.routing)
    ? simulation.routing as SimulationRoutingEntry[]
    : [];
}

function getDefaultEvidenceView(simulation: SimulationPreview | undefined): EvidenceViewId {
  if (simulation?.targetPreview) {
    return 'target';
  }
  if (simulation?.shapedEvent) {
    return 'shaped';
  }
  if (simulation?.canonicalEvent) {
    return 'canonical';
  }

  return 'routing';
}

function buildEvidenceViews(
  simulation: SimulationPreview | undefined,
  routingEntries: SimulationRoutingEntry[],
): EvidenceView[] {
  const matchedRouteCount = routingEntries.filter((entry) => entry.matched).length;

  return [
    {
      id: 'target',
      tabLabel: 'Destination payload',
      stageTitle: 'Destination payload preview',
      stageSummary: 'Inspect the final request body Aetheros would deliver after schema shaping, routing, and target-specific payload formatting.',
      value: simulation?.targetPreview ?? null,
      emptyTitle: 'Routing summary only',
      emptyMessage: 'Choose a concrete output or reusable template to preview the final destination payload.',
      meta: getTargetPreviewMeta(simulation?.targetPreview),
    },
    {
      id: 'shaped',
      tabLabel: 'Schema-shaped event',
      stageTitle: 'Schema-shaped preview',
      stageSummary: 'Validate the event after Aetheros applies the active schema profile and before any target-specific serialization kicks in.',
      value: simulation?.shapedEvent ?? null,
      emptyTitle: 'No shaped preview available',
      emptyMessage: 'Aetheros did not produce a schema-shaped event for this simulation.',
      meta: simulation?.policy?.schemaProfile ?? 'Schema profile',
    },
    {
      id: 'canonical',
      tabLabel: 'Canonical event',
      stageTitle: 'Canonical event preview',
      stageSummary: 'Inspect the emitted Aetheros event before schema shaping or delivery-specific transformations change the payload.',
      value: simulation?.canonicalEvent ?? null,
      emptyTitle: 'No canonical event emitted',
      emptyMessage: 'This simulation did not produce a canonical event preview.',
      meta: simulation?.droppedByProcessor ? 'Dropped before emission' : 'Pre-schema evidence',
    },
    {
      id: 'routing',
      tabLabel: 'Routing summary',
      stageTitle: 'Routing summary',
      stageSummary: 'See which configured outputs or templates matched this event before you inspect the payload details.',
      value: simulation?.routing ?? null,
      emptyTitle: 'No routing summary available',
      emptyMessage: 'Aetheros did not return routing details for this simulation.',
      meta: routingEntries.length > 0
        ? `${formatNumber(matchedRouteCount)} of ${formatNumber(routingEntries.length)} matched`
        : 'No outputs configured',
    },
  ];
}

function buildPreviewSnapshotEntries(
  sourceType: SimulatorSource,
  recentEventsLoading: boolean,
  recentEventsUnavailable: boolean,
  recentEventCount: number,
  targetOptionCount: number,
  hasOverrideConfig: boolean,
): Array<{ label: string; value: string }> {
  return [
    {
      label: 'Source',
      value: sourceType === 'recent' ? 'Recent event replay' : 'Guided sample',
    },
    {
      label: 'Buffer',
      value: recentEventsUnavailable
        ? 'Unavailable'
        : recentEventsLoading
          ? 'Loading'
          : `${formatNumber(recentEventCount)} event(s)`,
    },
    {
      label: 'Targets',
      value: `${formatNumber(targetOptionCount)} available`,
    },
    {
      label: 'Override',
      value: hasOverrideConfig ? 'Draft loaded' : 'Off',
    },
  ];
}

function buildRunFactEntries(
  simulation: SimulationPreview,
  routingEntries: SimulationRoutingEntry[],
  targetLabel: string,
): Array<{ label: string; value: string }> {
  const matchedRouteCount = routingEntries.filter((entry) => entry.matched).length;
  const routeLabel = [simulation.source?.method, simulation.source?.path].filter(Boolean).join(' ');
  const statusLabel = typeof simulation.source?.statusCode === 'number'
    ? ` -> ${simulation.source.statusCode}`
    : '';

  return [
    {
      label: 'Source',
      value: simulation.source?.type === 'recent'
        ? `Recent event #${simulation.source?.seq ?? '?'}`
        : 'Guided sample',
    },
    {
      label: 'Route',
      value: routeLabel ? `${routeLabel}${statusLabel}` : 'Route unavailable',
    },
    {
      label: 'Target',
      value: targetLabel,
    },
    {
      label: 'Result',
      value: simulation.droppedByProcessor
        ? `Dropped by ${String(simulation.droppedByProcessor)}`
        : `${formatNumber(matchedRouteCount)} of ${formatNumber(routingEntries.length)} route${routingEntries.length === 1 ? '' : 's'} matched`,
    },
  ];
}

function getTargetLabel(value: string, options: Array<{ value: string; label: string }>): string {
  const selectedOption = options.find((option) => option.value === value);
  return selectedOption?.label ?? 'Routing summary only';
}

function getTargetPreviewMeta(targetPreview: unknown): string {
  if (!targetPreview || typeof targetPreview !== 'object') {
    return 'No target selected';
  }

  const previewRecord = targetPreview as Record<string, unknown>;
  const transport = typeof previewRecord.transport === 'string' ? previewRecord.transport.toUpperCase() : 'Target';
  const label = typeof previewRecord.label === 'string'
    ? previewRecord.label
    : typeof previewRecord.id === 'string'
      ? previewRecord.id
      : 'preview';

  return `${transport} · ${label}`;
}
