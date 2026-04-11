/**
 * Event ring buffer for the live event inspector.
 *
 * Captures recent canonical events (post-redaction, post-shaping) in a bounded
 * in-memory ring buffer so operators can inspect what Aetheros is producing
 * without reading raw log files.
 */

export interface InspectorConfig {
  enabled?: boolean;
  bufferSize?: number;
}

export interface CapturedEvent {
  /** Monotonically increasing sequence number for ordering and cursor-based retrieval. */
  seq: number;
  /** ISO-8601 capture timestamp. */
  capturedAt: string;
  /** Channel that emitted the event (default or audit). */
  channel: string;
  /** Canonical event type (http.request, http.response, http.error). */
  eventType: string;
  /** Log level at which the event was emitted. */
  level: string;
  /** HTTP method of the originating request. */
  method: string;
  /** Request path. */
  path: string;
  /** HTTP status code, if available (response/error events). */
  statusCode?: number;
  /** Duration in ms, if available (response/error events). */
  durationMs?: number;
  /** The full shaped canonical event (already redacted). */
  event: Record<string, unknown>;
}

export interface InspectorSimulationRequestSnapshot {
  baseEvent: Record<string, unknown>;
  request: {
    id: string;
    correlationId: string;
    traceId?: string;
    spanId?: string;
    method: string;
    url: string;
    path: string;
    query: Record<string, string | string[]>;
    headers: Record<string, string | string[]>;
    clientIp: string;
    body?: string;
  };
  response: {
    statusCode: number;
    headers: Record<string, string | string[]>;
    body?: string;
  };
  state: Record<string, unknown>;
  timing: {
    proxyDurationMs: number;
    totalDurationMs: number;
    pluginDurations: Record<string, number>;
  };
}

export interface EventFilterOptions {
  channel?: string;
  eventType?: string;
  level?: string;
  method?: string;
  path?: string;
  search?: string;
  statusMin?: number;
  statusMax?: number;
  since?: number;
  limit?: number;
}

export interface EventAggregateOptions extends Omit<EventFilterOptions, 'limit'> {
  topPaths?: number;
}

export interface EventAggregationBucket {
  key: string;
  count: number;
}

export interface EventDurationSummary {
  avgMs: number | null;
  p95Ms: number | null;
  maxMs: number | null;
}

export interface EventPathAggregation extends EventDurationSummary {
  path: string;
  count: number;
  errorCount: number;
}

export interface EventAggregationSummary {
  totalMatches: number;
  channels: EventAggregationBucket[];
  eventTypes: EventAggregationBucket[];
  levels: EventAggregationBucket[];
  methods: EventAggregationBucket[];
  statusClasses: EventAggregationBucket[];
  outcomes: EventAggregationBucket[];
  topPaths: EventPathAggregation[];
  duration: EventDurationSummary;
}

export interface EventBufferStats {
  enabled: boolean;
  bufferSize: number;
  currentCount: number;
  totalCaptured: number;
  oldestSeq: number | null;
  newestSeq: number | null;
}

const DEFAULT_BUFFER_SIZE = 200;
const MAX_BUFFER_SIZE = 2000;
const MIN_BUFFER_SIZE = 10;
const MAX_RECENT_EVENT_RESULTS = 1000;
const DEFAULT_TOP_PATHS = 5;
const MAX_TOP_PATHS = 20;
const SEQ_REBASE_THRESHOLD = Number.MAX_SAFE_INTEGER - MAX_BUFFER_SIZE;

interface BufferedCapturedEvent extends CapturedEvent {
  simulation?: InspectorSimulationRequestSnapshot;
}

function normalizeBufferSize(bufferSize: number | undefined): number {
  const resolvedBufferSize = typeof bufferSize === 'number' && Number.isFinite(bufferSize)
    ? bufferSize
    : DEFAULT_BUFFER_SIZE;

  return Math.max(
    MIN_BUFFER_SIZE,
    Math.min(MAX_BUFFER_SIZE, Math.floor(resolvedBufferSize)),
  );
}

export class EventRingBuffer {
  private buffer: (BufferedCapturedEvent | null)[];
  private writeIndex = 0;
  private count = 0;
  private totalCaptured = 0;
  private seq = 0;
  private readonly size: number;

  constructor(bufferSize?: number) {
    this.size = normalizeBufferSize(bufferSize);
    this.buffer = new Array(this.size).fill(null);
  }

  push(entry: Omit<BufferedCapturedEvent, 'seq' | 'capturedAt'>): void {
    if (this.seq >= SEQ_REBASE_THRESHOLD) {
      this.rebaseSequenceNumbers();
    }

    this.seq += 1;
    this.totalCaptured = Math.min(Number.MAX_SAFE_INTEGER, this.totalCaptured + 1);
    const captured: BufferedCapturedEvent = {
      ...entry,
      seq: this.seq,
      capturedAt: new Date().toISOString(),
    };
    this.buffer[this.writeIndex] = captured;
    this.writeIndex = (this.writeIndex + 1) % this.size;
    if (this.count < this.size) {
      this.count += 1;
    }
  }

