import { describe, expect, it, beforeEach } from 'vitest';
import {
  EventRingBuffer,
  resolveInspectorConfig,
  type CapturedEvent,
} from '../../../../src/plugins/logging/event-inspector.js';

function makeEntry(overrides?: Partial<Omit<CapturedEvent, 'seq' | 'capturedAt'>>): Omit<CapturedEvent, 'seq' | 'capturedAt'> {
  return {
    channel: 'http',
    eventType: 'http.response',
    level: 'info',
    method: 'GET',
    path: '/api/users',
    statusCode: 200,
    durationMs: 42.5,
    event: { message: 'response sent', statusCode: 200 },
    ...overrides,
  };
}

describe('EventRingBuffer', () => {
  let buffer: EventRingBuffer;

  beforeEach(() => {
    buffer = new EventRingBuffer(5);
  });

  it('starts empty', () => {
    const stats = buffer.getStats();
    expect(stats.enabled).toBe(true);
    expect(stats.bufferSize).toBe(10); // minimum is 10
    expect(stats.currentCount).toBe(0);
    expect(stats.totalCaptured).toBe(0);
    expect(stats.oldestSeq).toBeNull();
    expect(stats.newestSeq).toBeNull();
  });

  it('captures events with ascending sequence numbers', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry());
    buffer.push(makeEntry({ path: '/health' }));
    buffer.push(makeEntry({ statusCode: 500 }));

    const events = buffer.getRecent();
    expect(events).toHaveLength(3);
    // newest first
    expect(events[0].seq).toBe(3);
    expect(events[1].seq).toBe(2);
    expect(events[2].seq).toBe(1);
    expect(events[0].statusCode).toBe(500);
    expect(events[1].path).toBe('/health');
  });

  it('wraps around when buffer is full', () => {
    buffer = new EventRingBuffer(10); // minimum size
    for (let i = 0; i < 15; i++) {
      buffer.push(makeEntry({ path: `/path/${i}` }));
    }

    const stats = buffer.getStats();
    expect(stats.currentCount).toBe(10);
    expect(stats.totalCaptured).toBe(15);

    const events = buffer.getRecent();
    expect(events).toHaveLength(10);
    // newest is seq 15, oldest in buffer is seq 6
    expect(events[0].seq).toBe(15);
    expect(events[9].seq).toBe(6);
    expect(events[0].path).toBe('/path/14');
    expect(events[9].path).toBe('/path/5');
  });

  it('filters by channel', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ channel: 'http' }));
    buffer.push(makeEntry({ channel: 'audit' }));
    buffer.push(makeEntry({ channel: 'http' }));

    const httpEvents = buffer.getRecent({ channel: 'http' });
    expect(httpEvents).toHaveLength(2);

    const auditEvents = buffer.getRecent({ channel: 'audit' });
    expect(auditEvents).toHaveLength(1);
  });

  it('filters by eventType', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ eventType: 'http.request' }));
    buffer.push(makeEntry({ eventType: 'http.response' }));
    buffer.push(makeEntry({ eventType: 'http.error' }));

    const responses = buffer.getRecent({ eventType: 'http.response' });
    expect(responses).toHaveLength(1);
    expect(responses[0].eventType).toBe('http.response');
  });

  it('filters by level', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ level: 'info' }));
    buffer.push(makeEntry({ level: 'error' }));
    buffer.push(makeEntry({ level: 'warn' }));

    const errors = buffer.getRecent({ level: 'error' });
    expect(errors).toHaveLength(1);
    expect(errors[0].level).toBe('error');
  });

  it('filters by method (case-insensitive)', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ method: 'GET' }));
    buffer.push(makeEntry({ method: 'POST' }));
    buffer.push(makeEntry({ method: 'GET' }));

    const posts = buffer.getRecent({ method: 'post' });
    expect(posts).toHaveLength(1);
  });

  it('filters by path contains', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ path: '/api/users' }));
    buffer.push(makeEntry({ path: '/api/orders' }));
    buffer.push(makeEntry({ path: '/health' }));

    const apiEvents = buffer.getRecent({ path: '/api' });
    expect(apiEvents).toHaveLength(2);
  });

  it('filters by case-insensitive search across metadata and payload fields', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({
      path: '/api/orders',
      event: { message: 'Order timeout', requestId: 'REQ-123', statusCode: 504 },
    }));
    buffer.push(makeEntry({
      path: '/health',
      event: { message: 'health ok' },
    }));

    const matched = buffer.getRecent({ search: 'timeout req-123' });
    expect(matched).toHaveLength(1);
    expect(matched[0].path).toBe('/api/orders');
  });

  it('filters by status range', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ statusCode: 200 }));
    buffer.push(makeEntry({ statusCode: 404 }));
    buffer.push(makeEntry({ statusCode: 500 }));
    buffer.push(makeEntry({ statusCode: 201 }));

    const errors = buffer.getRecent({ statusMin: 400 });
    expect(errors).toHaveLength(2);

    const clientErrors = buffer.getRecent({ statusMin: 400, statusMax: 499 });
    expect(clientErrors).toHaveLength(1);
    expect(clientErrors[0].statusCode).toBe(404);
  });

  it('filters by since (cursor-based)', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry());
    buffer.push(makeEntry());
    buffer.push(makeEntry());

    const sinceSeq1 = buffer.getRecent({ since: 1 });
    expect(sinceSeq1).toHaveLength(2);
    expect(sinceSeq1[0].seq).toBe(3);
    expect(sinceSeq1[1].seq).toBe(2);
  });

  it('respects limit', () => {
    buffer = new EventRingBuffer(50);
    for (let i = 0; i < 10; i++) {
      buffer.push(makeEntry());
    }

    const limited = buffer.getRecent({ limit: 3 });
    expect(limited).toHaveLength(3);
    expect(limited[0].seq).toBe(10);
  });

  it('caps recent-event queries at 1000 results even when a larger limit is requested', () => {
    buffer = new EventRingBuffer(2000);
    for (let i = 0; i < 1500; i += 1) {
      buffer.push(makeEntry({ path: `/bulk/${i}` }));
    }

    const limited = buffer.getRecent({ limit: 1500 });
    expect(limited).toHaveLength(1000);
    expect(limited[0].seq).toBe(1500);
    expect(limited[999].seq).toBe(501);
  });

  it('combines filters', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ channel: 'http', statusCode: 200 }));
    buffer.push(makeEntry({ channel: 'audit', statusCode: 200 }));
    buffer.push(makeEntry({ channel: 'http', statusCode: 500 }));
    buffer.push(makeEntry({ channel: 'audit', statusCode: 500 }));

    const auditErrors = buffer.getRecent({ channel: 'audit', statusMin: 500 });
    expect(auditErrors).toHaveLength(1);
    expect(auditErrors[0].channel).toBe('audit');
    expect(auditErrors[0].statusCode).toBe(500);
  });

  it('clear resets buffer but preserves sequence counter for totalCaptured', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry());
    buffer.push(makeEntry());

    expect(buffer.getStats().currentCount).toBe(2);
    expect(buffer.getStats().totalCaptured).toBe(2);

    buffer.clear();

    expect(buffer.getStats().currentCount).toBe(0);
    // totalCaptured is preserved
    expect(buffer.getStats().totalCaptured).toBe(2);
    expect(buffer.getRecent()).toHaveLength(0);
  });

  it('sets capturedAt timestamp on each entry', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry());

    const events = buffer.getRecent();
    expect(events[0].capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('getStats returns correct oldest/newest seq', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry());
    buffer.push(makeEntry());
    buffer.push(makeEntry());

    const stats = buffer.getStats();
    expect(stats.oldestSeq).toBe(1);
    expect(stats.newestSeq).toBe(3);
  });

  it('handles requests without statusCode', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ eventType: 'http.request', statusCode: undefined }));

    const events = buffer.getRecent();
    expect(events).toHaveLength(1);
    expect(events[0].statusCode).toBeUndefined();

    // statusMin filter should exclude events without statusCode
    const filtered = buffer.getRecent({ statusMin: 200 });
    expect(filtered).toHaveLength(0);
  });

  it('builds aggregation summaries for matched events', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({
      path: '/api/orders',
      method: 'POST',
      statusCode: 502,
      durationMs: 180,
      level: 'error',
      eventType: 'http.error',
      event: { message: 'upstream timeout' },
    }));
    buffer.push(makeEntry({
      path: '/api/orders',
      method: 'POST',
      statusCode: 500,
      durationMs: 120,
      level: 'error',
      event: { message: 'order create failed' },
    }));
    buffer.push(makeEntry({
      path: '/api/users',
      method: 'GET',
      statusCode: 200,
      durationMs: 40,
      level: 'info',
      event: { message: 'user list returned' },
    }));

    const summary = buffer.getAggregation();
    expect(summary.totalMatches).toBe(3);
    expect(summary.channels).toContainEqual({ key: 'http', count: 3 });
    expect(summary.eventTypes).toContainEqual({ key: 'http.error', count: 1 });
    expect(summary.statusClasses).toContainEqual({ key: '5xx', count: 2 });
    expect(summary.outcomes).toContainEqual({ key: 'failure', count: 2 });
    expect(summary.duration).toEqual({ avgMs: 113.3, p95Ms: 180, maxMs: 180 });
    expect(summary.topPaths[0]).toEqual({
      path: '/api/orders',
      count: 2,
      errorCount: 2,
      avgMs: 150,
      p95Ms: 180,
      maxMs: 180,
    });
  });

  it('applies search filters to aggregation summaries', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({
      path: '/api/orders',
      statusCode: 500,
      durationMs: 125,
      level: 'error',
      event: { message: 'timeout while creating order' },
    }));
    buffer.push(makeEntry({
      path: '/api/users',
      statusCode: 200,
      durationMs: 35,
      event: { message: 'users loaded' },
    }));

    const summary = buffer.getAggregation({ search: 'timeout', topPaths: 3 });
    expect(summary.totalMatches).toBe(1);
    expect(summary.topPaths).toEqual([
      {
        path: '/api/orders',
        count: 1,
        errorCount: 1,
        avgMs: 125,
        p95Ms: 125,
        maxMs: 125,
      },
    ]);
  });

  it('rebases sequence numbers before they can overflow safe integers', () => {
    buffer = new EventRingBuffer(50);
    buffer.push(makeEntry({ path: '/before/1' }));
    buffer.push(makeEntry({ path: '/before/2' }));

    const internals = buffer as unknown as {
      seq: number;
      totalCaptured: number;
    };
    internals.seq = Number.MAX_SAFE_INTEGER - 1;
    internals.totalCaptured = Number.MAX_SAFE_INTEGER;

    buffer.push(makeEntry({ path: '/after/rebase' }));

    expect(buffer.getRecent().slice(0, 3).map((event) => event.seq)).toEqual([3, 2, 1]);
    expect(buffer.getStats()).toEqual(expect.objectContaining({
      newestSeq: 3,
      oldestSeq: 1,
      totalCaptured: Number.MAX_SAFE_INTEGER,
    }));
  });
});

