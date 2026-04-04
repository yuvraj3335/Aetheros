import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useEffect, useMemo, useState, useTransition } from 'react';
import type { CapturedEvent } from '../../../../shared/api-types.js';
import { OperationsPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CodeBlock,
  DataTable,
  DisclosureSection,
  EmptyState,
  Field,
  MetricCard,
  MetricGrid,
  Notice,
  PageHeader,
  SelectInput,
  TextInput,
  WorkflowHandoff,
} from '../components/ui.js';
import { clearRecentEvents, OPERATOR_QUERY_KEYS, recentEventsQueryOptions } from '../lib/api.js';
import { cn, formatMs, formatNumber, formatTime, safeJsonStringify } from '../lib/format.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  EYEBROW_CLASS,
  INLINE_BADGE_ROW_CLASS,
  INLINE_TABLE_CLASS,
  META_CLUSTER_CLASS,
  META_CLUSTER_ITEM_CLASS,
  MONO_TEXT_CLASS,
  RUNTIME_CODE_BLOCK_CLASS,
  SECTION_TITLE_CLASS,
  STACK_LIST_CLASS,
  STRIP_METRIC_CARD_CLASS,
  STRIP_METRIC_GRID_CLASS,
  SUPPORT_RAIL_CLASS,
  SURFACE_CARD_CLASS,
  SURFACE_COPY_CLASS,
  SURFACE_PANEL_CLASS,
  SURFACE_SECTION_CLASS,
  SURFACE_SECTION_HEADER_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
  TIMESTAMP_TEXT_CLASS,
} from '../lib/ui-classnames.js';
import { useOperatorUiState } from '../lib/ui-state.js';

interface EventSummaryBucket {
  key: string;
  count: number;
}

interface EventSummaryPath {
  path: string;
  count: number;
  errorCount: number;
  maxMs: number | null;
}

interface EventSummary {
  totalMatches: number;
  channels: EventSummaryBucket[];
  eventTypes: EventSummaryBucket[];
  levels: EventSummaryBucket[];
  statusClasses: EventSummaryBucket[];
  topPaths: EventSummaryPath[];
}

interface SafeMutationResponse<TBody> {
  ok: boolean;
  body: TBody | { error?: string } | null;
}

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

