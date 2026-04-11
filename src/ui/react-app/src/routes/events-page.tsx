import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useEffect, useMemo, useState, useTransition, type ReactElement, type ReactNode } from 'react';
import type { CapturedEvent } from '../../../../shared/api-types.js';
import { ConfirmationDialog } from '../components/confirmation-dialog.js';
import {
  Badge,
  Button,
  ConfigViewer,
  DataTable,
  EmptyState,
  KeyFacts,
  PageHeader,
  SelectInput,
  type TableColumn,
  TextInput,
} from '../components/ui.js';
import {
  aggregateEventsQueryOptions,
  clearRecentEvents,
  OPERATOR_QUERY_KEYS,
  recentEventsQueryOptions,
} from '../lib/api.js';
import { cn, formatMs, formatNumber, formatTime, safeJsonStringify } from '../lib/format.js';
import type { AggregateEventsQuery, AggregateEventsResponse } from '../types/api.js';
import { useOperatorUiState, type EventFilterState } from '../lib/ui-state.js';

// ─── Types ─────────────────────────────────────────────────────────────────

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

type EventsPageView = 'buffer' | 'trends';

const RECENT_EVENTS_PAGE_SIZE = 120;
const MAX_RECENT_EVENTS_LIMIT = 1000;
const TRENDS_TOP_PATHS = '8';

// ─── Page ──────────────────────────────────────────────────────────────────

