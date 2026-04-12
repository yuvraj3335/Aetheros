const DEFAULT_WINDOW_MS = 60_000;
const MAX_RECENT_REQUEST_SAMPLES = 5_000;
const MAX_RECENT_HOOK_SAMPLES = 2_000;

const DURATION_BUCKETS_MS = [5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000] as const;
const BODY_SIZE_BUCKETS_BYTES = [0, 256, 1_024, 4_096, 16_384, 65_536, 262_144, 1_048_576, 4_194_304] as const;

export type RequestErrorCategory =
  | 'http-4xx'
  | 'http-5xx'
  | 'plugin'
  | 'request'
  | 'upstream'
  | 'internal';

export interface RequestHookObservation {
  plugin: string;
  hook: 'onRequest' | 'onResponse' | 'onError';
  durationMs: number;
  failed?: boolean;
}

export interface RequestMetricsObservation {
  timestamp?: number;
  method: string;
  statusCode: number;
  durationMs: number;
  requestBytes: number;
  responseBytes: number;
  errorCategory?: RequestErrorCategory | null;
  hookDurations?: RequestHookObservation[];
}

export interface HistogramBucketSummary {
  le: number | null;
  count: number;
}

export interface DistributionSummary {
  count: number;
  sum: number;
  avg: number | null;
  p50: number | null;
  p95: number | null;
  p99: number | null;
  max: number | null;
  buckets: HistogramBucketSummary[];
}

export interface MethodStatusCount {
  method: string;
  statusClass: string;
  count: number;
}

export interface ErrorRateSummary {
  category: RequestErrorCategory;
  total: number;
  rate: number;
}

export interface HookTimingSummary {
  plugin: string;
  hook: RequestHookObservation['hook'];
  count: number;
  errors: number;
  avgMs: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  maxMs: number | null;
}

export interface RequestMetricsSnapshot {
  generatedAt: string;
  windowMs: number;
  totalRequests: number;
  requestRatePerSecond: number;
  requestsByMethodStatus: MethodStatusCount[];
  responseDurationMs: DistributionSummary;
  requestBodyBytes: DistributionSummary;
  responseBodyBytes: DistributionSummary;
  errors: ErrorRateSummary[];
  hookTimings: HookTimingSummary[];
}

export interface RequestMetricsSource {
  getSnapshot(now?: number): RequestMetricsSnapshot;
  clear(): void;
}

interface RecentRequestSample {
  timestamp: number;
  durationMs: number;
  requestBytes: number;
  responseBytes: number;
  errorCategory: RequestErrorCategory | null;
}

interface HookRecentSample {
  timestamp: number;
  durationMs: number;
}

interface HookAccumulator {
  count: number;
  errors: number;
  recent: HookRecentSample[];
}

interface HistogramAccumulator {
  bounds: readonly number[];
  count: number;
  sum: number;
  samples: number[];
  bucketCounts: number[];
}

export class RequestMetricsCollector implements RequestMetricsSource {
  private readonly windowMs: number;
  private totalRequests = 0;
  private readonly recentRequests: RecentRequestSample[] = [];
  private readonly requestCounts = new Map<string, number>();
  private readonly errorTotals = new Map<RequestErrorCategory, number>();
  private readonly responseDurations = createHistogramAccumulator(DURATION_BUCKETS_MS);
  private readonly requestBodySizes = createHistogramAccumulator(BODY_SIZE_BUCKETS_BYTES);
  private readonly responseBodySizes = createHistogramAccumulator(BODY_SIZE_BUCKETS_BYTES);
  private readonly hookTimings = new Map<string, HookAccumulator>();

  constructor(windowMs = DEFAULT_WINDOW_MS) {
    this.windowMs = Number.isFinite(windowMs) && windowMs > 0
      ? Math.max(1_000, Math.floor(windowMs))
      : DEFAULT_WINDOW_MS;
  }

  record(observation: RequestMetricsObservation): void {
    const timestamp = normalizeTimestamp(observation.timestamp);
    const method = normalizeMethod(observation.method);
    const statusCode = normalizeStatusCode(observation.statusCode);
    const durationMs = normalizeNonNegativeNumber(observation.durationMs);
    const requestBytes = normalizeNonNegativeNumber(observation.requestBytes);
    const responseBytes = normalizeNonNegativeNumber(observation.responseBytes);
    const errorCategory = normalizeErrorCategory(observation.errorCategory);

    this.totalRequests += 1;
    incrementCount(this.requestCounts, `${method}|${getStatusClass(statusCode)}`);
    if (errorCategory) {
      incrementCount(this.errorTotals, errorCategory);
    }

