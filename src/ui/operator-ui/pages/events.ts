import type {
  EventInspectorBucket,
  EventInspectorDurationSummary,
  EventInspectorFilterState,
  EventInspectorSummary,
  EventInspectorUiState,
  OperatorUiAppState,
} from '../app-state.js';
import { createInitialEventInspectorFilterState } from '../app-state.js';
import type { ReactivePageDeps } from '../framework/page-deps.js';
import { normalizeOperatorUiScript } from '../script/utils.js';
import type { CapturedEvent } from '../../../plugins/logging/event-inspector.js';
import type { EventsRecentResponse } from '../../../shared/api-types.js';

export interface EventInspectorPageActions {
  setFilter(patch: Partial<EventInspectorFilterState>): void;
  toggleRow(seq: number): void;
  togglePause(): void;
  reset(): void;
  clear(): void;
}

export function eventInspectorQueryString(options?: { limit?: number; since?: number }): string {
  const params: string[] = [];
  if (options?.limit) {
    params.push(`limit=${encodeURIComponent(options.limit)}`);
  }
  if (options?.since !== undefined && options?.since !== null) {
    params.push(`since=${encodeURIComponent(options.since)}`);
  }
  return params.length ? `?${params.join('&')}` : '';
}

function eventInspectorSafeStringify(value: unknown): string {
  try {
    return JSON.stringify(value) || '';
  } catch {
    return String(value ?? '');
  }
}

function eventInspectorMatchesSearch(entry: CapturedEvent, search: string): boolean {
  const tokens = String(search || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) {
    return true;
  }

  const haystack = [
    entry.channel ?? '',
    entry.eventType ?? '',
    entry.level ?? '',
    entry.method ?? '',
    entry.path ?? '',
    entry.statusCode !== null && entry.statusCode !== undefined ? String(entry.statusCode) : '',
    entry.durationMs !== null && entry.durationMs !== undefined ? String(entry.durationMs) : '',
    eventInspectorSafeStringify(entry.event),
  ].join(' ').toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

function eventInspectorMatchesFilter(entry: CapturedEvent, filter: EventInspectorFilterState): boolean {
  if (filter.channel && entry.channel !== filter.channel) {
    return false;
  }
  if (filter.eventType && entry.eventType !== filter.eventType) {
    return false;
  }
  if (filter.level && entry.level !== filter.level) {
    return false;
  }
  if (filter.method && String(entry.method ?? '').toUpperCase() !== filter.method.toUpperCase()) {
    return false;
  }
  if (filter.path && !String(entry.path ?? '').includes(filter.path)) {
    return false;
  }
  if (filter.search && !eventInspectorMatchesSearch(entry, filter.search)) {
    return false;
  }
  if (filter.statusMin) {
    const min = Number(filter.statusMin);
    if (Number.isFinite(min) && (entry.statusCode === null || entry.statusCode === undefined || entry.statusCode < min)) {
      return false;
    }
  }
  if (filter.statusMax) {
    const max = Number(filter.statusMax);
    if (Number.isFinite(max) && (entry.statusCode === null || entry.statusCode === undefined || entry.statusCode > max)) {
      return false;
    }
  }
  return true;
}

function eventInspectorRoundMetric(value: number): number {
  return Math.round(value * 10) / 10;
}

function eventInspectorSummarizeDurations(values: number[]): EventInspectorDurationSummary {
  if (!values.length) {
    return { avgMs: null, p95Ms: null, maxMs: null };
  }

  const sorted = values.slice().sort((left, right) => left - right);
  const avg = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  const p95Index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);

  return {
    avgMs: eventInspectorRoundMetric(avg),
    p95Ms: eventInspectorRoundMetric(sorted[p95Index]),
    maxMs: eventInspectorRoundMetric(sorted[sorted.length - 1]),
  };
}

