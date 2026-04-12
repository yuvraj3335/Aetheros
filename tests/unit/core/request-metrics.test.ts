import { describe, expect, it } from 'vitest';
import { RequestMetricsCollector } from '../../../src/core/request-metrics.js';

describe('RequestMetricsCollector', () => {
  it('records request rates, error categories, histograms, and hook timing summaries', () => {
    const collector = new RequestMetricsCollector(1_000);

    collector.record({
      timestamp: 100,
      method: 'GET',
      statusCode: 200,
      durationMs: 15,
      requestBytes: 120,
      responseBytes: 480,
      hookDurations: [
        { plugin: 'logging', hook: 'onRequest', durationMs: 3.5 },
        { plugin: 'logging', hook: 'onResponse', durationMs: 6.1 },
      ],
    });
    collector.record({
      timestamp: 700,
      method: 'POST',
      statusCode: 502,
      durationMs: 220,
      requestBytes: 4_096,
      responseBytes: 96,
      errorCategory: 'upstream',
      hookDurations: [
        { plugin: 'logging', hook: 'onRequest', durationMs: 4.4, failed: true },
        { plugin: 'logging', hook: 'onError', durationMs: 8.2 },
      ],
    });

    const snapshot = collector.getSnapshot(1_000);

    expect(snapshot.totalRequests).toBe(2);
    expect(snapshot.requestRatePerSecond).toBe(2);
    expect(snapshot.requestsByMethodStatus).toEqual(expect.arrayContaining([
      { method: 'GET', statusClass: '2xx', count: 1 },
      { method: 'POST', statusClass: '5xx', count: 1 },
    ]));

    expect(snapshot.responseDurationMs.count).toBe(2);
    expect(snapshot.responseDurationMs.p50).toBe(15);
    expect(snapshot.responseDurationMs.p95).toBe(220);
    expect(snapshot.responseDurationMs.p99).toBe(220);
    expect(snapshot.responseDurationMs.buckets.at(-1)).toEqual({ le: null, count: 2 });

    expect(snapshot.requestBodyBytes.p95).toBe(4_096);
    expect(snapshot.responseBodyBytes.p50).toBe(96);

    expect(snapshot.errors).toEqual([
      { category: 'upstream', total: 1, rate: 0.5 },
    ]);

    expect(snapshot.hookTimings).toEqual(expect.arrayContaining([
      expect.objectContaining({
        plugin: 'logging',
        hook: 'onRequest',
        count: 2,
        errors: 1,
        p50Ms: 3.5,
        p95Ms: 4.4,
        p99Ms: 4.4,
      }),
      expect.objectContaining({
        plugin: 'logging',
        hook: 'onResponse',
        count: 1,
        errors: 0,
        p50Ms: 6.1,
      }),
      expect.objectContaining({
        plugin: 'logging',
        hook: 'onError',
        count: 1,
        errors: 0,
        p50Ms: 8.2,
      }),
    ]));
  });

  it('keeps lifetime counters while pruning rolling-window summaries', () => {
    const collector = new RequestMetricsCollector(1_000);

    collector.record({
      timestamp: 0,
      method: 'GET',
      statusCode: 404,
      durationMs: 40,
      requestBytes: 80,
      responseBytes: 24,
      errorCategory: 'http-4xx',
      hookDurations: [
        { plugin: 'logging', hook: 'onRequest', durationMs: 2 },
      ],
    });
    collector.record({
      timestamp: 2_500,
      method: 'GET',
      statusCode: 200,
      durationMs: 10,
      requestBytes: 64,
      responseBytes: 16,
      hookDurations: [
        { plugin: 'logging', hook: 'onRequest', durationMs: 1 },
      ],
    });

    const snapshot = collector.getSnapshot(2_500);

    expect(snapshot.totalRequests).toBe(2);
    expect(snapshot.requestRatePerSecond).toBe(1);
    expect(snapshot.responseDurationMs.count).toBe(2);
    expect(snapshot.responseDurationMs.p50).toBe(10);
    expect(snapshot.responseDurationMs.max).toBe(10);
    expect(snapshot.errors).toEqual([
      { category: 'http-4xx', total: 1, rate: 0 },
    ]);
    expect(snapshot.hookTimings).toEqual([
      expect.objectContaining({
        plugin: 'logging',
        hook: 'onRequest',
        count: 2,
        errors: 0,
        p50Ms: 1,
        p95Ms: 1,
        p99Ms: 1,
      }),
    ]);
  });

  it('clears all collected state', () => {
    const collector = new RequestMetricsCollector();

    collector.record({
      method: 'GET',
      statusCode: 200,
      durationMs: 12,
      requestBytes: 32,
      responseBytes: 48,
    });
    collector.clear();

    expect(collector.getSnapshot()).toMatchObject({
      totalRequests: 0,
      requestRatePerSecond: 0,
      requestsByMethodStatus: [],
      errors: [],
      hookTimings: [],
    });
  });
});