export function EventsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { eventFilters, setEventFilters, resetEventFilters, pushToast } = useOperatorUiState();
  const [selectedEventSeq, setSelectedEventSeq] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [pausedSnapshot, setPausedSnapshot] = useState<CapturedEvent[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const search = useDeferredValue(eventFilters.search);
  const recentEventsQuery = useQuery(recentEventsQueryOptions());

  const clearMutation = useMutation({
    mutationFn: clearRecentEvents,
    onSuccess: async (response) => {
      if (!response.ok) {
        pushToast(getSafeResponseError(response, 'Failed to clear recent events'), 'error');
        return;
      }
      pushToast('Recent events cleared', 'success');
      setSelectedEventSeq(null);
      setPausedSnapshot([]);
      await queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.recentEvents });
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Failed to clear recent events', 'error');
    },
  });

  const recentEventsLoading = recentEventsQuery.isPending && !recentEventsQuery.data;
  const recentEventsUnavailable = recentEventsQuery.isError && !recentEventsQuery.data;
  const sourceEvents = paused ? pausedSnapshot : (recentEventsQuery.data?.events ?? []);
  const activeFilters = useMemo(() => ({
    channel: eventFilters.channel,
    eventType: eventFilters.eventType,
    level: eventFilters.level,
    method: eventFilters.method,
    path: eventFilters.path,
    statusMin: eventFilters.statusMin,
    statusMax: eventFilters.statusMax,
  }), [
    eventFilters.channel,
    eventFilters.eventType,
    eventFilters.level,
    eventFilters.method,
    eventFilters.path,
    eventFilters.statusMin,
    eventFilters.statusMax,
  ]);
  const filteredEvents = useMemo(() => {
    return sourceEvents.filter((entry) => matchesFilter(entry, { ...activeFilters, search }));
  }, [activeFilters, search, sourceEvents]);
  const summary = useMemo(() => buildSummary(filteredEvents), [filteredEvents]);
  const failureMatches = useMemo(() => filteredEvents.filter((entry) => isFailure(entry)).length, [filteredEvents]);
  const failureSummary = useMemo(() => buildSummary(filteredEvents.filter((entry) => isFailure(entry))), [filteredEvents]);
  const uniquePathCount = useMemo(() => (
    new Set(filteredEvents.map((entry) => entry.path || '(unknown)')).size
  ), [filteredEvents]);
  const activeFilterCount = useMemo(() => (
    [
      eventFilters.channel,
      eventFilters.eventType,
      eventFilters.level,
      eventFilters.method,
      eventFilters.path,
      eventFilters.search,
      eventFilters.statusMin,
      eventFilters.statusMax,
    ].filter((value) => value.trim().length > 0).length
  ), [
    eventFilters.channel,
    eventFilters.eventType,
    eventFilters.level,
    eventFilters.method,
    eventFilters.path,
    eventFilters.search,
    eventFilters.statusMin,
    eventFilters.statusMax,
  ]);

  useEffect(() => {
    if (filteredEvents.length === 0) {
      if (selectedEventSeq !== null) {
        setSelectedEventSeq(null);
      }
      return;
    }

    if (selectedEventSeq === null || !filteredEvents.some((entry) => entry.seq === selectedEventSeq)) {
      setSelectedEventSeq(filteredEvents[0]?.seq ?? null);
    }
  }, [filteredEvents, selectedEventSeq]);

  const selectedEvent = useMemo(() => {
    return filteredEvents.find((entry) => entry.seq === selectedEventSeq) ?? filteredEvents[0] ?? null;
  }, [filteredEvents, selectedEventSeq]);
  const selectedEventPosition = selectedEvent
    ? filteredEvents.findIndex((entry) => entry.seq === selectedEvent.seq) + 1
    : 0;
  const methods = uniqueValues(sourceEvents.map((entry) => entry.method).filter(Boolean));
  const eventTypes = uniqueValues(sourceEvents.map((entry) => entry.eventType).filter(Boolean));
  const levels = uniqueValues(sourceEvents.map((entry) => entry.level).filter(Boolean));
  const channels = uniqueValues(sourceEvents.map((entry) => entry.channel).filter(Boolean));
  const bufferCount = paused
    ? pausedSnapshot.length
    : (recentEventsQuery.data?.stats?.currentCount ?? sourceEvents.length);
  const topFailureClass = failureSummary.statusClasses[0];
  const topPath = summary.topPaths[0];
  const hasTraffic = sourceEvents.length > 0;
  const nextStepDetail = activeFilterCount > 0
    ? `${formatNumber(summary.totalMatches)} matched event(s) out of ${formatNumber(sourceEvents.length)} buffered event(s) in the current slice.`
    : `${formatNumber(bufferCount)} event(s) are currently buffered for inspection.`;

  return (
    <OperationsPageTemplate
      className="grid gap-6"
      header={(
        <PageHeader
          {...withHelpId({
            eyebrow: 'Live Buffer',
            title: 'Event Inspector',
            description: (
              <p>
                Inspect the recent canonical event buffer, search across shaped payloads, and verify redaction,
                enrichment, and routing behavior without leaving PlugCore.
              </p>
            ),
            actions: (
              <div className={BUTTON_ROW_CLASS}>
                <Button
                  tone={paused ? 'success' : 'warning'}
                  onClick={() => {
                    if (paused) {
                      setPaused(false);
                      setPausedSnapshot([]);
                      return;
                    }
                    setPaused(true);
                    setPausedSnapshot(recentEventsQuery.data?.events ?? []);
                  }}
                >
                  {paused ? 'Resume Live' : 'Pause Live'}
                </Button>
                <Button busy={clearMutation.isPending} onClick={() => clearMutation.mutate()}>
                  Clear Buffer
                </Button>
              </div>
            ),
          }, 'event-inspector')}
        />
      )}
      notices={paused ? (
        <Notice tone="warning">
          Live updates are paused. You are reviewing a frozen snapshot of {formatNumber(pausedSnapshot.length)} event(s). Resume live traffic to catch new requests.
        </Notice>
      ) : recentEventsUnavailable ? (
        <Notice tone="danger">
          PlugCore could not load the recent-event buffer. Check the admin API or inspector runtime, then retry the live feed.
          <div className={BUTTON_ROW_CLASS}>
            <Button onClick={() => void recentEventsQuery.refetch()}>Retry loading events</Button>
          </div>
        </Notice>
      ) : recentEventsLoading ? (
        <Notice tone="info">
          PlugCore is loading the current event buffer and wiring up the live feed for the inspector.
        </Notice>
      ) : undefined}
      lead={(
        <div className="grid gap-4">
          {hasTraffic ? (
            <WorkflowHandoff
              className="border-y border-[var(--border-subtle)] bg-transparent px-0 py-4"
              eyebrow="Next move"
              title="Traffic is flowing. Review destinations next"
              summary="You have live evidence that PlugCore is capturing and shaping requests. Open Destinations to choose or verify where that traffic ships out of process."
              detail={topPath
                ? `${nextStepDetail} ${topPath.path} is the busiest matched path right now.`
                : nextStepDetail}
              actions={(
                <>
                  <ButtonLink to="/outputs" tone="primary">
                    Open Destinations
                  </ButtonLink>
                  <ButtonLink to="/delivery">
                    Open Delivery
                  </ButtonLink>
                </>
              )}
            />
          ) : null}
          <MetricGrid className={STRIP_METRIC_GRID_CLASS}>
            <MetricCard
              className={STRIP_METRIC_CARD_CLASS}
              label="Matched Events"
              value={formatNumber(summary.totalMatches)}
              detail={paused
                ? `${formatNumber(pausedSnapshot.length)} event(s) frozen in the paused snapshot`
                : `${formatNumber(bufferCount)} event(s) currently buffered live`}
            />
            <MetricCard
              className={STRIP_METRIC_CARD_CLASS}
              label="Failure Signals"
              value={formatNumber(failureMatches)}
              detail={topFailureClass
                ? `${topFailureClass.key} is the loudest failure class in the current slice`
                : 'No failure-class matches in the current filter set'}
            />
            <MetricCard
              className={STRIP_METRIC_CARD_CLASS}
              label="Unique Paths"
              value={formatNumber(uniquePathCount)}
              detail={topPath
                ? `${topPath.path} is the busiest path in the matched buffer`
                : 'No matched paths yet'}
            />
            <MetricCard
              className={STRIP_METRIC_CARD_CLASS}
              label="Active Filters"
              value={formatNumber(activeFilterCount)}
              detail={activeFilterCount > 0
                ? 'The evidence table is narrowed from the full live buffer'
                : 'Showing the full recent-event slice without additional filters'}
            />
          </MetricGrid>
        </div>
      )}
      workspace={(
        <Card
          {...withHelpId({
            className: SURFACE_CARD_CLASS,
            title: 'Evidence workspace',
            subtitle: 'Recent events stay primary while filters, slices, and path summaries remain compressed and subordinate.',
          }, 'event-inspector')}
        >
          <div className="grid items-start gap-6 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(13rem,16rem)]">
            <section className={SURFACE_PANEL_CLASS}>
              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEADER_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h3 className={SECTION_TITLE_CLASS}>Search the live slice first</h3>
                    <p className={BODY_TEXT_CLASS}>
                      Scan the latest shaped events before narrowing. Advanced filters stay available, but the live
                      evidence list remains the primary story on this route.
                    </p>
                  </div>
                  <div className={INLINE_BADGE_ROW_CLASS}>
                    <Badge tone={paused ? 'warning' : 'success'}>{paused ? 'Paused snapshot' : 'Live feed'}</Badge>
                    <Badge tone="default">{formatNumber(sourceEvents.length)} source events</Badge>
                    <Badge tone="info">
                      {activeFilterCount > 0 ? `${formatNumber(activeFilterCount)} filters active` : 'No filters active'}
                    </Badge>
                  </div>
                </div>
                <div className="grid gap-3 min-[960px]:grid-cols-[minmax(0,1fr)_auto] min-[960px]:items-end">
                  <Field
                    {...withHelpId({
                      label: 'Search',
                      hint: isPending ? 'Updating…' : 'Case-insensitive search across metadata and event payload',
                    }, 'event-inspector')}
                  >
                    <TextInput
                      placeholder="status 500 checkout auth"
                      value={eventFilters.search}
                      onChange={(event) => {
                        const value = event.currentTarget.value;
                        startTransition(() => setEventFilters({ search: value }));
                      }}
                    />
                  </Field>
                  {activeFilterCount > 0 ? (
                    <div className={BUTTON_ROW_CLASS}>
                      <Button onClick={resetEventFilters}>Reset Filters</Button>
                    </div>
                  ) : null}
                </div>
              </section>

              <DisclosureSection
                className={SURFACE_SECTION_CLASS}
                meta={activeFilterCount > 0 ? `${formatNumber(activeFilterCount)} active` : 'Ready'}
                open={filtersOpen}
                onOpenChange={setFiltersOpen}
                openLabel="Show advanced filters"
                closeLabel="Hide advanced filters"
                summary="Narrow the live buffer by channel, event type, level, path, or status range when the evidence stream gets noisy."
                title="Advanced filters"
                panelClassName="pt-2"
              >
                <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
                  <Field {...withHelpId({ label: 'Channel' }, 'event-inspector')}>
                    <SelectInput value={eventFilters.channel} onChange={(event) => setEventFilters({ channel: event.currentTarget.value })}>
                      <option value="">All channels</option>
                      {channels.map((value) => <option key={value} value={value}>{value}</option>)}
                    </SelectInput>
                  </Field>
                  <Field {...withHelpId({ label: 'Event type' }, 'event-inspector')}>
                    <SelectInput value={eventFilters.eventType} onChange={(event) => setEventFilters({ eventType: event.currentTarget.value })}>
                      <option value="">All events</option>
                      {eventTypes.map((value) => <option key={value} value={value}>{value}</option>)}
                    </SelectInput>
                  </Field>
                  <Field {...withHelpId({ label: 'Level' }, 'event-inspector')}>
                    <SelectInput value={eventFilters.level} onChange={(event) => setEventFilters({ level: event.currentTarget.value })}>
                      <option value="">All levels</option>
                      {levels.map((value) => <option key={value} value={value}>{value}</option>)}
                    </SelectInput>
                  </Field>
                  <Field {...withHelpId({ label: 'Method' }, 'event-inspector')}>
                    <SelectInput value={eventFilters.method} onChange={(event) => setEventFilters({ method: event.currentTarget.value })}>
                      <option value="">All methods</option>
                      {methods.map((value) => <option key={value} value={value}>{value}</option>)}
                    </SelectInput>
                  </Field>
                  <Field {...withHelpId({ label: 'Path contains' }, 'event-inspector')}>
                    <TextInput value={eventFilters.path} onChange={(event) => setEventFilters({ path: event.currentTarget.value })} />
                  </Field>
                  <Field {...withHelpId({ label: 'Min status' }, 'event-inspector')}>
                    <TextInput
                      inputMode="numeric"
                      placeholder="400"
                      value={eventFilters.statusMin}
                      onChange={(event) => setEventFilters({ statusMin: event.currentTarget.value })}
                    />
                  </Field>
                  <Field {...withHelpId({ label: 'Max status' }, 'event-inspector')}>
                    <TextInput
                      inputMode="numeric"
                      placeholder="599"
                      value={eventFilters.statusMax}
                      onChange={(event) => setEventFilters({ statusMax: event.currentTarget.value })}
                    />
                  </Field>
                </div>
              </DisclosureSection>

              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEADER_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h3 className={SECTION_TITLE_CLASS}>Recent evidence</h3>
                    <p className={BODY_TEXT_CLASS}>
                      Each row is the exact event PlugCore buffered. Select a row to inspect the stored shaped payload
                      without leaving the runtime surface.
                    </p>
                  </div>
                  <div className="grid gap-1 text-right">
                    <span className={TABLE_PRIMARY_CLASS}>{formatNumber(filteredEvents.length)} event(s) in view</span>
                    <span className={TABLE_SUBTLE_CLASS}>
                      {selectedEvent ? `Inspecting #${selectedEvent.seq}` : 'Select an event to inspect'}
                    </span>
                  </div>
                </div>
                {filteredEvents.length === 0 ? (
                  recentEventsUnavailable ? (
                    <EmptyState
                      actions={<Button onClick={() => void recentEventsQuery.refetch()}>Retry loading events</Button>}
                      title="Recent events unavailable"
                      message="PlugCore could not load the live event buffer. Retry once the admin API reconnects."
                      tone="error"
                    />
                  ) : recentEventsLoading ? (
                    <EmptyState
                      title="Loading recent events"
                      message="PlugCore is fetching the current event buffer and preparing live updates."
                      tone="loading"
                    />
                  ) : (
                    <EmptyState title="No matching events" message="The current filters do not match anything in the recent-event buffer." />
                  )
                ) : (
                  <DataTable
                    className={INLINE_TABLE_CLASS}
                    columns={[
                      {
                        key: 'request',
                        header: 'Request',
                        className: 'align-top',
                        render: (entry) => (
                          <div className="grid min-w-0 gap-2">
                            <button
                              aria-label={`Inspect event #${entry.seq} ${entry.method} ${entry.path}`}
                              aria-pressed={selectedEvent?.seq === entry.seq}
                              className={cn(
                                'inline-flex min-h-[2.75rem] max-w-full items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors',
                                selectedEvent?.seq === entry.seq
                                  ? 'border-[var(--accent-border)] bg-[hsl(204_66%_47%_/_0.06)] text-[var(--text)]'
                                  : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-soft)] hover:border-[var(--border)] hover:bg-[var(--surface-hover)]',
                              )}
                              type="button"
                              onClick={() => setSelectedEventSeq(entry.seq)}
                            >
                              <span className={MONO_TEXT_CLASS}>#{entry.seq}</span>
                              <span className="truncate text-[0.94rem] font-semibold tracking-[-0.01em] text-[var(--text)]">
                                {entry.method} {entry.path}
                              </span>
                            </button>
                            <div className={INLINE_BADGE_ROW_CLASS}>
                              <Badge tone={getEventTone(entry)}>{entry.eventType}</Badge>
                              <Badge tone={entry.channel === 'audit' ? 'info' : 'default'}>{entry.channel}</Badge>
                            </div>
                          </div>
                        ),
                      },
                      {
                        key: 'signal',
                        header: 'Signal',
                        className: 'align-top',
                        render: (entry) => (
                          <div className="grid gap-2">
                            <span className={TABLE_PRIMARY_CLASS}>{entry.level}</span>
                            <span className={TABLE_SUBTLE_CLASS}>{getStatusClass(entry)}</span>
                          </div>
                        ),
                      },
                      {
                        key: 'outcome',
                        header: 'Outcome',
                        className: 'align-top',
                        render: (entry) => (
                          <div className="grid gap-2">
                            <span className={TABLE_PRIMARY_CLASS}>{entry.statusCode ?? '-'}</span>
                            <span className={TABLE_SUBTLE_CLASS}>
                              {entry.durationMs === null || entry.durationMs === undefined ? '-' : formatMs(entry.durationMs)}
                            </span>
                          </div>
                        ),
                      },
                      {
                        key: 'captured',
                        header: 'Captured',
                        className: 'align-top whitespace-nowrap',
                        render: (entry) => (
                          <div className="grid gap-2">
                            <span className={TIMESTAMP_TEXT_CLASS}>{formatTime(entry.capturedAt)}</span>
                            <span className={TABLE_SUBTLE_CLASS}>buffered live</span>
                          </div>
                        ),
                      },
                    ]}
                    rows={filteredEvents}
                    getRowKey={(entry) => String(entry.seq)}
                  />
                )}
              </section>

              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEADER_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h3 className={SECTION_TITLE_CLASS}>Selected payload</h3>
                    <p className={BODY_TEXT_CLASS}>
                      This is the canonical JSON event PlugCore actually buffered after shaping, privacy, and routing logic.
                    </p>
                  </div>
                  {selectedEvent ? (
                    <div className={INLINE_BADGE_ROW_CLASS}>
                      <Badge tone={getEventTone(selectedEvent)}>{selectedEvent.eventType}</Badge>
                      <Badge tone={selectedEvent.channel === 'audit' ? 'info' : 'default'}>{selectedEvent.channel}</Badge>
                      <Badge tone="info">{selectedEvent.method}</Badge>
                    </div>
                  ) : null}
                </div>
                {!selectedEvent ? (
                  <EmptyState title="No event selected" message="Select a matched row to inspect the shaped payload." />
                ) : (
                  <div className="grid gap-4">
                    <div className="grid gap-3 border-b border-[var(--border-subtle)] pb-4 min-[820px]:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,0.72fr))]">
                      <div className="grid min-w-0 gap-2">
                        <strong className="block overflow-hidden text-ellipsis whitespace-nowrap text-[1rem] font-semibold tracking-[-0.02em] text-[var(--text)]">
                          {selectedEvent.path}
                        </strong>
                        <p className={BODY_TEXT_CLASS}>
                          Event #{formatNumber(selectedEvent.seq)} in the current matched slice (
                          {formatNumber(selectedEventPosition)} of {formatNumber(filteredEvents.length)}).
                        </p>
                      </div>
                      <EventDetailFact label="Captured" value={formatTime(selectedEvent.capturedAt)} />
                      <EventDetailFact label="Status" value={selectedEvent.statusCode === null || selectedEvent.statusCode === undefined ? '-' : String(selectedEvent.statusCode)} />
                      <EventDetailFact
                        label="Duration"
                        value={selectedEvent.durationMs === null || selectedEvent.durationMs === undefined ? '-' : formatMs(selectedEvent.durationMs)}
                      />
                    </div>
                    <div className="grid gap-2">
                      <div className={SURFACE_SECTION_HEADER_CLASS}>
                        <h4 className={SECTION_TITLE_CLASS}>Shaped payload</h4>
                        <span className={TABLE_SUBTLE_CLASS}>Stored exactly as emitted</span>
                      </div>
                      <CodeBlock className={RUNTIME_CODE_BLOCK_CLASS} language="json" value={safeJsonStringify(selectedEvent.event)} />
                    </div>
                  </div>
                )}
              </section>
            </section>

            <aside className={SUPPORT_RAIL_CLASS}>
              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEADER_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h3 className={SECTION_TITLE_CLASS}>Signal slices</h3>
                    <p className={BODY_TEXT_CLASS}>Quick counts from the current matched slice.</p>
                  </div>
                </div>
                <div className={STACK_LIST_CLASS}>
                  <SignalGroup
                    title="Failure classes"
                    items={summary.statusClasses.filter((entry) => entry.key !== 'n/a').slice(0, 3)}
                    emptyMessage="No matched failure classes yet."
                  />
                  <SignalGroup title="Channels" items={summary.channels.slice(0, 3)} emptyMessage="No matched channels yet." />
                  <SignalGroup title="Event types" items={summary.eventTypes.slice(0, 4)} emptyMessage="No matched event types yet." />
                </div>
              </section>

              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEADER_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h3 className={SECTION_TITLE_CLASS}>Top paths</h3>
                    <p className={BODY_TEXT_CLASS}>The busiest request paths in the current matched slice.</p>
                  </div>
                </div>
                {summary.topPaths.length ? (
                  <div className={STACK_LIST_CLASS}>
                    {summary.topPaths.map((entry) => (
                      <article
                        key={entry.path}
                        className="grid gap-2 border-t border-[var(--border-subtle)] py-2 first:border-t-0 first:pt-0 last:pb-0"
                      >
                        <div className={SURFACE_SECTION_HEADER_CLASS}>
                          <h4 className={MONO_TEXT_CLASS}>{entry.path}</h4>
                          <span className={TABLE_PRIMARY_CLASS}>{formatNumber(entry.count)} match(es)</span>
                        </div>
                        <div className={META_CLUSTER_CLASS}>
                          <span className={META_CLUSTER_ITEM_CLASS}>
                            <span className={EYEBROW_CLASS}>Failures</span>
                            <span className={TABLE_PRIMARY_CLASS}>{formatNumber(entry.errorCount)}</span>
                          </span>
                          <span className={META_CLUSTER_ITEM_CLASS}>
                            <span className={EYEBROW_CLASS}>Max latency</span>
                            <span className={TABLE_PRIMARY_CLASS}>{entry.maxMs === null ? '-' : formatMs(entry.maxMs)}</span>
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : recentEventsUnavailable ? (
                  <EmptyState
                    actions={<Button onClick={() => void recentEventsQuery.refetch()}>Retry loading events</Button>}
                    title="Path summary unavailable"
                    message="PlugCore could not load enough live event data to summarize busy paths. Retry once the admin API reconnects."
                    tone="error"
                  />
                ) : recentEventsLoading ? (
                  <EmptyState
                    title="Loading path summary"
                    message="PlugCore is fetching the current event buffer so the busiest paths can be summarized."
                    tone="loading"
                  />
                ) : (
                  <EmptyState title="No matching paths" message="Relax the filters or let more traffic pass through PlugCore." />
                )}
              </section>
            </aside>
          </div>
        </Card>
      )}
    />
  );
}