export function EventsPage(): ReactElement {
  const queryClient = useQueryClient();
  const { eventFilters, setEventFilters, resetEventFilters, pushToast } = useOperatorUiState();
  const [selectedEventSeq, setSelectedEventSeq] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [pausedSnapshot, setPausedSnapshot] = useState<CapturedEvent[]>([]);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [recentEventsLimit, setRecentEventsLimit] = useState(RECENT_EVENTS_PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeView, setActiveView] = useState<EventsPageView>('buffer');
  const [isPending, startTransition] = useTransition();
  const search = useDeferredValue(eventFilters.search);
  const recentEventsQuery = useQuery({
    ...recentEventsQueryOptions(recentEventsLimit),
    placeholderData: (previous) => previous,
  });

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
      setRecentEventsLimit(RECENT_EVENTS_PAGE_SIZE);
      setLoadingMore(false);
      await queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.eventsRoot });
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Failed to clear recent events', 'error');
    },
  });

  const recentEventsLoading = recentEventsQuery.isPending && !recentEventsQuery.data;
  const recentEventsUnavailable = recentEventsQuery.isError && !recentEventsQuery.data;

  const activeFilters = useMemo(() => ({
    channel: eventFilters.channel,
    eventType: eventFilters.eventType,
    level: eventFilters.level,
    method: eventFilters.method,
    path: eventFilters.path,
    statusMin: eventFilters.statusMin,
    statusMax: eventFilters.statusMax,
  }), [
    eventFilters.channel, eventFilters.eventType, eventFilters.level,
    eventFilters.method, eventFilters.path, eventFilters.statusMin, eventFilters.statusMax,
  ]);

  const aggregateQueryParams = useMemo<AggregateEventsQuery>(() => ({
    ...activeFilters,
    search,
    topPaths: TRENDS_TOP_PATHS,
  }), [activeFilters, search]);

  const aggregateEventsQuery = useQuery({
    ...aggregateEventsQueryOptions(aggregateQueryParams),
    enabled: activeView === 'trends',
  });

  const aggregateEventsLoading = aggregateEventsQuery.isPending && !aggregateEventsQuery.data;
  const aggregateEventsUnavailable = aggregateEventsQuery.isError && !aggregateEventsQuery.data;
  const sourceEvents = paused ? pausedSnapshot : (recentEventsQuery.data?.events ?? []);
  const filteredEvents = useMemo(
    () => sourceEvents.filter((e) => matchesFilter(e, { ...activeFilters, search })),
    [activeFilters, search, sourceEvents],
  );

  const summary = useMemo(() => buildSummary(filteredEvents), [filteredEvents]);
  const failureMatches = useMemo(() => filteredEvents.filter(isFailure).length, [filteredEvents]);
  const failureSummary = useMemo(() => buildSummary(filteredEvents.filter(isFailure)), [filteredEvents]);
  const uniquePathCount = useMemo(
    () => new Set(filteredEvents.map((e) => e.path || '(unknown)')).size,
    [filteredEvents],
  );
  const activeFilterCount = useMemo(() => (
    [
      eventFilters.channel, eventFilters.eventType, eventFilters.level,
      eventFilters.method, eventFilters.path, eventFilters.search,
      eventFilters.statusMin, eventFilters.statusMax,
    ].filter((v) => v.trim().length > 0).length
  ), [
    eventFilters.channel, eventFilters.eventType, eventFilters.level,
    eventFilters.method, eventFilters.path, eventFilters.search,
    eventFilters.statusMin, eventFilters.statusMax,
  ]);

  useEffect(() => {
    if (filteredEvents.length === 0) {
      if (selectedEventSeq !== null) setSelectedEventSeq(null);
      return;
    }
    if (selectedEventSeq === null || !filteredEvents.some((e) => e.seq === selectedEventSeq)) {
      setSelectedEventSeq(filteredEvents[0]?.seq ?? null);
    }
  }, [filteredEvents, selectedEventSeq]);

  const selectedEvent = useMemo(
    () => filteredEvents.find((e) => e.seq === selectedEventSeq) ?? filteredEvents[0] ?? null,
    [filteredEvents, selectedEventSeq],
  );
  const selectedEventPosition = selectedEvent
    ? filteredEvents.findIndex((e) => e.seq === selectedEvent.seq) + 1
    : 0;

  const methods = uniqueValues(sourceEvents.map((e) => e.method).filter(Boolean));
  const eventTypeOptions = uniqueValues(sourceEvents.map((e) => e.eventType).filter(Boolean));
  const levelOptions = uniqueValues(sourceEvents.map((e) => e.level).filter(Boolean));
  const channelOptions = uniqueValues(sourceEvents.map((e) => e.channel).filter(Boolean));

  const bufferCount = paused
    ? pausedSnapshot.length
    : (recentEventsQuery.data?.stats?.currentCount ?? sourceEvents.length);
  const hasMoreBufferedEvents = !paused
    && !recentEventsLoading
    && !recentEventsUnavailable
    && bufferCount > sourceEvents.length;

  const topFailureClass = failureSummary.statusClasses[0];

  useEffect(() => {
    if (!loadingMore) {
      return;
    }

    const loadedCount = recentEventsQuery.data?.events.length ?? 0;
    const expectedCount = Math.min(recentEventsLimit, recentEventsQuery.data?.stats?.currentCount ?? recentEventsLimit);
    if (loadedCount >= expectedCount || recentEventsQuery.isError) {
      setLoadingMore(false);
    }
  }, [loadingMore, recentEventsLimit, recentEventsQuery.data, recentEventsQuery.isError]);

  const handleLoadMore = (): void => {
    const nextLimit = Math.min(
      recentEventsLimit + RECENT_EVENTS_PAGE_SIZE,
      MAX_RECENT_EVENTS_LIMIT,
      recentEventsQuery.data?.stats?.currentCount ?? recentEventsLimit + RECENT_EVENTS_PAGE_SIZE,
    );
    if (nextLimit <= recentEventsLimit) {
      return;
    }

    setLoadingMore(true);
    setRecentEventsLimit(nextLimit);
  };

  return (
    <>
      <div className="grid min-h-0 w-full min-w-0 gap-0" data-slot="events-page">
        <PageHeader
          title="Live events"
          subtitle="Inspect recent captured traffic and verify shaping, routing, and redaction."
          actions={activeView === 'buffer' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={cn(
                  'inline-flex h-8 items-center gap-2 rounded-[var(--radius-sm)] border px-3 text-[0.82rem] font-medium transition-colors',
                  paused
                    ? 'border-[var(--warning-border,hsl(34_82%_38%_/_0.3))] bg-[hsl(34_82%_38%_/_0.06)] text-[var(--warning,hsl(34_82%_30%))] hover:bg-[hsl(34_82%_38%_/_0.1)]'
                    : 'border-[var(--border)] bg-transparent text-[var(--text-soft)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
                )}
                onClick={() => {
                  if (paused) {
                    setPaused(false);
                    setPausedSnapshot([]);
                  } else {
                    setPaused(true);
                    setPausedSnapshot(recentEventsQuery.data?.events ?? []);
                  }
                }}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'inline-block size-1.5 rounded-full',
                    paused ? 'bg-[var(--warning,hsl(34_82%_38%))]' : 'bg-[var(--success,hsl(155_57%_35%))] shadow-[0_0_0_0.2rem_hsl(155_57%_35%_/_0.15)]',
                  )}
                />
                {paused ? 'Paused' : 'Live'}
              </button>
              <Button
                busy={clearMutation.isPending}
                tone="outline"
                onClick={() => setClearConfirmOpen(true)}
              >
                Clear buffer
              </Button>
            </div>
          ) : (
            <Button
              busy={clearMutation.isPending}
              tone="outline"
              onClick={() => setClearConfirmOpen(true)}
            >
              Clear buffer
            </Button>
          )}
        />
      <div className="grid gap-0">
        <div className="border-b border-[var(--border-subtle)] py-3" aria-label="Events views" role="tablist">
          {[
            { value: 'buffer', label: 'Buffer' },
            { value: 'trends', label: 'Trends' },
          ].map((tab) => {
            const isActive = activeView === tab.value;

            return (
              <button
                key={tab.value}
                aria-controls={`events-view-${tab.value}`}
                aria-selected={isActive}
                className={cn(
                  'mr-4 border-0 border-b-2 border-transparent bg-transparent px-0 pb-2 pt-0 text-[0.84rem] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text)]',
                  isActive && 'border-[var(--accent)] text-[var(--text)]',
                )}
                id={`events-tab-${tab.value}`}
                role="tab"
                type="button"
                onClick={() => setActiveView(tab.value as EventsPageView)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeView === 'buffer' ? (
          <div
            aria-labelledby="events-tab-buffer"
            className="mt-0"
            id="events-view-buffer"
            role="tabpanel"
          >
          {paused && (
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[hsl(34_82%_38%_/_0.05)] px-0 py-3 text-sm text-[var(--text-soft)]">
              <span className="inline-block size-1.5 shrink-0 rounded-full bg-[var(--warning,hsl(34_82%_38%))]" />
              Paused — reviewing {formatNumber(pausedSnapshot.length)} frozen event(s).
              <button
                type="button"
                className="font-medium text-[var(--text)] underline-offset-2 hover:underline"
                onClick={() => { setPaused(false); setPausedSnapshot([]); }}
              >
                Resume
              </button>
            </div>
          )}
          {recentEventsUnavailable && !paused && (
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[hsl(5_63%_46%_/_0.05)] px-0 py-3 text-sm text-[var(--text-soft)]">
              <span className="inline-block size-1.5 shrink-0 rounded-full bg-[var(--error,hsl(5_63%_46%))]" />
              Could not reach the event buffer.
              <button
                type="button"
                className="font-medium text-[var(--text)] underline-offset-2 hover:underline"
                onClick={() => void recentEventsQuery.refetch()}
              >
                Retry
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[var(--border-subtle)] py-3 text-[0.8rem] text-[var(--text-muted)]">
            <LiveStatChip label="Buffered" value={formatNumber(bufferCount)} />
            <LiveStatChip label="Matched" value={formatNumber(summary.totalMatches)} />
            <LiveStatChip
              label="Failures"
              value={formatNumber(failureMatches)}
              tone={failureMatches > 0 ? 'error' : undefined}
            />
            <LiveStatChip label="Paths" value={formatNumber(uniquePathCount)} />
            {activeFilterCount > 0 && (
              <LiveStatChip
                label="Filters"
                value={String(activeFilterCount)}
                tone="accent"
              />
            )}
            {topFailureClass && (
              <span className="ml-auto text-[0.78rem] text-[var(--text-muted)]">
                Top failure: <strong className="font-medium text-[var(--text-soft)]">{topFailureClass.key}</strong>
              </span>
            )}
          </div>

          <div className="grid items-start gap-0 pt-5 min-[1101px]:grid-cols-[minmax(0,1fr)_260px]">
            <div className="grid min-w-0 gap-0 min-[1101px]:pr-8">
              <EventsFilterToolbar
                activeFilterCount={activeFilterCount}
                channelOptions={channelOptions}
                eventFilters={eventFilters}
                eventTypeOptions={eventTypeOptions}
                filtersOpen={filtersOpen}
                isPending={isPending}
                levelOptions={levelOptions}
                methods={methods}
                onSearchChange={(value) => {
                  startTransition(() => setEventFilters({ search: value }));
                }}
                onToggleFilters={() => setFiltersOpen((value) => !value)}
                resetEventFilters={resetEventFilters}
                setEventFilters={setEventFilters}
              />

              <div className="mt-4">
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="text-[0.78rem] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
                    Events
                  </span>
                  <span className="text-[0.78rem] text-[var(--text-muted)]">
                    {filteredEvents.length === 0 ? 'None' : `${formatNumber(filteredEvents.length)} result${filteredEvents.length === 1 ? '' : 's'}`}
                  </span>
                </div>

                {recentEventsLoading ? (
                  <EventListEmpty icon="loading" title="Loading events" message="Connecting to the live buffer…" />
                ) : recentEventsUnavailable ? (
                  <EventListEmpty
                    icon="error"
                    title="Buffer unavailable"
                    message="Could not load recent events."
                    action={<button type="button" className="mt-3 text-sm font-medium text-[var(--accent-deep)] underline-offset-2 hover:underline" onClick={() => void recentEventsQuery.refetch()}>Retry</button>}
                  />
                ) : filteredEvents.length === 0 ? (
                  <EventListEmpty
                    icon="empty"
                    title={activeFilterCount > 0 ? 'No matching events' : 'No events yet'}
                    message={activeFilterCount > 0 ? 'Try relaxing your filters or search.' : 'Traffic will appear here once requests flow through Aetheros.'}
                    action={activeFilterCount > 0 ? (
                      <button type="button" className="mt-3 text-sm font-medium text-[var(--accent-deep)] underline-offset-2 hover:underline" onClick={resetEventFilters}>Clear filters</button>
                    ) : null}
                  />
                ) : (
                  <>
                    <div className="divide-y divide-[var(--border-subtle)]" role="list">
                      {filteredEvents.map((entry) => {
                        const isSelected = selectedEvent?.seq === entry.seq;
                        const tone = getEventTone(entry);
                        return (
                          <button
                            key={entry.seq}
                            aria-label={`Inspect event #${entry.seq} ${entry.method} ${entry.path}`}
                            aria-pressed={isSelected}
                            className={cn(
                              'group flex w-full min-w-0 items-stretch gap-0 py-0 text-left transition-colors',
                              isSelected
                                ? 'bg-[hsl(204_66%_47%_/_0.05)]'
                                : 'hover:bg-[var(--surface-hover)]',
                            )}
                            role="listitem"
                            type="button"
                            onClick={() => setSelectedEventSeq(entry.seq)}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                'mr-3 w-[3px] shrink-0 self-stretch rounded-r-sm',
                                isSelected
                                  ? 'bg-[var(--accent,hsl(204_66%_47%))]'
                                  : tone === 'error'
                                    ? 'bg-[var(--error,hsl(5_63%_46%))] opacity-40 group-hover:opacity-70'
                                    : tone === 'warning'
                                      ? 'bg-[var(--warning,hsl(34_82%_38%))] opacity-40 group-hover:opacity-70'
                                      : 'bg-transparent',
                              )}
                            />
                            <div className="flex min-w-0 flex-1 flex-col gap-1 py-2.5 pr-3">
                              <div className="flex min-w-0 items-center gap-2">
                                <span className={cn(
                                  'shrink-0 rounded-[3px] px-1.5 py-0.5 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.04em]',
                                  getMethodStyle(entry.method),
                                )}>
                                  {entry.method}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-[0.88rem] font-medium tracking-[-0.01em] text-[var(--text)]">
                                  {entry.path}
                                </span>
                                {entry.statusCode != null && (
                                  <span className={cn(
                                    'shrink-0 text-[0.8rem] font-semibold tabular-nums',
                                    tone === 'error' ? 'text-[var(--error,hsl(5_63%_46%))]'
                                      : tone === 'warning' ? 'text-[var(--warning,hsl(34_82%_38%))]'
                                      : 'text-[var(--text-muted)]',
                                  )}>
                                    {entry.statusCode}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 text-[0.75rem] text-[var(--text-muted)]">
                                <span className="font-mono">{formatTime(entry.capturedAt)}</span>
                                {entry.durationMs != null && (
                                  <span>{formatMs(entry.durationMs)}</span>
                                )}
                                <span>{entry.channel}</span>
                                <span>{entry.eventType}</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {hasMoreBufferedEvents ? (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                        <p className="text-[0.8rem] text-[var(--text-muted)]">
                          Showing {formatNumber(sourceEvents.length)} of {formatNumber(bufferCount)} buffered events.
                        </p>
                        <Button busy={loadingMore} disabled={loadingMore} onClick={handleLoadMore}>
                          Load more
                        </Button>
                      </div>
                    ) : null}
                  </>
                )}
              </div>

              <div className="mt-6 border-t border-[var(--border-subtle)] pt-6">
                <PayloadInspector
                  event={selectedEvent}
                  position={selectedEventPosition}
                  total={filteredEvents.length}
                />
              </div>
            </div>

            <aside className="grid content-start gap-5 border-t border-[var(--border-subtle)] pt-5 min-[1101px]:border-l min-[1101px]:border-t-0 min-[1101px]:pl-6 min-[1101px]:pt-0">
              <RailSection title="Failure classes">
                <BucketList
                  items={summary.statusClasses.filter((e) => e.key !== 'n/a').slice(0, 5)}
                  emptyMessage="No failures in current slice."
                />
              </RailSection>

              <RailSection title="Channels">
                <BucketList items={summary.channels.slice(0, 5)} emptyMessage="No matched channels." />
              </RailSection>

              <RailSection title="Event types">
                <BucketList items={summary.eventTypes.slice(0, 5)} emptyMessage="No matched event types." />
              </RailSection>

              <RailSection title="Top paths">
                {summary.topPaths.length ? (
                  <div className="grid gap-3">
                    {summary.topPaths.slice(0, 5).map((entry) => (
                      <div key={entry.path} className="grid gap-1 border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:pt-0">
                        <span className="block truncate font-mono text-[0.78rem] text-[var(--text-soft)]" title={entry.path}>
                          {entry.path}
                        </span>
                        <div className="flex items-center gap-3 text-[0.75rem] text-[var(--text-muted)]">
                          <span>{formatNumber(entry.count)} req</span>
                          {entry.errorCount > 0 && (
                            <span className="text-[var(--error,hsl(5_63%_46%))]">{formatNumber(entry.errorCount)} err</span>
                          )}
                          {entry.maxMs != null && <span>{formatMs(entry.maxMs)} max</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[0.8rem] text-[var(--text-muted)]">No matched paths yet.</p>
                )}
              </RailSection>
            </aside>
          </div>
          </div>
        ) : (
          <div
            aria-labelledby="events-tab-trends"
            className="mt-0"
            id="events-view-trends"
            role="tabpanel"
          >
          <div className="grid gap-0 pt-5">
            <EventsFilterToolbar
              activeFilterCount={activeFilterCount}
              channelOptions={channelOptions}
              eventFilters={eventFilters}
              eventTypeOptions={eventTypeOptions}
              filtersOpen={filtersOpen}
              isPending={isPending}
              levelOptions={levelOptions}
              methods={methods}
              onSearchChange={(value) => {
                startTransition(() => setEventFilters({ search: value }));
              }}
              onToggleFilters={() => setFiltersOpen((value) => !value)}
              resetEventFilters={resetEventFilters}
              setEventFilters={setEventFilters}
            />

            <EventTrendsWorkspace
              activeFilterCount={activeFilterCount}
              loading={aggregateEventsLoading}
              onRetry={() => void aggregateEventsQuery.refetch()}
              stats={aggregateEventsQuery.data?.stats}
              summary={aggregateEventsQuery.data?.summary}
              unavailable={aggregateEventsUnavailable}
            />
          </div>
          </div>
        )}
      </div>
      </div>

      <ConfirmationDialog
        busy={clearMutation.isPending}
        confirmLabel="Clear buffer"
        confirmTone="danger"
        description={`Remove ${formatNumber(bufferCount)} buffered event${bufferCount === 1 ? '' : 's'} from the live inspector. New traffic will appear again as Aetheros captures it.`}
        open={clearConfirmOpen}
        title="Clear event buffer?"
        onConfirm={() => {
          setClearConfirmOpen(false);
          clearMutation.mutate();
        }}
        onOpenChange={setClearConfirmOpen}
      />
    </>
  );
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function LiveStatChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'error' | 'accent';
}): ReactElement {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="text-[0.75rem] text-[var(--text-muted)]">{label}</span>
      <span className={cn(
        'text-[0.82rem] font-semibold tabular-nums',
        tone === 'error' ? 'text-[var(--error,hsl(5_63%_46%))]'
          : tone === 'accent' ? 'text-[var(--accent-deep)]'
          : 'text-[var(--text-soft)]',
      )}>
        {value}
      </span>
    </span>
  );
}

function EventsFilterToolbar({
  activeFilterCount,
  channelOptions,
  eventFilters,
  eventTypeOptions,
  filtersOpen,
  isPending,
  levelOptions,
  methods,
  onSearchChange,
  onToggleFilters,
  resetEventFilters,
  setEventFilters,
}: {
  activeFilterCount: number;
  channelOptions: string[];
  eventFilters: EventFilterState;
  eventTypeOptions: string[];
  filtersOpen: boolean;
  isPending: boolean;
  levelOptions: string[];
  methods: string[];
  onSearchChange(value: string): void;
  onToggleFilters(): void;
  resetEventFilters(): void;
  setEventFilters(update: Partial<EventFilterState>): void;
}): ReactElement {
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-[14px] -translate-y-1/2 text-[var(--text-muted)]"
            fill="none" stroke="currentColor" strokeWidth={1.8}
            viewBox="0 0 24 24"
          >
            <circle cx={11} cy={11} r={8} />
            <path d="m21 21-4.35-4.35" strokeLinecap="round" />
          </svg>
          <input
            aria-label="Search events"
            className={cn(
              'h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-field)] pl-8 pr-3 text-sm text-[var(--text-soft)] placeholder:text-[var(--text-placeholder)]',
              'transition-[border-color,background-color] focus-visible:border-[var(--accent)] focus-visible:bg-[var(--bg-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]',
              isPending && 'opacity-60',
            )}
            placeholder="Search paths, status, payload…"
            type="search"
            value={eventFilters.search}
            onChange={(event) => onSearchChange(event.currentTarget.value)}
          />
        </div>
        <button
          type="button"
          className={cn(
            'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 text-[0.82rem] font-medium transition-colors',
            filtersOpen || activeFilterCount > 0
              ? 'border-[var(--accent-border)] bg-[hsl(204_66%_47%_/_0.06)] text-[var(--accent-deep)]'
              : 'border-[var(--border)] bg-transparent text-[var(--text-soft)] hover:border-[var(--border-strong)] hover:text-[var(--text)]',
          )}
          onClick={onToggleFilters}
        >
          <svg aria-hidden="true" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
            <path d="M3 6h18M7 12h10M11 18h2" strokeLinecap="round" />
          </svg>
          Filters
          {activeFilterCount > 0 && (
            <span className="inline-flex size-4 items-center justify-center rounded-full bg-[var(--accent-deep)] text-[0.68rem] font-semibold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
        {activeFilterCount > 0 && (
          <button
            type="button"
            className="text-[0.8rem] text-[var(--text-muted)] underline-offset-2 hover:text-[var(--text-soft)] hover:underline"
            onClick={resetEventFilters}
          >
            Reset
          </button>
        )}
      </div>

      {filtersOpen && (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-soft,var(--bg-panel))] p-4">
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
            <CompactFilterField label="Channel">
              <SelectInput disabled={channelOptions.length === 0} value={eventFilters.channel} onChange={(e) => setEventFilters({ channel: e.currentTarget.value })}>
                <option value="">All channels</option>
                {channelOptions.map((v) => <option key={v} value={v}>{v}</option>)}
              </SelectInput>
            </CompactFilterField>
            <CompactFilterField label="Event type">
              <SelectInput disabled={eventTypeOptions.length === 0} value={eventFilters.eventType} onChange={(e) => setEventFilters({ eventType: e.currentTarget.value })}>
                <option value="">All types</option>
                {eventTypeOptions.map((v) => <option key={v} value={v}>{v}</option>)}
              </SelectInput>
            </CompactFilterField>
            <CompactFilterField label="Level">
              <SelectInput disabled={levelOptions.length === 0} value={eventFilters.level} onChange={(e) => setEventFilters({ level: e.currentTarget.value })}>
                <option value="">All levels</option>
                {levelOptions.map((v) => <option key={v} value={v}>{v}</option>)}
              </SelectInput>
            </CompactFilterField>
            <CompactFilterField label="Method">
              <SelectInput disabled={methods.length === 0} value={eventFilters.method} onChange={(e) => setEventFilters({ method: e.currentTarget.value })}>
                <option value="">All methods</option>
                {methods.map((v) => <option key={v} value={v}>{v}</option>)}
              </SelectInput>
            </CompactFilterField>
            <CompactFilterField label="Path contains">
              <TextInput value={eventFilters.path} onChange={(e) => setEventFilters({ path: e.currentTarget.value })} />
            </CompactFilterField>
            <CompactFilterField label="Min status">
              <TextInput inputMode="numeric" placeholder="400" value={eventFilters.statusMin} onChange={(e) => setEventFilters({ statusMin: e.currentTarget.value })} />
            </CompactFilterField>
            <CompactFilterField label="Max status">
              <TextInput inputMode="numeric" placeholder="599" value={eventFilters.statusMax} onChange={(e) => setEventFilters({ statusMax: e.currentTarget.value })} />
            </CompactFilterField>
          </div>
        </div>
      )}
    </div>
  );
}

function CompactFilterField({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="grid gap-1">
      <label className="text-[0.75rem] font-medium text-[var(--text-muted)]">{label}</label>
      {children}
    </div>
  );
}

function EventListEmpty({
  icon,
  title,
  message,
  action,
}: {
  icon: 'empty' | 'error' | 'loading';
  title: string;
  message: string;
  action?: ReactNode;
}): ReactElement {
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--border-subtle)] py-12 text-center">
      {icon === 'loading' && (
        <span className="mb-3 inline-block size-5 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--text-muted)]" aria-hidden="true" />
      )}
      {icon === 'error' && (
        <span aria-hidden="true" className="mb-3 text-[1.5rem] text-[var(--error,hsl(5_63%_46%))]">·</span>
      )}
      {icon === 'empty' && (
        <span aria-hidden="true" className="mb-3 inline-block size-5 rounded-full border-2 border-dashed border-[var(--border)]" />
      )}
      <p className="text-[0.88rem] font-medium text-[var(--text-soft)]">{title}</p>
      <p className="mt-1 max-w-[22rem] text-[0.8rem] text-[var(--text-muted)]">{message}</p>
      {action}
    </div>
  );
}

function PayloadInspector({
  event,
  position,
  total,
}: {
  event: CapturedEvent | null;
  position: number;
  total: number;
}): ReactElement {
  const [activeTab, setActiveTab] = useState<'payload' | 'meta'>('payload');

  if (!event) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--border-subtle)] py-12 text-center">
        <span aria-hidden="true" className="mb-3 inline-block size-5 rounded-full border-2 border-dashed border-[var(--border)]" />
        <p className="text-[0.88rem] font-medium text-[var(--text-soft)]">No event selected</p>
        <p className="mt-1 text-[0.8rem] text-[var(--text-muted)]">Select an event to inspect the final shaped payload.</p>
      </div>
    );
  }

  const tone = getEventTone(event);

  return (
    <div className="grid gap-0">
      {/* Inspector header */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className={cn(
              'shrink-0 rounded-[3px] px-1.5 py-0.5 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.04em]',
              getMethodStyle(event.method),
            )}>
              {event.method}
            </span>
            <span className="min-w-0 truncate text-[0.94rem] font-semibold tracking-[-0.02em] text-[var(--text)]">
              {event.path}
            </span>
          </div>
          <div className="flex items-center gap-3 text-[0.75rem] text-[var(--text-muted)]">
            <span>#{event.seq}</span>
            <span>{position} of {total}</span>
            <span className="font-mono">{formatTime(event.capturedAt)}</span>
            {event.statusCode != null && (
              <span className={cn(
                'font-semibold',
                tone === 'error' ? 'text-[var(--error,hsl(5_63%_46%))]'
                  : tone === 'warning' ? 'text-[var(--warning,hsl(34_82%_38%))]'
                  : '',
              )}>
                {event.statusCode}
              </span>
            )}
            {event.durationMs != null && <span>{formatMs(event.durationMs)}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={getEventTone(event)}>{event.eventType}</Badge>
          <Badge tone={event.channel === 'audit' ? 'info' : 'default'}>{event.channel}</Badge>
        </div>
      </div>

      {/* Tab bar */}
      <div className="mb-4 flex items-center gap-1 border-b border-[var(--border-subtle)]">
        {(['payload', 'meta'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={cn(
              'relative -mb-px h-8 px-3 text-[0.82rem] font-medium capitalize transition-colors',
              activeTab === tab
                ? 'border-b-2 border-[var(--accent,hsl(204_66%_47%))] text-[var(--text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-soft)]',
            )}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'payload' ? 'Payload' : 'Metadata'}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'payload' && (
        <ConfigViewer
          title="Shaped payload"
          meta="JSON"
          value={safeJsonStringify(event.event)}
        />
      )}

      {activeTab === 'meta' && (
        <div className="grid gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-soft,var(--bg-panel))] p-4 text-[0.82rem]">
          {[
            ['Sequence', `#${event.seq}`],
            ['Path', event.path],
            ['Method', event.method],
            ['Status', event.statusCode != null ? String(event.statusCode) : '—'],
            ['Duration', event.durationMs != null ? formatMs(event.durationMs) : '—'],
            ['Channel', event.channel ?? '—'],
            ['Event type', event.eventType ?? '—'],
            ['Level', event.level ?? '—'],
            ['Captured', formatTime(event.capturedAt)],
          ].map(([label, value]) => (
            <div key={label} className="flex min-w-0 items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] pb-3 last:border-b-0 last:pb-0">
              <span className="shrink-0 text-[var(--text-muted)]">{label}</span>
              <span className="min-w-0 truncate font-mono text-[var(--text-soft)]" title={value ?? undefined}>{value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EventTrendsWorkspace({
  activeFilterCount,
  loading,
  onRetry,
  stats,
  summary,
  unavailable,
}: {
  activeFilterCount: number;
  loading: boolean;
  onRetry: () => void;
  stats?: AggregateEventsResponse['stats'];
  summary?: AggregateEventsResponse['summary'];
  unavailable: boolean;
}): ReactElement {
  if (loading) {
    return (
      <EmptyState
        className="border-t border-[var(--border-subtle)] pt-6"
        message="Aggregating buffered events for the current filters."
        title="Loading trends"
        tone="loading"
      />
    );
  }

  if (unavailable) {
    return (
      <EmptyState
        actions={<Button tone="outline" onClick={onRetry}>Retry</Button>}
        className="border-t border-[var(--border-subtle)] pt-6"
        message="Could not load grouped event counts for the current filters."
        title="Trend summary unavailable"
        tone="error"
      />
    );
  }

  if (!summary || summary.totalMatches === 0) {
    return (
      <EmptyState
        className="border-t border-[var(--border-subtle)] pt-6"
        message={activeFilterCount > 0
          ? 'Try relaxing your filters or search to rebuild the grouped summary.'
          : 'Traffic will appear here once requests flow through Aetheros.'}
        title={activeFilterCount > 0 ? 'No matching trends' : 'No trend data yet'}
      />
    );
  }

  const pathColumns: TableColumn<AggregateEventsResponse['summary']['topPaths'][number]>[] = [
    {
      key: 'path',
      header: 'Path',
      render: (row) => (
        <span className="block truncate font-mono text-[0.8rem] text-[var(--text-soft)]" title={row.path}>
          {row.path}
        </span>
      ),
    },
    {
      key: 'count',
      header: 'Events',
      render: (row) => formatNumber(row.count),
    },
    {
      key: 'errors',
      header: 'Failures',
      render: (row) => (
        <span className={cn(row.errorCount > 0 && 'text-[var(--error,hsl(5_63%_46%))]')}>
          {formatNumber(row.errorCount)}
        </span>
      ),
    },
    {
      key: 'latency',
      header: 'Latency',
      render: (row) => (
        <div className="grid gap-0.5 text-[0.76rem]">
          <span className="text-[var(--text-soft)]">
            {formatNullableDuration(row.avgMs)} avg
          </span>
          <span className="text-[var(--text-muted)]">
            {formatNullableDuration(row.p95Ms)} p95 · {formatNullableDuration(row.maxMs)} max
          </span>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[var(--border-subtle)] py-3 text-[0.8rem] text-[var(--text-muted)]">
        <LiveStatChip label="Matched" value={formatNumber(summary.totalMatches)} />
        <LiveStatChip label="Buffered" value={formatNumber(stats?.currentCount ?? 0)} />
        <LiveStatChip label="Avg" value={formatNullableDuration(summary.duration.avgMs)} />
        <LiveStatChip label="P95" value={formatNullableDuration(summary.duration.p95Ms)} />
        <LiveStatChip label="Max" value={formatNullableDuration(summary.duration.maxMs)} />
        {activeFilterCount > 0 && (
          <LiveStatChip
            label="Filters"
            value={String(activeFilterCount)}
            tone="accent"
          />
        )}
      </div>

      <div className="grid items-start gap-0 pt-5 min-[1101px]:grid-cols-[minmax(0,1fr)_280px]">
        <div className="grid min-w-0 gap-4 min-[1101px]:pr-8">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[0.78rem] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
              Top paths
            </span>
            <span className="text-[0.78rem] text-[var(--text-muted)]">
              {formatNumber(summary.topPaths.length)} grouped path{summary.topPaths.length === 1 ? '' : 's'}
            </span>
          </div>

          <DataTable
            columns={pathColumns}
            emptyMessage="No grouped paths match the current filters."
            getRowKey={(row) => row.path}
            rows={summary.topPaths}
          />
        </div>

        <aside className="grid content-start gap-5 border-t border-[var(--border-subtle)] pt-5 min-[1101px]:border-l min-[1101px]:border-t-0 min-[1101px]:pl-6 min-[1101px]:pt-0">
          <RailSection title="Methods">
            <BucketList items={summary.methods.slice(0, 5)} emptyMessage="No matched methods." />
          </RailSection>

          <RailSection title="Status classes">
            <BucketList
              items={summary.statusClasses.filter((entry) => entry.key !== 'n/a').slice(0, 5)}
              emptyMessage="No matched status classes."
            />
          </RailSection>

          <RailSection title="Latency">
            <KeyFacts
              facts={[
                { label: 'Average latency', value: formatNullableDuration(summary.duration.avgMs) },
                { label: 'P95 latency', value: formatNullableDuration(summary.duration.p95Ms) },
                { label: 'Max latency', value: formatNullableDuration(summary.duration.maxMs) },
              ]}
            />
          </RailSection>
        </aside>
      </div>
    </>
  );
}

function RailSection({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <div className="grid gap-2">
      <p className="m-0 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">{title}</p>
      {children}
    </div>
  );
}

function BucketList({ items, emptyMessage }: { items: EventSummaryBucket[]; emptyMessage: string }): ReactElement {
  if (items.length === 0) {
    return <p className="text-[0.8rem] text-[var(--text-muted)]">{emptyMessage}</p>;
  }
  const max = items[0]?.count ?? 1;
  return (
    <div className="grid gap-1.5">
      {items.map((entry) => (
        <div key={entry.key} className="grid gap-1">
          <div className="flex items-center justify-between">
            <span className="truncate text-[0.78rem] font-medium text-[var(--text-soft)]">{entry.key || 'n/a'}</span>
            <span className="shrink-0 tabular-nums text-[0.75rem] text-[var(--text-muted)]">{formatNumber(entry.count)}</span>
          </div>
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
            <div
              aria-hidden="true"
              className="h-full rounded-full bg-[var(--accent,hsl(204_66%_47%))] opacity-40"
              style={{ width: `${Math.round((entry.count / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function getMethodStyle(method: string): string {
  switch (method?.toUpperCase()) {
    case 'GET': return 'bg-[hsl(204_66%_47%_/_0.1)] text-[hsl(204_66%_38%)]';
    case 'POST': return 'bg-[hsl(155_57%_35%_/_0.1)] text-[hsl(155_57%_28%)]';
    case 'PUT':
    case 'PATCH': return 'bg-[hsl(34_82%_38%_/_0.1)] text-[hsl(34_82%_30%)]';
    case 'DELETE': return 'bg-[hsl(5_63%_46%_/_0.1)] text-[hsl(5_63%_38%)]';
    default: return 'bg-[var(--surface-muted)] text-[var(--text-muted)]';
  }
}

function uniqueValues(values: string[]): string[] {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

function matchesFilter(
  entry: CapturedEvent,
  filters: {
    channel: string; eventType: string; level: string; method: string;
    path: string; search: string; statusMin: string; statusMax: string;
  },
): boolean {
  if (filters.channel && entry.channel !== filters.channel) return false;
  if (filters.eventType && entry.eventType !== filters.eventType) return false;
  if (filters.level && entry.level !== filters.level) return false;
  if (filters.method && entry.method.toUpperCase() !== filters.method.toUpperCase()) return false;
  if (filters.path && !entry.path.includes(filters.path)) return false;
  if (filters.search && !matchesSearch(entry, filters.search)) return false;
  const min = Number(filters.statusMin);
  if (filters.statusMin && Number.isFinite(min) && (entry.statusCode == null || entry.statusCode < min)) return false;
  const max = Number(filters.statusMax);
  if (filters.statusMax && Number.isFinite(max) && (entry.statusCode == null || entry.statusCode > max)) return false;
  return true;
}

function matchesSearch(entry: CapturedEvent, search: string): boolean {
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = [
    entry.channel, entry.eventType, entry.level, entry.method, entry.path,
    entry.statusCode == null ? '' : String(entry.statusCode),
    entry.durationMs == null ? '' : String(entry.durationMs),
    safeJsonStringify(entry.event),
  ].join(' ').toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}

function buildSummary(events: CapturedEvent[]): EventSummary {
  const channels = new Map<string, number>();
  const eventTypes = new Map<string, number>();
  const levels = new Map<string, number>();
  const statusClasses = new Map<string, number>();
  const pathStats = new Map<string, { count: number; errorCount: number; maxMs: number | null }>();

  for (const event of events) {
    inc(channels, event.channel ?? '');
    inc(eventTypes, event.eventType ?? '');
    inc(levels, event.level ?? '');
    inc(statusClasses, getStatusClass(event));
    const k = event.path || '(unknown)';
    const cur = pathStats.get(k) ?? { count: 0, errorCount: 0, maxMs: null };
    cur.count += 1;
    if (isFailure(event)) cur.errorCount += 1;
    if (typeof event.durationMs === 'number') {
      cur.maxMs = cur.maxMs === null ? event.durationMs : Math.max(cur.maxMs, event.durationMs);
    }
    pathStats.set(k, cur);
  }

  return {
    totalMatches: events.length,
    channels: sortBuckets(channels),
    eventTypes: sortBuckets(eventTypes),
    levels: sortBuckets(levels),
    statusClasses: sortBuckets(statusClasses),
    topPaths: Array.from(pathStats.entries())
      .map(([path, s]) => ({ path, ...s }))
      .sort((a, b) => b.count - a.count || b.errorCount - a.errorCount || a.path.localeCompare(b.path))
      .slice(0, 6),
  };
}

function inc(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function sortBuckets(map: Map<string, number>): EventSummaryBucket[] {
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

function getStatusClass(event: CapturedEvent): string {
  if (event.statusCode == null) return 'n/a';
  return `${Math.floor(event.statusCode / 100)}xx`;
}

function getEventTone(event: CapturedEvent): 'default' | 'info' | 'warning' | 'error' {
  if (event.eventType === 'http.error' || event.level === 'error') return 'error';
  if (typeof event.statusCode === 'number' && event.statusCode >= 500) return 'error';
  if (typeof event.statusCode === 'number' && event.statusCode >= 400) return 'warning';
  if (event.eventType === 'http.request') return 'info';
  return 'default';
}

function isFailure(event: CapturedEvent): boolean {
  return event.eventType === 'http.error'
    || event.level === 'error'
    || (typeof event.statusCode === 'number' && event.statusCode >= 400);
}

function getSafeResponseError(response: SafeMutationResponse<unknown>, fallback: string): string {
  const body = response.body;
  if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' && body.error.trim()) {
    return body.error;
  }
  return fallback;
}

function formatNullableDuration(value: number | null): string {
  return value == null ? '—' : formatMs(value);
}
