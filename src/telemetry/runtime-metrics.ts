import type { DistributionSummary, HistogramBucketSummary } from '../core/request-metrics.js';

const DEFAULT_WINDOW_MS = 60_000;
const MAX_RECENT_SAMPLES = 5_000;
const DURATION_BUCKETS_MS = [0.1, 0.5, 1, 2.5, 5, 10, 25, 50, 100, 250, 500, 1_000] as const;

export type ValidationMetricsScope = 'bootstrap' | 'logging' | 'rules';
export type ConfigMutationKind =
  | 'plugin-update'
  | 'history-apply'
  | 'rollback'
  | 'runtime-update'
  | 'threshold-update';

export interface RuntimeMetricsSnapshot {
  generatedAt: string;
  windowMs: number;
  configLoadDurationMs: DistributionSummary;
  ruleEvaluationDurationMs: DistributionSummary;
  validation: {
    totalErrors: number;
    scopes: Array<{
      scope: ValidationMetricsScope;
      totalErrors: number;
    }>;
  };
  policyCache: {
    hits: number;
    misses: number;
    hitRate: number | null;
  };
  configMutations: {
    total: number;
    rollbacks: number;
    kinds: Array<{
      kind: ConfigMutationKind;
      count: number;
    }>;
  };
}

export interface RuntimeMetricsRecorder {
  recordConfigLoad(durationMs: number, timestamp?: number): void;
  recordValidationErrors(scope: ValidationMetricsScope, errorCount: number): void;
  recordRuleEvaluation(durationMs: number, timestamp?: number): void;
  recordPolicyCacheLookup(hit: boolean, timestamp?: number): void;
  recordConfigMutation(kind: ConfigMutationKind): void;
  getSnapshot(now?: number): RuntimeMetricsSnapshot;
  clear(): void;
}

interface TimestampedSample {
  timestamp: number;
}

interface RecentValueSample extends TimestampedSample {
  value: number;
}

interface RecentCacheAccessSample extends TimestampedSample {
  hit: boolean;
}

interface DistributionAccumulator {
  count: number;
  sum: number;
  bucketCounts: number[];
  recent: RecentValueSample[];
}

export class RuntimeMetricsCollector implements RuntimeMetricsRecorder {
  private readonly windowMs: number;
  private readonly configLoads = createDistributionAccumulator();
  private readonly ruleEvaluations = createDistributionAccumulator();
  private validationErrorsTotal = 0;
  private readonly validationErrorsByScope = new Map<ValidationMetricsScope, number>();
  private policyCacheHits = 0;
  private policyCacheMisses = 0;
  private readonly recentPolicyCacheAccesses: RecentCacheAccessSample[] = [];
  private configMutationTotal = 0;
  private configRollbackTotal = 0;
  private readonly configMutationsByKind = new Map<ConfigMutationKind, number>();

  constructor(windowMs = DEFAULT_WINDOW_MS) {
    this.windowMs = Number.isFinite(windowMs) && windowMs > 0
      ? Math.max(1_000, Math.floor(windowMs))
      : DEFAULT_WINDOW_MS;
  }

  recordConfigLoad(durationMs: number, timestamp?: number): void {
    observeDistribution(this.configLoads, durationMs, normalizeTimestamp(timestamp), this.windowMs);
  }

  recordValidationErrors(scope: ValidationMetricsScope, errorCount: number): void {
    const normalizedErrorCount = normalizeCount(errorCount);
    if (normalizedErrorCount === 0) {
      return;
    }

    this.validationErrorsTotal += normalizedErrorCount;
    incrementCount(this.validationErrorsByScope, scope, normalizedErrorCount);
  }

  recordRuleEvaluation(durationMs: number, timestamp?: number): void {
    observeDistribution(this.ruleEvaluations, durationMs, normalizeTimestamp(timestamp), this.windowMs);
  }

  recordPolicyCacheLookup(hit: boolean, timestamp?: number): void {
    const normalizedTimestamp = normalizeTimestamp(timestamp);
    if (hit) {
      this.policyCacheHits += 1;
    } else {
      this.policyCacheMisses += 1;
    }

    this.recentPolicyCacheAccesses.push({ timestamp: normalizedTimestamp, hit });
    pruneRecentSamples(this.recentPolicyCacheAccesses, normalizedTimestamp, this.windowMs);
  }

  recordConfigMutation(kind: ConfigMutationKind): void {
    this.configMutationTotal += 1;
    if (kind === 'rollback') {
      this.configRollbackTotal += 1;
    }
    incrementCount(this.configMutationsByKind, kind, 1);
  }