  getRecent(options?: EventFilterOptions): CapturedEvent[] {
    return this.collectMatches(options, resolveRecentEventLimit(options?.limit, this.size)).map(toCapturedEvent);
  }

  getAggregation(options?: EventAggregateOptions): EventAggregationSummary {
    return buildAggregationSummary(
      this.collectMatches(options).map(toCapturedEvent),
      options?.topPaths,
    );
  }

  getSimulationSnapshot(seq: number): InspectorSimulationRequestSnapshot | null {
    if (!Number.isSafeInteger(seq) || seq < 1) {
      return null;
    }

    for (let i = 0; i < this.count; i += 1) {
      const index = (this.writeIndex - 1 - i + this.size) % this.size;
      const entry = this.buffer[index];
      if (!entry || entry.seq !== seq) {
        continue;
      }

      return entry.simulation ? cloneValue(entry.simulation) : null;
    }

    return null;
  }

  clear(): void {
    this.buffer = new Array(this.size).fill(null);
    this.writeIndex = 0;
    this.count = 0;
  }

  getStats(): EventBufferStats {
    let oldestSeq: number | null = null;
    let newestSeq: number | null = null;

    if (this.count > 0) {
      const oldestIndex = (this.writeIndex - this.count + this.size) % this.size;
      oldestSeq = this.buffer[oldestIndex]?.seq ?? null;
      const newestIndex = (this.writeIndex - 1 + this.size) % this.size;
      newestSeq = this.buffer[newestIndex]?.seq ?? null;
    }

    return {
      enabled: true,
      bufferSize: this.size,
      currentCount: this.count,
      totalCaptured: this.totalCaptured,
      oldestSeq,
      newestSeq,
    };
  }

  private collectMatches(
    options?: EventFilterOptions | EventAggregateOptions,
    limit?: number,
  ): BufferedCapturedEvent[] {
    const result: BufferedCapturedEvent[] = [];

    // Read from newest to oldest.
    for (let i = 0; i < this.count; i++) {
      const index = (this.writeIndex - 1 - i + this.size) % this.size;
      const entry = this.buffer[index];
      if (!entry) continue;

      if (!matchesFilter(entry, options)) continue;

      result.push(entry);
      if (limit != null && result.length >= limit) break;
    }

    return result;
  }

  private rebaseSequenceNumbers(): void {
    if (this.count === 0) {
      this.seq = 0;
      return;
    }

    const oldestIndex = (this.writeIndex - this.count + this.size) % this.size;
    let nextSeq = 1;

    for (let i = 0; i < this.count; i += 1) {
      const index = (oldestIndex + i) % this.size;
      const entry = this.buffer[index];
      if (!entry) {
        continue;
      }

      entry.seq = nextSeq;
      nextSeq += 1;
    }

    this.seq = this.count;
  }
}

function matchesFilter(
  entry: BufferedCapturedEvent,
  options?: EventFilterOptions | EventAggregateOptions,
): boolean {
  if (!options) return true;

  if (options.channel && entry.channel !== options.channel) return false;
  if (options.eventType && entry.eventType !== options.eventType) return false;
  if (options.level && entry.level !== options.level) return false;
  if (options.method && entry.method.toUpperCase() !== options.method.toUpperCase()) return false;
  if (options.path && !entry.path.includes(options.path)) return false;
  if (options.search && !matchesSearch(entry, options.search)) return false;
  if (options.statusMin != null && (entry.statusCode == null || entry.statusCode < options.statusMin)) return false;
  if (options.statusMax != null && (entry.statusCode == null || entry.statusCode > options.statusMax)) return false;
  if (options.since != null && entry.seq <= options.since) return false;

  return true;
}

function toCapturedEvent(entry: BufferedCapturedEvent): CapturedEvent {
  return {
    seq: entry.seq,
    capturedAt: entry.capturedAt,
    channel: entry.channel,
    eventType: entry.eventType,
    level: entry.level,
    method: entry.method,
    path: entry.path,
    statusCode: entry.statusCode,
    durationMs: entry.durationMs,
    event: cloneValue(entry.event),
  };
}