function EventDetailFact({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="grid gap-1">
      <span className={EYEBROW_CLASS}>{label}</span>
      <span className={TABLE_PRIMARY_CLASS}>{value}</span>
    </div>
  );
}

function SignalGroup({
  title,
  items,
  emptyMessage,
}: {
  title: string;
  items: EventSummaryBucket[];
  emptyMessage: string;
}): JSX.Element {
  return (
    <section className={SURFACE_SECTION_CLASS}>
      <div className={SURFACE_SECTION_HEADER_CLASS}>
        <h3 className="m-0 text-[0.98rem] font-semibold tracking-[-0.01em] text-[var(--text)]">{title}</h3>
      </div>
      {items.length ? (
        <div className={INLINE_BADGE_ROW_CLASS}>
          {items.map((entry) => (
            <span
              key={`${title}-${entry.key}`}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-soft)] px-3 py-1.5 text-[0.82rem] font-medium text-[var(--text-soft)]"
            >
              <strong className="font-semibold text-[var(--text)]">{entry.key || 'n/a'}</strong>
              <span>{formatNumber(entry.count)}</span>
            </span>
          ))}
        </div>
      ) : (
        <p className={BODY_TEXT_CLASS}>{emptyMessage}</p>
      )}
    </section>
  );
}

function uniqueValues(values: string[]): string[] {
  return Array.from(new Set(values)).sort((left, right) => left.localeCompare(right));
}