function eventInspectorIncrementBucket(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function eventInspectorSortBuckets(map: Map<string, number>): EventInspectorBucket[] {
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((left, right) => right.count - left.count || left.key.localeCompare(right.key));
}

function eventInspectorStatusClass(entry: CapturedEvent): string {
  if (entry.statusCode === null || entry.statusCode === undefined) {
    return 'n/a';
  }
  return `${Math.floor(entry.statusCode / 100)}xx`;
}

function eventInspectorIsFailure(entry: CapturedEvent): boolean {
  return entry.eventType === 'http.error' || entry.level === 'error' || (entry.statusCode !== null && entry.statusCode !== undefined && entry.statusCode >= 400);
}

function eventInspectorOutcome(entry: CapturedEvent): string {
  if (entry.eventType === 'http.request') {
    return 'received';
  }
  if (entry.statusCode !== null && entry.statusCode !== undefined) {
    return entry.statusCode >= 400 ? 'failure' : 'success';
  }
  return eventInspectorIsFailure(entry) ? 'failure' : 'other';
}

function eventInspectorSummarizePaths(
  pathStats: Map<string, { count: number; errorCount: number; durations: number[] }>,
  topPathsLimit: number,
) {
  const limit = Math.max(1, Math.min(20, Math.floor(topPathsLimit || 5)));
  return Array.from(pathStats.entries())
    .map(([path, stats]) => {
      const durations = eventInspectorSummarizeDurations(stats.durations);
      return {
        path,
        count: stats.count,
        errorCount: stats.errorCount,
        avgMs: durations.avgMs,
        p95Ms: durations.p95Ms,
        maxMs: durations.maxMs,
      };
    })
    .sort((left, right) => {
      return right.count - left.count
        || right.errorCount - left.errorCount
        || ((right.maxMs ?? 0) - (left.maxMs ?? 0))
        || left.path.localeCompare(right.path);
    })
    .slice(0, limit);
}

export function buildEventInspectorSummary(entries: CapturedEvent[], topPathsLimit = 6): EventInspectorSummary {
  const channels = new Map<string, number>();
  const eventTypes = new Map<string, number>();
  const levels = new Map<string, number>();
  const methods = new Map<string, number>();
  const statusClasses = new Map<string, number>();
  const outcomes = new Map<string, number>();
  const pathStats = new Map<string, { count: number; errorCount: number; durations: number[] }>();
  const durations: number[] = [];

  entries.forEach((entry) => {
    eventInspectorIncrementBucket(channels, entry.channel || '');
    eventInspectorIncrementBucket(eventTypes, entry.eventType || '');
    eventInspectorIncrementBucket(levels, entry.level || '');
    eventInspectorIncrementBucket(methods, String(entry.method || '').toUpperCase());
    eventInspectorIncrementBucket(statusClasses, eventInspectorStatusClass(entry));
    eventInspectorIncrementBucket(outcomes, eventInspectorOutcome(entry));

    if (entry.durationMs !== null && entry.durationMs !== undefined && Number.isFinite(Number(entry.durationMs))) {
      durations.push(Number(entry.durationMs));
    }

    const pathKey = entry.path || '(unknown)';
    const current = pathStats.get(pathKey) ?? { count: 0, errorCount: 0, durations: [] };
    current.count += 1;
    if (eventInspectorIsFailure(entry)) {
      current.errorCount += 1;
    }
    if (entry.durationMs !== null && entry.durationMs !== undefined && Number.isFinite(Number(entry.durationMs))) {
      current.durations.push(Number(entry.durationMs));
    }
    pathStats.set(pathKey, current);
  });

  return {
    totalMatches: entries.length,
    channels: eventInspectorSortBuckets(channels),
    eventTypes: eventInspectorSortBuckets(eventTypes),
    levels: eventInspectorSortBuckets(levels),
    methods: eventInspectorSortBuckets(methods),
    statusClasses: eventInspectorSortBuckets(statusClasses),
    outcomes: eventInspectorSortBuckets(outcomes),
    topPaths: eventInspectorSummarizePaths(pathStats, topPathsLimit),
    duration: eventInspectorSummarizeDurations(durations),
  };
}

export function deriveEventInspectorState(state: EventInspectorUiState): EventInspectorUiState {
  const events = state.baseEvents.filter((entry) => eventInspectorMatchesFilter(entry, state.filter));
  return {
    ...state,
    events,
    summary: buildEventInspectorSummary(events, 6),
  };
}

export function applyEventInspectorSnapshot(
  current: EventInspectorUiState,
  recent: EventsRecentResponse,
): EventInspectorUiState {
  const stats = recent?.stats ?? null;
  const nextBaseEvents = stats && stats.currentCount === 0 ? [] : recent?.events ?? [];
  return deriveEventInspectorState({
    ...current,
    loaded: true,
    stats,
    baseEvents: nextBaseEvents,
  });
}

export function mergeEventInspectorSnapshot(
  current: EventInspectorUiState,
  recent: EventsRecentResponse,
): EventInspectorUiState {
  if (!recent?.stats) {
    return current;
  }

  if (recent.stats.currentCount === 0 && recent.stats.newestSeq === null) {
    return deriveEventInspectorState({
      ...current,
      loaded: true,
      stats: recent.stats,
      baseEvents: [],
    });
  }

  if (!recent.events?.length) {
    return deriveEventInspectorState({
      ...current,
      loaded: true,
      stats: recent.stats,
    });
  }

  const merged = [...recent.events, ...current.baseEvents];
  const seen = new Set<number>();
  const deduped = merged.filter((entry) => {
    if (seen.has(entry.seq)) {
      return false;
    }
    seen.add(entry.seq);
    return true;
  }).sort((left, right) => right.seq - left.seq);

  const limit = recent.stats.currentCount || recent.stats.bufferSize || 100;

  return deriveEventInspectorState({
    ...current,
    loaded: true,
    stats: recent.stats,
    baseEvents: deduped.slice(0, limit),
  });
}

export function renderEventInspectorPage(
  state: OperatorUiAppState,
  deps: ReactivePageDeps,
  actions: EventInspectorPageActions,
) {
  const pageState = state.eventsPage;
  const filter = pageState.filter;
  const summary = pageState.summary;

  function countBucket(buckets: EventInspectorBucket[] | undefined, key: string): number {
    return (buckets ?? []).find((bucket) => bucket.key === key)?.count ?? 0;
  }

  function renderBucketTags(buckets: EventInspectorBucket[] | undefined, tone?: string) {
    if (!buckets?.length) {
      return deps.h('span', { className: 'text-muted' }, 'No matches');
    }
    return deps.h(
      'div',
      { className: 'evt-breakdown-tags' },
      buckets.map((bucket) => deps.badge(`${bucket.key} ${deps.fmtN(bucket.count)}`, tone ?? null)),
    );
  }

  function renderSummaryCards() {
    if (!summary) {
      return null;
    }
    const failures = countBucket(summary.outcomes, 'failure');
    const failurePct = summary.totalMatches ? deps.fmtPct((failures / summary.totalMatches) * 100) : '0.0%';
    const topPath = summary.topPaths?.length ? summary.topPaths[0].path : '-';
    return deps.h(
      'div',
      { className: 'evt-summary-grid' },
      deps.metricCard('Matched Events', deps.fmtN(summary.totalMatches), 'buffered events matching the current filters'),
      deps.metricCard('Failure Signals', deps.fmtN(failures), `${failurePct} of matched events`, failures > 0 ? 'error' : 'success'),
      deps.metricCard('Avg Duration', deps.fmtMs(summary.duration.avgMs), 'events with captured timing'),
      deps.metricCard('P95 Duration', deps.fmtMs(summary.duration.p95Ms), `top matched path: ${topPath}`),
    );
  }

  function renderBreakdowns() {
    if (!summary) {
      return null;
    }
    return deps.card(
      'Matched Pattern Breakdown',
      deps.h(
        'div',
        { className: 'evt-breakdown-grid' },
        deps.h('div', { className: 'evt-breakdown-card' }, deps.h('div', { className: 'metric-label' }, 'Status Classes'), renderBucketTags(summary.statusClasses, 'info')),
        deps.h('div', { className: 'evt-breakdown-card' }, deps.h('div', { className: 'metric-label' }, 'Outcomes'), renderBucketTags(summary.outcomes)),
        deps.h('div', { className: 'evt-breakdown-card' }, deps.h('div', { className: 'metric-label' }, 'Methods'), renderBucketTags(summary.methods, 'info')),
        deps.h('div', { className: 'evt-breakdown-card' }, deps.h('div', { className: 'metric-label' }, 'Levels'), renderBucketTags(summary.levels)),
        deps.h('div', { className: 'evt-breakdown-card' }, deps.h('div', { className: 'metric-label' }, 'Channels'), renderBucketTags(summary.channels, 'info')),
        deps.h('div', { className: 'evt-breakdown-card' }, deps.h('div', { className: 'metric-label' }, 'Event Types'), renderBucketTags(summary.eventTypes)),
      ),
    );
  }

  function renderTopPaths() {
    if (!summary?.topPaths?.length) {
      return deps.card('Top Paths', deps.h('div', { className: 'evt-table-note' }, 'No matched paths yet for the current search and filters.'));
    }

    return deps.card(
      'Top Paths',
      deps.h(
        'div',
        null,
        deps.h('div', { className: 'evt-table-note' }, 'Top matched paths ranked by volume, then failure pressure and latency.'),
        deps.h(
          'div',
          { className: 'table-wrap' },
          deps.h(
            'table',
            { className: 'tbl' },
            deps.h(
              'thead',
              null,
              deps.h(
                'tr',
                null,
                deps.h('th', null, 'Path'),
                deps.h('th', null, 'Matches'),
                deps.h('th', null, 'Failures'),
                deps.h('th', null, 'Avg'),
                deps.h('th', null, 'P95'),
                deps.h('th', null, 'Max'),
              ),
            ),
            deps.h(
              'tbody',
              null,
              summary.topPaths.map((pathInfo) => deps.h(
                'tr',
                { key: pathInfo.path },
                deps.h('td', { className: 'mono', style: { fontSize: '11px' } }, pathInfo.path),
                deps.h('td', null, deps.fmtN(pathInfo.count)),
                deps.h('td', { style: { color: pathInfo.errorCount > 0 ? 'var(--error)' : 'inherit' } }, deps.fmtN(pathInfo.errorCount)),
                deps.h('td', null, deps.fmtMs(pathInfo.avgMs)),
                deps.h('td', null, deps.fmtMs(pathInfo.p95Ms)),
                deps.h('td', null, deps.fmtMs(pathInfo.maxMs)),
              )),
            ),
          ),
        ),
      ),
    );
  }

  return deps.h(
    'div',
    { className: 'events-page' },
    deps.pageHeader(
      'Event Inspector',
      'Search recent canonical events, spot patterns, and inspect the shaped payload PlugCore is producing.',
    ),
    deps.h(
      'div',
      { className: 'evt-stats' },
      pageState.stats
        ? [
          deps.h('span', null, 'Buffer: ', deps.h('strong', null, `${deps.fmtN(pageState.stats.currentCount)} / ${deps.fmtN(pageState.stats.bufferSize)}`)),
          deps.h('span', null, 'Total captured: ', deps.h('strong', null, deps.fmtN(pageState.stats.totalCaptured))),
          summary ? deps.h('span', null, 'Matched: ', deps.h('strong', null, deps.fmtN(summary.totalMatches))) : null,
          pageState.stats.enabled ? null : deps.badge('Inspector disabled in config', 'warning'),
        ]
        : null,
    ),
    deps.h(
      'div',
      { className: 'evt-toolbar' },
      deps.h(
        'select',
        {
          id: 'ef-channel',
          value: filter.channel,
          onChange: (event: Event | undefined) => actions.setFilter({ channel: (event?.currentTarget as HTMLSelectElement)?.value ?? '' }),
        },
        deps.h('option', { value: '' }, 'All channels'),
        deps.h('option', { value: 'http' }, 'http (default)'),
        deps.h('option', { value: 'audit' }, 'audit'),
      ),
      deps.h(
        'select',
        {
          id: 'ef-type',
          value: filter.eventType,
          onChange: (event: Event | undefined) => actions.setFilter({ eventType: (event?.currentTarget as HTMLSelectElement)?.value ?? '' }),
        },
        deps.h('option', { value: '' }, 'All types'),
        deps.h('option', { value: 'http.request' }, 'request'),
        deps.h('option', { value: 'http.response' }, 'response'),
        deps.h('option', { value: 'http.error' }, 'error'),
      ),
      deps.h(
        'select',
        {
          id: 'ef-level',
          value: filter.level,
          onChange: (event: Event | undefined) => actions.setFilter({ level: (event?.currentTarget as HTMLSelectElement)?.value ?? '' }),
        },
        deps.h('option', { value: '' }, 'All levels'),
        deps.h('option', { value: 'debug' }, 'debug'),
        deps.h('option', { value: 'info' }, 'info'),
        deps.h('option', { value: 'warn' }, 'warn'),
        deps.h('option', { value: 'error' }, 'error'),
      ),
      deps.h(
        'select',
        {
          id: 'ef-method',
          value: filter.method,
          onChange: (event: Event | undefined) => actions.setFilter({ method: (event?.currentTarget as HTMLSelectElement)?.value ?? '' }),
        },
        deps.h('option', { value: '' }, 'All methods'),
        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((method) => deps.h('option', { key: method, value: method }, method)),
      ),
      deps.h('input', {
        id: 'ef-path',
        type: 'text',
        placeholder: 'Path contains...',
        value: filter.path,
        onInput: (event: Event | undefined) => actions.setFilter({ path: (event?.currentTarget as HTMLInputElement)?.value ?? '' }),
      }),
      deps.h('input', {
        id: 'ef-search',
        type: 'text',
        placeholder: 'Search IDs, messages, fields...',
        value: filter.search,
        onInput: (event: Event | undefined) => actions.setFilter({ search: (event?.currentTarget as HTMLInputElement)?.value ?? '' }),
      }),
      deps.h('input', {
        id: 'ef-status-min',
        type: 'number',
        placeholder: 'Min status',
        value: filter.statusMin,
        onInput: (event: Event | undefined) => actions.setFilter({ statusMin: (event?.currentTarget as HTMLInputElement)?.value ?? '' }),
      }),
      deps.h('input', {
        id: 'ef-status-max',
        type: 'number',
        placeholder: 'Max status',
        value: filter.statusMax,
        onInput: (event: Event | undefined) => actions.setFilter({ statusMax: (event?.currentTarget as HTMLInputElement)?.value ?? '' }),
      }),
      deps.h('div', { className: 'evt-spacer' }),
      deps.actionButton('Reset', { onClick: () => actions.reset() }),
      deps.actionButton(pageState.paused ? 'Resume' : 'Pause', {
        tone: pageState.paused ? 'warning' : null,
        onClick: () => actions.togglePause(),
      }),
      deps.actionButton('Clear', { tone: 'danger', onClick: () => actions.clear() }),
    ),
    summary && summary.totalMatches > 0
      ? [
        renderSummaryCards(),
        deps.h('div', { className: 'grid-2' }, renderBreakdowns(), renderTopPaths()),
      ]
      : null,
    !pageState.events.length
      ? (
        summary && summary.totalMatches === 0 && pageState.stats && pageState.stats.currentCount > 0
          ? deps.emptyState('No recent events match the current search and filters. Reset the toolbar or broaden the query.')
          : deps.emptyState('No events captured yet. Send some requests through PlugCore to see them here.')
      )
      : deps.h(
        'div',
        null,
        deps.h('div', { className: 'evt-table-note' }, 'Recent matched events are shown newest first. Expand a row to inspect the full shaped payload.'),
        deps.h(
          'div',
          { className: 'evt-list' },
          pageState.events.map((event) => {
            const isOpen = !!pageState.openRows[String(event.seq)];
            const typeShort = (event.eventType || '').replace('http.', '');
            const typeClass = typeShort === 'request'
              ? 'request'
              : typeShort === 'response'
                ? 'response'
                : 'error';
            const statusClass = event.statusCode !== null && event.statusCode !== undefined
              ? event.statusCode < 300
                ? 's2xx'
                : event.statusCode < 400
                  ? 's3xx'
                  : event.statusCode < 500
                    ? 's4xx'
                    : 's5xx'
              : '';

            return deps.h(
              'div',
              { key: event.seq, className: `evt-row${isOpen ? ' open' : ''}`, 'data-evt-seq': event.seq },
              deps.h(
                'div',
                { className: 'evt-row-header', onClick: () => actions.toggleRow(event.seq) },
                deps.h('span', { className: `evt-type-badge ${typeClass}` }, typeShort),
                event.channel === 'audit' ? deps.h('span', { className: 'evt-channel-badge' }, 'audit') : null,
                deps.h('span', { className: 'evt-method' }, event.method || ''),
                deps.h('span', { className: 'evt-path', title: event.path || '' }, event.path || ''),
                event.statusCode !== null && event.statusCode !== undefined
                  ? deps.h('span', { className: `evt-status ${statusClass}` }, String(event.statusCode))
                  : null,
                event.durationMs !== null && event.durationMs !== undefined
                  ? deps.h('span', { className: 'evt-dur' }, `${Number(event.durationMs).toFixed(1)}ms`)
                  : null,
                deps.badge(event.level || '', event.level === 'error' ? 'error' : event.level === 'warn' ? 'warning' : 'muted'),
                deps.h('span', { className: 'evt-ts' }, deps.fmtTime(event.capturedAt)),
              ),
              isOpen
                ? deps.h('div', { className: 'evt-detail' }, deps.h('pre', null, JSON.stringify(event.event, null, 2)))
                : null,
            );
          }),
        ),
      ),
  );
}

export function getEventsPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Event Inspector ── */
const EVENT_INSPECTOR_INITIAL_FILTER=${JSON.stringify(createInitialEventInspectorFilterState())};
const eventInspectorQueryString=${eventInspectorQueryString.toString()};
const eventInspectorSafeStringify=${eventInspectorSafeStringify.toString()};
const eventInspectorMatchesSearch=${eventInspectorMatchesSearch.toString()};
const eventInspectorMatchesFilter=${eventInspectorMatchesFilter.toString()};
const eventInspectorRoundMetric=${eventInspectorRoundMetric.toString()};
const eventInspectorSummarizeDurations=${eventInspectorSummarizeDurations.toString()};
const eventInspectorIncrementBucket=${eventInspectorIncrementBucket.toString()};
const eventInspectorSortBuckets=${eventInspectorSortBuckets.toString()};
const eventInspectorStatusClass=${eventInspectorStatusClass.toString()};
const eventInspectorIsFailure=${eventInspectorIsFailure.toString()};
const eventInspectorOutcome=${eventInspectorOutcome.toString()};
const eventInspectorSummarizePaths=${eventInspectorSummarizePaths.toString()};
const buildEventInspectorSummary=${buildEventInspectorSummary.toString()};
const deriveEventInspectorState=${deriveEventInspectorState.toString()};
const applyEventInspectorSnapshot=${applyEventInspectorSnapshot.toString()};
const mergeEventInspectorSnapshot=${mergeEventInspectorSnapshot.toString()};
const renderEventInspectorPage=${renderEventInspectorPage.toString()};
let evtRefreshId=null;
function updateEventsPage(update){
  return setEventsPage(function(current){
    let patch=typeof update==='function'?update(current):update;
    if(!patch||typeof patch!=='object')return current;
    return deriveEventInspectorState(Object.assign({},current,patch));
  });
}
function evtLoad(){
  return api('/events/recent'+eventInspectorQueryString({limit:100})).then(function(recent){
    if(recent&&recent.stats)updateEventsPage(function(current){return applyEventInspectorSnapshot(current,recent);});
    return recent;
  });
}
function evtEnsureLoaded(){
  let current=getUiState().eventsPage;
  if(current.loaded)return Promise.resolve(current);
  return evtLoad();
}
function evtApplyRealtimeEvents(payload){
  let current=getUiState().eventsPage;
  if(current.paused||!payload||!payload.recent)return;
  updateEventsPage(function(state){
    return payload.snapshot?applyEventInspectorSnapshot(state,payload.recent):mergeEventInspectorSnapshot(state,payload.recent);
  });
  if((location.hash.slice(1)||'dashboard')==='events'&&!formActive)evtRefreshView();
}
function evtRefreshView(){
  rerenderReactivePage('events');
}
function evtStopAutoRefresh(){
  if(evtRefreshId){clearInterval(evtRefreshId);evtRefreshId=null;}
}
function evtAutoRefresh(){
  if(isRealtimeConnected()){evtStopAutoRefresh();return;}
  evtStopAutoRefresh();
  evtRefreshId=setInterval(function(){
    let page=location.hash.slice(1)||'dashboard';
    let current=getUiState().eventsPage;
    if(page!=='events'||current.paused||isRealtimeConnected()){evtStopAutoRefresh();return;}
    evtLoad();
  },2000);
}
const eventInspectorActions={
  setFilter:function(patch){
    updateEventsPage(function(current){
      return{filter:Object.assign({},current.filter,patch)};
    });
  },
  toggleRow:function(seq){
    updateEventsPage(function(current){
      let key=String(seq);
      let openRows=Object.assign({},current.openRows);
      openRows[key]=!openRows[key];
      return{openRows:openRows};
    });
  },
  togglePause:function(){
    let paused=!getUiState().eventsPage.paused;
    updateEventsPage({paused:paused});
    if(!paused){
      evtLoad().then(function(){
        if(!isRealtimeConnected())evtAutoRefresh();
        evtRefreshView();
      });
    }else{
      evtStopAutoRefresh();
      evtRefreshView();
    }
  },
  reset:function(){
    updateEventsPage(function(current){
      return{filter:Object.assign({},EVENT_INSPECTOR_INITIAL_FILTER),openRows:{}};
    });
  },
  clear:function(){
    fetch('/events',{method:'DELETE'}).then(function(){
      return evtLoad();
    }).then(function(){
      showToast('Event buffer cleared');
    });
  },
};
registerReactivePage('events',function(){
  let deps=createReactivePageDeps({h:h,html:html});
  let createEventsComponent=component(function(){
    return renderEventInspectorPage(getUiState(),deps,eventInspectorActions);
  },{});
  let eventsComponent=createEventsComponent({});
  eventsComponent.onCleanup(operatorUiStore.subscribe(function(state){
    return state.eventsPage;
  },function(){
    eventsComponent.update();
  }));
  eventsComponent.onCleanup(function(){evtStopAutoRefresh();});
  evtEnsureLoaded().then(function(){
    if((location.hash.slice(1)||'dashboard')==='events'&&!formActive)evtRefreshView();
  });
  if(!getUiState().eventsPage.paused&&!isRealtimeConnected())evtAutoRefresh();
  return eventsComponent;
});`);
}