function resolveRecentEventLimit(limit: number | undefined, fallback: number): number {
  const normalizedFallback = Math.max(1, Math.min(MAX_RECENT_EVENT_RESULTS, Math.floor(fallback)));
  if (limit === undefined || !Number.isFinite(limit)) {
    return normalizedFallback;
  }

  return Math.max(1, Math.min(MAX_RECENT_EVENT_RESULTS, Math.floor(limit)));
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneValue(entry)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = cloneValue(entry);
    }
    return result as T;
  }

  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function resolveInspectorConfig(config?: InspectorConfig): { enabled: boolean; bufferSize: number } {
  return {
    enabled: config?.enabled !== false,
    bufferSize: normalizeBufferSize(config?.bufferSize),
  };
}

function matchesSearch(entry: CapturedEvent, search: string): boolean {
  const tokens = search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return true;
  }

  const haystack = [
    entry.channel,
    entry.eventType,
    entry.level,
    entry.method,
    entry.path,
    entry.statusCode != null ? String(entry.statusCode) : '',
    entry.durationMs != null ? String(entry.durationMs) : '',
    safeStringify(entry.event),
  ].join(' ').toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value ?? '');
  }
}

function buildAggregationSummary(
  entries: CapturedEvent[],
  topPathsLimit?: number,
): EventAggregationSummary {
  const channels = new Map<string, number>();
  const eventTypes = new Map<string, number>();
  const levels = new Map<string, number>();
  const methods = new Map<string, number>();
  const statusClasses = new Map<string, number>();
  const outcomes = new Map<string, number>();
  const pathStats = new Map<string, { count: number; errorCount: number; durations: number[] }>();
  const durations: number[] = [];

  for (const entry of entries) {
    incrementBucket(channels, entry.channel);
    incrementBucket(eventTypes, entry.eventType);
    incrementBucket(levels, entry.level);
    incrementBucket(methods, entry.method.toUpperCase());
    incrementBucket(statusClasses, getStatusClass(entry));
    incrementBucket(outcomes, getOutcome(entry));

    if (entry.durationMs != null) {
      durations.push(entry.durationMs);
    }

    const pathKey = entry.path || '(unknown)';
    const currentPath = pathStats.get(pathKey) ?? {
      count: 0,
      errorCount: 0,
      durations: [],
    };
    currentPath.count += 1;
    if (isFailureEvent(entry)) {
      currentPath.errorCount += 1;
    }
    if (entry.durationMs != null) {
      currentPath.durations.push(entry.durationMs);
    }
    pathStats.set(pathKey, currentPath);
  }

  return {
    totalMatches: entries.length,
    channels: sortBuckets(channels),
    eventTypes: sortBuckets(eventTypes),
    levels: sortBuckets(levels),
    methods: sortBuckets(methods),
    statusClasses: sortBuckets(statusClasses),
    outcomes: sortBuckets(outcomes),
    topPaths: summarizePaths(pathStats, topPathsLimit),
    duration: summarizeDurations(durations),
  };
}

function incrementBucket(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function sortBuckets(map: Map<string, number>): EventAggregationBucket[] {
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

function summarizePaths(
  pathStats: Map<string, { count: number; errorCount: number; durations: number[] }>,
  topPathsLimit?: number,
): EventPathAggregation[] {
  const limit = Math.max(
    1,
    Math.min(MAX_TOP_PATHS, Math.floor(topPathsLimit ?? DEFAULT_TOP_PATHS)),
  );

  return Array.from(pathStats.entries())
    .map(([path, stats]) => ({
      path,
      count: stats.count,
      errorCount: stats.errorCount,
      ...summarizeDurations(stats.durations),
    }))
    .sort((a, b) => (
      b.count - a.count
      || b.errorCount - a.errorCount
      || (b.maxMs ?? 0) - (a.maxMs ?? 0)
      || a.path.localeCompare(b.path)
    ))
    .slice(0, limit);
}

function summarizeDurations(values: number[]): EventDurationSummary {
  if (values.length === 0) {
    return { avgMs: null, p95Ms: null, maxMs: null };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const avg = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  const p95Index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);

  return {
    avgMs: roundMetric(avg),
    p95Ms: roundMetric(sorted[p95Index]),
    maxMs: roundMetric(sorted[sorted.length - 1]),
  };
}

function roundMetric(value: number): number {
  return Math.round(value * 10) / 10;
}

function getStatusClass(entry: CapturedEvent): string {
  if (entry.statusCode == null) {
    return 'n/a';
  }

  return `${Math.floor(entry.statusCode / 100)}xx`;
}

function getOutcome(entry: CapturedEvent): string {
  if (entry.eventType === 'http.request') {
    return 'received';
  }

  if (entry.statusCode != null) {
    return entry.statusCode >= 400 ? 'failure' : 'success';
  }

  return isFailureEvent(entry) ? 'failure' : 'other';
}

function isFailureEvent(entry: CapturedEvent): boolean {
  return entry.eventType === 'http.error'
    || entry.level === 'error'
    || (entry.statusCode != null && entry.statusCode >= 400);
}