function matchesFilter(
  entry: CapturedEvent,
  filters: {
    channel: string;
    eventType: string;
    level: string;
    method: string;
    path: string;
    search: string;
    statusMin: string;
    statusMax: string;
  },
): boolean {
  if (filters.channel && entry.channel !== filters.channel) {
    return false;
  }
  if (filters.eventType && entry.eventType !== filters.eventType) {
    return false;
  }
  if (filters.level && entry.level !== filters.level) {
    return false;
  }
  if (filters.method && entry.method.toUpperCase() !== filters.method.toUpperCase()) {
    return false;
  }
  if (filters.path && !entry.path.includes(filters.path)) {
    return false;
  }
  if (filters.search && !matchesSearch(entry, filters.search)) {
    return false;
  }

  const min = Number(filters.statusMin);
  if (filters.statusMin && Number.isFinite(min) && (entry.statusCode === null || entry.statusCode === undefined || entry.statusCode < min)) {
    return false;
  }
  const max = Number(filters.statusMax);
  if (filters.statusMax && Number.isFinite(max) && (entry.statusCode === null || entry.statusCode === undefined || entry.statusCode > max)) {
    return false;
  }

  return true;
}

function matchesSearch(entry: CapturedEvent, search: string): boolean {
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return true;
  }

  const haystack = [
    entry.channel,
    entry.eventType,
    entry.level,
    entry.method,
    entry.path,
    entry.statusCode === null || entry.statusCode === undefined ? '' : String(entry.statusCode),
    entry.durationMs === null || entry.durationMs === undefined ? '' : String(entry.durationMs),
    safeJsonStringify(entry.event),
  ].join(' ').toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