    observeValue(this.responseDurations, durationMs, MAX_RECENT_REQUEST_SAMPLES);
    observeValue(this.requestBodySizes, requestBytes, MAX_RECENT_REQUEST_SAMPLES);
    observeValue(this.responseBodySizes, responseBytes, MAX_RECENT_REQUEST_SAMPLES);

    this.recentRequests.push({
      timestamp,
      durationMs,
      requestBytes,
      responseBytes,
      errorCategory,
    });
    this.pruneRecentRequests(timestamp);

    for (const hook of observation.hookDurations ?? []) {
      const plugin = normalizeMetricLabelSegment(hook.plugin);
      const hookName = hook.hook;
      const duration = normalizeNonNegativeNumber(hook.durationMs);
      const key = `${plugin}|${hookName}`;
      const accumulator = this.hookTimings.get(key) ?? {
        count: 0,
        errors: 0,
        recent: [],
      };

      accumulator.count += 1;
      if (hook.failed) {
        accumulator.errors += 1;
      }
      accumulator.recent.push({
        timestamp,
        durationMs: duration,
      });
      pruneRecentSamples(accumulator.recent, timestamp, this.windowMs, MAX_RECENT_HOOK_SAMPLES);
      this.hookTimings.set(key, accumulator);
    }
  }

  getSnapshot(now = Date.now()): RequestMetricsSnapshot {
    const normalizedNow = normalizeTimestamp(now);
    this.pruneRecentRequests(normalizedNow);

    const recentDurations = this.recentRequests.map((request) => request.durationMs);
    const recentRequestBodySizes = this.recentRequests.map((request) => request.requestBytes);
    const recentResponseBodySizes = this.recentRequests.map((request) => request.responseBytes);
    const requestRatePerSecond = roundMetric(this.recentRequests.length / (this.windowMs / 1_000));
    const recentErrors = collectRecentErrorRates(this.recentRequests);
    const hookTimings = Array.from(this.hookTimings.entries())
      .map(([key, accumulator]) => {
        const [plugin, hook] = key.split('|') as [string, RequestHookObservation['hook']];
        pruneRecentSamples(accumulator.recent, normalizedNow, this.windowMs, MAX_RECENT_HOOK_SAMPLES);
        const values = accumulator.recent.map((sample) => sample.durationMs);
        const summary = summarizeRecentValues(values);

        return {
          plugin,
          hook,
          count: accumulator.count,
          errors: accumulator.errors,
          avgMs: summary.avg,
          p50Ms: summary.p50,
          p95Ms: summary.p95,
          p99Ms: summary.p99,
          maxMs: summary.max,
        };
      })
      .sort((left, right) => (
        left.plugin.localeCompare(right.plugin)
        || left.hook.localeCompare(right.hook)
      ));

    return {
      generatedAt: new Date(normalizedNow).toISOString(),
      windowMs: this.windowMs,
      totalRequests: this.totalRequests,
      requestRatePerSecond,
      requestsByMethodStatus: Array.from(this.requestCounts.entries())
        .map(([key, count]) => {
          const [method, statusClass] = key.split('|');
          return { method, statusClass, count };
        })
        .sort((left, right) => (
          left.method.localeCompare(right.method)
          || left.statusClass.localeCompare(right.statusClass)
        )),
      responseDurationMs: buildDistributionSummary(this.responseDurations, recentDurations),
      requestBodyBytes: buildDistributionSummary(this.requestBodySizes, recentRequestBodySizes),
      responseBodyBytes: buildDistributionSummary(this.responseBodySizes, recentResponseBodySizes),
      errors: ALL_ERROR_CATEGORIES.map((category) => ({
        category,
        total: this.errorTotals.get(category) ?? 0,
        rate: roundMetric(recentErrors.get(category) ?? 0),
      })).filter((entry) => entry.total > 0 || entry.rate > 0),
      hookTimings,
    };
  }

  clear(): void {
    this.totalRequests = 0;
    this.recentRequests.length = 0;
    this.requestCounts.clear();
    this.errorTotals.clear();
    resetHistogramAccumulator(this.responseDurations);
    resetHistogramAccumulator(this.requestBodySizes);
    resetHistogramAccumulator(this.responseBodySizes);
    this.hookTimings.clear();
  }

  private pruneRecentRequests(now: number): void {
    pruneRecentSamples(this.recentRequests, now, this.windowMs, MAX_RECENT_REQUEST_SAMPLES);
  }
}

const ALL_ERROR_CATEGORIES: RequestErrorCategory[] = [
  'http-4xx',
  'http-5xx',
  'plugin',
  'request',
  'upstream',
  'internal',
];

function createHistogramAccumulator(buckets: readonly number[]): HistogramAccumulator {
  return {
    bounds: buckets,
    count: 0,
    sum: 0,
    samples: [],
    bucketCounts: buckets.map(() => 0),
  };
}