  getSnapshot(now = Date.now()): RuntimeMetricsSnapshot {
    const normalizedNow = normalizeTimestamp(now);
    pruneRecentSamples(this.configLoads.recent, normalizedNow, this.windowMs);
    pruneRecentSamples(this.ruleEvaluations.recent, normalizedNow, this.windowMs);
    pruneRecentSamples(this.recentPolicyCacheAccesses, normalizedNow, this.windowMs);

    const recentCacheHits = this.recentPolicyCacheAccesses.filter((sample) => sample.hit).length;
    const recentCacheCount = this.recentPolicyCacheAccesses.length;

    return {
      generatedAt: new Date(normalizedNow).toISOString(),
      windowMs: this.windowMs,
      configLoadDurationMs: buildDistributionSummary(this.configLoads),
      ruleEvaluationDurationMs: buildDistributionSummary(this.ruleEvaluations),
      validation: {
        totalErrors: this.validationErrorsTotal,
        scopes: Array.from(this.validationErrorsByScope.entries())
          .map(([scope, totalErrors]) => ({ scope, totalErrors }))
          .sort((left, right) => left.scope.localeCompare(right.scope)),
      },
      policyCache: {
        hits: this.policyCacheHits,
        misses: this.policyCacheMisses,
        hitRate: recentCacheCount > 0
          ? roundMetric(recentCacheHits / recentCacheCount)
          : null,
      },
      configMutations: {
        total: this.configMutationTotal,
        rollbacks: this.configRollbackTotal,
        kinds: Array.from(this.configMutationsByKind.entries())
          .map(([kind, count]) => ({ kind, count }))
          .sort((left, right) => left.kind.localeCompare(right.kind)),
      },
    };
  }

  clear(): void {
    resetDistributionAccumulator(this.configLoads);
    resetDistributionAccumulator(this.ruleEvaluations);
    this.validationErrorsTotal = 0;
    this.validationErrorsByScope.clear();
    this.policyCacheHits = 0;
    this.policyCacheMisses = 0;
    this.recentPolicyCacheAccesses.length = 0;
    this.configMutationTotal = 0;
    this.configRollbackTotal = 0;
    this.configMutationsByKind.clear();
  }
}

function createDistributionAccumulator(): DistributionAccumulator {
  return {
    count: 0,
    sum: 0,
    bucketCounts: DURATION_BUCKETS_MS.map(() => 0),
    recent: [],
  };
}

function resetDistributionAccumulator(accumulator: DistributionAccumulator): void {
  accumulator.count = 0;
  accumulator.sum = 0;
  accumulator.bucketCounts.fill(0);
  accumulator.recent.length = 0;
}

function observeDistribution(
  accumulator: DistributionAccumulator,
  durationMs: number,
  timestamp: number,
  windowMs: number,
): void {
  const normalizedDuration = normalizeDuration(durationMs);
  accumulator.count += 1;
  accumulator.sum += normalizedDuration;
  accumulator.recent.push({
    timestamp,
    value: normalizedDuration,
  });
  pruneRecentSamples(accumulator.recent, timestamp, windowMs);

  for (const [index, upperBound] of DURATION_BUCKETS_MS.entries()) {
    if (normalizedDuration <= upperBound) {
      accumulator.bucketCounts[index] += 1;
      return;
    }
  }
}

function buildDistributionSummary(accumulator: DistributionAccumulator): DistributionSummary {
  const recentValues = accumulator.recent.map((sample) => sample.value);
  const recentSummary = summarizeRecentValues(recentValues);

  return {
    count: accumulator.count,
    sum: roundMetric(accumulator.sum),
    avg: recentSummary.avg,
    p50: recentSummary.p50,
    p95: recentSummary.p95,
    p99: recentSummary.p99,
    max: recentSummary.max,
    buckets: buildBucketSummary(accumulator.bucketCounts, accumulator.count),
  };
}

function summarizeRecentValues(values: number[]): {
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

function buildBucketSummary(
  bucketCounts: number[],
  totalCount: number,
): HistogramBucketSummary[] {
  const cumulative: HistogramBucketSummary[] = [];
  let runningTotal = 0;

  bucketCounts.forEach((count, index) => {
    runningTotal += count;
    cumulative.push({
      le: DURATION_BUCKETS_MS[index] ?? null,
      count: runningTotal,
    });
  });

  cumulative.push({
    le: null,
    count: totalCount,
  });

  return cumulative;
}

function pruneRecentSamples<T extends TimestampedSample>(
  samples: T[],
  now: number,
  windowMs: number,
): void {
  const oldestAllowedTimestamp = now - windowMs;
  while (samples.length > 0 && samples[0]!.timestamp < oldestAllowedTimestamp) {
    samples.shift();
  }

  if (samples.length > MAX_RECENT_SAMPLES) {
    samples.splice(0, samples.length - MAX_RECENT_SAMPLES);
  }
}

function incrementCount<TKey>(map: Map<TKey, number>, key: TKey, increment: number): void {
  map.set(key, (map.get(key) ?? 0) + increment);
}

function normalizeTimestamp(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.floor(value)
    : Date.now();
}

function normalizeDuration(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function normalizeCount(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function quantileIndex(length: number, quantile: number): number {
  return Math.max(0, Math.ceil(length * quantile) - 1);
}

function roundMetric(value: number): number {
  return Math.round(value * 1000) / 1000;
}