describe('resolveInspectorConfig', () => {
  it('returns defaults when no config provided', () => {
    const cfg = resolveInspectorConfig();
    expect(cfg.enabled).toBe(true);
    expect(cfg.bufferSize).toBe(200);
  });

  it('returns defaults when empty config provided', () => {
    const cfg = resolveInspectorConfig({});
    expect(cfg.enabled).toBe(true);
    expect(cfg.bufferSize).toBe(200);
  });

  it('respects enabled: false', () => {
    const cfg = resolveInspectorConfig({ enabled: false });
    expect(cfg.enabled).toBe(false);
    expect(cfg.bufferSize).toBe(200);
  });

  it('clamps bufferSize to minimum', () => {
    const cfg = resolveInspectorConfig({ bufferSize: 3 });
    expect(cfg.bufferSize).toBe(10);
  });

  it('clamps bufferSize to maximum', () => {
    const cfg = resolveInspectorConfig({ bufferSize: 10000 });
    expect(cfg.bufferSize).toBe(2000);
  });

  it('accepts valid bufferSize', () => {
    const cfg = resolveInspectorConfig({ bufferSize: 500 });
    expect(cfg.bufferSize).toBe(500);
  });

  it('rounds down fractional buffer sizes before clamping', () => {
    const cfg = resolveInspectorConfig({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      bufferSize: 12.5 as any,
    });
    expect(cfg.bufferSize).toBe(12);
  });

  it('falls back to the default buffer size when the input is non-finite', () => {
    const cfg = resolveInspectorConfig({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      bufferSize: Number.NaN as any,
    });
    expect(cfg.bufferSize).toBe(200);
  });
});
