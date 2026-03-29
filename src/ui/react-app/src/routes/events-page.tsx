import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useMemo, useState, useTransition } from 'react';
import type { CapturedEvent } from '../../../../shared/api-types.js';
import {
  Button,
  Card,
  CodeBlock,
  EmptyState,
  Field,
  PageHeader,
  SelectInput,
  TextInput,
} from '../components/ui.js';
import { clearRecentEvents, OPERATOR_QUERY_KEYS, recentEventsQueryOptions } from '../lib/api.js';
import { formatMs, formatNumber, formatTime, safeJsonStringify } from '../lib/format.js';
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
  outcomes: EventSummaryBucket[];
  statusClasses: EventSummaryBucket[];
  topPaths: EventSummaryPath[];
}

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

export function EventsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { eventFilters, setEventFilters, resetEventFilters, pushToast } = useOperatorUiState();
  const [openRows, setOpenRows] = useState<Record<number, boolean>>({});
  const [paused, setPaused] = useState(false);
  const [pausedSnapshot, setPausedSnapshot] = useState<CapturedEvent[]>([]);
  const [isPending, startTransition] = useTransition();
  const search = useDeferredValue(eventFilters.search);
  const recentEventsQuery = useQuery(recentEventsQueryOptions());

  const clearMutation = useMutation({
    mutationFn: clearRecentEvents,
    onSuccess: async () => {
      pushToast('Recent events cleared', 'success');
      setOpenRows({});
      await queryClient.invalidateQueries({ queryKey: [...OPERATOR_QUERY_KEYS.recentEvents, 120] });
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Failed to clear recent events', 'error');
    },
  });

  const sourceEvents = paused ? pausedSnapshot : (recentEventsQuery.data?.events ?? []);
  const filteredEvents = useMemo(() => {
    return sourceEvents.filter((entry) => matchesFilter(entry, { ...eventFilters, search }));
  }, [eventFilters, search, sourceEvents]);
  const summary = useMemo(() => buildSummary(filteredEvents), [filteredEvents]);

  const methods = uniqueValues(sourceEvents.map((entry) => entry.method).filter(Boolean));
  const eventTypes = uniqueValues(sourceEvents.map((entry) => entry.eventType).filter(Boolean));
  const levels = uniqueValues(sourceEvents.map((entry) => entry.level).filter(Boolean));
  const channels = uniqueValues(sourceEvents.map((entry) => entry.channel).filter(Boolean));

  return (
    <div className="page-stack">
      <PageHeader
        {...withHelpId({
          title: 'Event Inspector',
          subtitle: 'Inspect the recent canonical event buffer, search across shaped payloads, and verify redaction, enrichment, and routing behavior without leaving PlugCore.',
          actions: (
            <div className="button-row">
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
              <Button disabled={clearMutation.isPending} onClick={() => clearMutation.mutate()}>
                Clear Buffer
              </Button>
            </div>
          ),
        }, 'event-inspector')}
      />

      <Card {...withHelpId({ title: 'Filters' }, 'event-inspector')}>
        <div className="filter-grid">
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
            <TextInput value={eventFilters.statusMin} onChange={(event) => setEventFilters({ statusMin: event.currentTarget.value })} />
          </Field>
          <Field {...withHelpId({ label: 'Max status' }, 'event-inspector')}>
            <TextInput value={eventFilters.statusMax} onChange={(event) => setEventFilters({ statusMax: event.currentTarget.value })} />
          </Field>
        </div>
        <div className="button-row">
          <Button onClick={resetEventFilters}>Reset Filters</Button>
        </div>
      </Card>

      <div className="section-grid">
        <Card {...withHelpId({ title: 'Matches' }, 'event-inspector')}>
          <div className="metric-inline">
            <strong>{formatNumber(summary.totalMatches)}</strong>
            <span>{recentEventsQuery.data?.stats ? `${formatNumber(recentEventsQuery.data.stats.currentCount)} buffered` : 'waiting on buffer stats'}</span>
          </div>
        </Card>
        <Card {...withHelpId({ title: 'Failure Signals' }, 'event-inspector')}>
          <div className="inline-badges">
            {summary.statusClasses.slice(0, 4).map((entry) => (
              <span key={entry.key} className="inline-pair">
                <strong>{entry.key}</strong>
                <span>{formatNumber(entry.count)}</span>
              </span>
            ))}
          </div>
        </Card>
        <Card {...withHelpId({ title: 'Channels' }, 'event-inspector')}>
          <div className="inline-badges">
            {summary.channels.map((entry) => (
              <span key={entry.key} className="inline-pair">
                <strong>{entry.key || 'n/a'}</strong>
                <span>{formatNumber(entry.count)}</span>
              </span>
            ))}
          </div>
        </Card>
      </div>

      <Card {...withHelpId({ title: 'Top Paths' }, 'event-inspector')}>
        {summary.topPaths.length ? (
          <div className="stack-list">
            {summary.topPaths.map((entry) => (
              <article key={entry.path} className="nested-card">
                <div className="nested-card-header">
                  <h3 className="mono-text">{entry.path}</h3>
                  <span>{formatNumber(entry.count)} match(es)</span>
                </div>
                <p className="table-subtle">
                  {formatNumber(entry.errorCount)} failure event(s), max latency {entry.maxMs === null ? '-' : formatMs(entry.maxMs)}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title="No matching paths" message="Relax the filters or let more traffic pass through PlugCore." />
        )}
      </Card>

      <Card {...withHelpId({ title: 'Matched Events' }, 'event-inspector')}>
        {filteredEvents.length === 0 ? (
          <EmptyState title="No matching events" message="The current filters do not match anything in the recent-event buffer." />
        ) : (
          <div className="stack-list">
            {filteredEvents.map((entry) => (
              <article key={entry.seq} className="nested-card">
                <button
                  className="event-row"
                  type="button"
                  onClick={() => setOpenRows((current) => ({ ...current, [entry.seq]: !current[entry.seq] }))}
                >
                  <div>
                    <div className="inline-badges">
                      <span className="mono-text">#{entry.seq}</span>
                      <span>{entry.eventType}</span>
                      <span>{entry.method}</span>
                      <span className="mono-text">{entry.path}</span>
                    </div>
                    <p className="table-subtle">{formatTime(entry.capturedAt)} • {entry.level} • status {entry.statusCode ?? '-'}</p>
                  </div>
                  <strong>{entry.durationMs === null || entry.durationMs === undefined ? '-' : formatMs(entry.durationMs)}</strong>
                </button>
                {openRows[entry.seq] ? <CodeBlock language="json" value={safeJsonStringify(entry.event)} /> : null}
              </article>
            ))}
          </div>
        )}
      </Card>
    </div>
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
  const outcomes = new Map<string, number>();
  const statusClasses = new Map<string, number>();
  const pathStats = new Map<string, { count: number; errorCount: number; maxMs: number | null }>();

  events.forEach((event) => {
    incrementBucket(channels, event.channel ?? '');
    incrementBucket(eventTypes, event.eventType ?? '');
    incrementBucket(levels, event.level ?? '');
    incrementBucket(outcomes, getOutcome(event));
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
    outcomes: sortBuckets(outcomes),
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

function isFailure(event: CapturedEvent): boolean {
  return event.eventType === 'http.error'
    || event.level === 'error'
    || (typeof event.statusCode === 'number' && event.statusCode >= 400);
}

function getOutcome(event: CapturedEvent): string {
  if (event.eventType === 'http.request') {
    return 'received';
  }
  if (typeof event.statusCode === 'number') {
    return event.statusCode >= 400 ? 'failure' : 'success';
  }
  return isFailure(event) ? 'failure' : 'other';
}