function buildSummary(events: CapturedEvent[]): EventSummary {
  const channels = new Map<string, number>();
  const eventTypes = new Map<string, number>();
  const levels = new Map<string, number>();
  const statusClasses = new Map<string, number>();
  const pathStats = new Map<string, { count: number; errorCount: number; maxMs: number | null }>();

  events.forEach((event) => {
    incrementBucket(channels, event.channel ?? '');
    incrementBucket(eventTypes, event.eventType ?? '');
    incrementBucket(levels, event.level ?? '');
    incrementBucket(statusClasses, getStatusClass(event));

    const pathKey = event.path || '(unknown)';
    const current = pathStats.get(pathKey) ?? { count: 0, errorCount: 0, maxMs: null };
    current.count += 1;
    if (isFailure(event)) {
      current.errorCount += 1;
    }
    if (typeof event.durationMs === 'number') {
      current.maxMs = current.maxMs === null ? event.durationMs : Math.max(current.maxMs, event.durationMs);
    }
    pathStats.set(pathKey, current);
  });

  return {
    totalMatches: events.length,
    channels: sortBuckets(channels),
    eventTypes: sortBuckets(eventTypes),
    levels: sortBuckets(levels),
    statusClasses: sortBuckets(statusClasses),
    topPaths: Array.from(pathStats.entries())
      .map(([path, stats]) => ({ path, ...stats }))
      .sort((left, right) => right.count - left.count || right.errorCount - left.errorCount || left.path.localeCompare(right.path))
      .slice(0, 6),
  };
}