function resetHistogramAccumulator(accumulator: HistogramAccumulator): void {
  accumulator.count = 0;
  accumulator.sum = 0;
  accumulator.samples.length = 0;
  accumulator.bucketCounts.fill(0);
}

function observeValue(
  accumulator: HistogramAccumulator,
  value: number,
  maxRecentSamples: number,
): void {
  accumulator.count += 1;
  accumulator.sum += value;
  accumulator.samples.push(value);
  if (accumulator.samples.length > maxRecentSamples) {
    accumulator.samples.splice(0, accumulator.samples.length - maxRecentSamples);
  }

  for (const [index, upperBound] of accumulator.bounds.entries()) {
    if (value <= upperBound) {
      accumulator.bucketCounts[index] += 1;
      return;
    }
  }
}

function buildDistributionSummary(
  accumulator: HistogramAccumulator,
  recentValues: number[],
): DistributionSummary {
  const recent = summarizeRecentValues(recentValues);
  const buckets = buildBucketSummary(accumulator.bucketCounts, accumulator.bounds, accumulator.count);

  return {
    count: accumulator.count,
    sum: roundMetric(accumulator.sum),
    avg: recent.avg,
    p50: recent.p50,
    p95: recent.p95,
    p99: recent.p99,
    max: recent.max,
    buckets,
  };
}

function summarizeRecentValues(
  values: number[],
): {
  [key: string]: number | null;
  avg: number | null;
  p50: number | null;
  p95: number | null;
  p99: number | null;
  max: number | null;
} {
  if (values.length === 0) {
    return {
      avg: null,
      p50: null,
      p95: null,
      p99: null,
      max: null,
    };
  }

  const sorted = [...values].sort((left, right) => left - right);
  const avg = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;

  return {
    avg: roundMetric(avg),
    p50: roundMetric(sorted[quantileIndex(sorted.length, 0.5)]),
    p95: roundMetric(sorted[quantileIndex(sorted.length, 0.95)]),
    p99: roundMetric(sorted[quantileIndex(sorted.length, 0.99)]),
    max: roundMetric(sorted[sorted.length - 1]),
  };
}

function quantileIndex(length: number, quantile: number): number {
  return Math.max(0, Math.ceil(length * quantile) - 1);
}

function buildBucketSummary(
  bucketCounts: number[],
  bounds: readonly number[],
  totalCount: number,
): HistogramBucketSummary[] {
  const cumulative: HistogramBucketSummary[] = [];
  let runningTotal = 0;

  bucketCounts.forEach((count, index) => {
    runningTotal += count;
    cumulative.push({
      le: bounds[index] ?? null,
      count: runningTotal,
    });
  });

  cumulative.push({
    le: null,
    count: totalCount,
  });

  return cumulative;
}

function collectRecentErrorRates(
  recentRequests: RecentRequestSample[],
): Map<RequestErrorCategory, number> {
  const counts = new Map<RequestErrorCategory, number>();
  if (recentRequests.length === 0) {
    return counts;
  }

  for (const request of recentRequests) {
    if (!request.errorCategory) {
      continue;
    }

    incrementCount(counts, request.errorCategory);
  }

  for (const category of counts.keys()) {
    counts.set(category, (counts.get(category) ?? 0) / recentRequests.length);
  }

  return counts;
}

function pruneRecentSamples<T extends { timestamp: number }>(
  samples: T[],
  now: number,
  windowMs: number,
  maxSamples: number,
): void {
  const oldestAllowedTimestamp = now - windowMs;
  while (samples.length > 0 && samples[0]!.timestamp < oldestAllowedTimestamp) {
    samples.shift();
  }

  if (samples.length > maxSamples) {
    samples.splice(0, samples.length - maxSamples);
  }
}

function incrementCount<TKey>(map: Map<TKey, number>, key: TKey): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function normalizeTimestamp(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.floor(value)
    : Date.now();
}

function normalizeMethod(value: string): string {
  const normalized = value.trim().toUpperCase();
  return normalized.length > 0 ? normalized : 'UNKNOWN';
}

function normalizeStatusCode(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function getStatusClass(statusCode: number): string {
  if (statusCode < 100) {
    return 'n/a';
  }

  return `${Math.floor(statusCode / 100)}xx`;
}

function normalizeNonNegativeNumber(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function normalizeErrorCategory(
  value: RequestMetricsObservation['errorCategory'],
): RequestErrorCategory | null {
  return value && ALL_ERROR_CATEGORIES.includes(value)
    ? value
    : null;
}

function normalizeMetricLabelSegment(value: string): string {
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : 'unknown';
}

function roundMetric(value: number): number {
  return Math.round(value * 1000) / 1000;
}