function incrementBucket(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function sortBuckets(map: Map<string, number>): EventSummaryBucket[] {
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((left, right) => right.count - left.count || left.key.localeCompare(right.key));
}

function getStatusClass(event: CapturedEvent): string {
  if (event.statusCode === null || event.statusCode === undefined) {
    return 'n/a';
  }
  return `${Math.floor(event.statusCode / 100)}xx`;
}

function getEventTone(event: CapturedEvent): 'default' | 'info' | 'warning' | 'error' {
  if (event.eventType === 'http.error' || event.level === 'error') {
    return 'error';
  }
  if (typeof event.statusCode === 'number' && event.statusCode >= 500) {
    return 'error';
  }
  if (typeof event.statusCode === 'number' && event.statusCode >= 400) {
    return 'warning';
  }
  if (event.eventType === 'http.request') {
    return 'info';
  }
  return 'default';
}

function isFailure(event: CapturedEvent): boolean {
  return event.eventType === 'http.error'
    || event.level === 'error'
    || (typeof event.statusCode === 'number' && event.statusCode >= 400);
}

function getSafeResponseError(
  response: SafeMutationResponse<unknown>,
  fallback: string,
): string {
  const body = response.body;
  if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' && body.error.trim()) {
    return body.error;
  }
  return fallback;
}
