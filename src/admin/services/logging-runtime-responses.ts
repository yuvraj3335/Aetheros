import type {
  CapturedEvent,
  EventAggregationBucket,
  EventAggregationSummary,
  EventBufferStats,
  EventDurationSummary,
  EventPathAggregation,
} from '../../plugins/logging/event-inspector.js';
import type {
  EventsAggregateResponse,
  EventsClearResponse,
  EventsRecentResponse,
} from '../../shared/api-types.js';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidRuntimeResponse(kind: string, detail: string): Error {
  return new Error(`Logging runtime returned an invalid ${kind} response: ${detail}`);
}

function expectPlainObject(
  value: unknown,
  kind: string,
  detail: string,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw invalidRuntimeResponse(kind, detail);
  }

  return value;
}

function expectString(value: unknown, kind: string, path: string): string {
  if (typeof value !== 'string') {
    throw invalidRuntimeResponse(kind, `${path} must be a string`);
  }

  return value;
}

function expectBoolean(value: unknown, kind: string, path: string): boolean {
  if (typeof value !== 'boolean') {
    throw invalidRuntimeResponse(kind, `${path} must be a boolean`);
  }

  return value;
}

function expectFiniteNumber(value: unknown, kind: string, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw invalidRuntimeResponse(kind, `${path} must be a finite number`);
  }

  return value;
}

function expectInteger(value: unknown, kind: string, path: string): number {
  const parsed = expectFiniteNumber(value, kind, path);
  if (!Number.isInteger(parsed)) {
    throw invalidRuntimeResponse(kind, `${path} must be an integer`);
  }

  return parsed;
}

function parseOptionalFiniteNumber(
  value: unknown,
  kind: string,
  path: string,
): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  return expectFiniteNumber(value, kind, path);
}

function parseNullableInteger(
  value: unknown,
  kind: string,
  path: string,
): number | null {
  if (value === null) {
    return null;
  }

  return expectInteger(value, kind, path);
}

function parseNullableFiniteNumber(
  value: unknown,
  kind: string,
  path: string,
): number | null {
  if (value === null) {
    return null;
  }

  return expectFiniteNumber(value, kind, path);
}

function parseEventBufferStats(value: unknown, kind: string): EventBufferStats {
  const stats = expectPlainObject(value, kind, 'stats must be a JSON object');

  return {
    enabled: expectBoolean(stats.enabled, kind, 'stats.enabled'),
    bufferSize: expectInteger(stats.bufferSize, kind, 'stats.bufferSize'),
    currentCount: expectInteger(stats.currentCount, kind, 'stats.currentCount'),
    totalCaptured: expectInteger(stats.totalCaptured, kind, 'stats.totalCaptured'),
    oldestSeq: parseNullableInteger(stats.oldestSeq, kind, 'stats.oldestSeq'),
    newestSeq: parseNullableInteger(stats.newestSeq, kind, 'stats.newestSeq'),
  };
}

function parseCapturedEvent(value: unknown, kind: string, index: number): CapturedEvent {
  const event = expectPlainObject(value, kind, `events[${index}] must be a JSON object`);
  const eventPayload = expectPlainObject(
    event.event,
    kind,
    `events[${index}].event must be a JSON object`,
  );
  const statusCode = parseOptionalFiniteNumber(event.statusCode, kind, `events[${index}].statusCode`);
  const durationMs = parseOptionalFiniteNumber(event.durationMs, kind, `events[${index}].durationMs`);

  return {
    seq: expectInteger(event.seq, kind, `events[${index}].seq`),
    capturedAt: expectString(event.capturedAt, kind, `events[${index}].capturedAt`),
    channel: expectString(event.channel, kind, `events[${index}].channel`),
    eventType: expectString(event.eventType, kind, `events[${index}].eventType`),
    level: expectString(event.level, kind, `events[${index}].level`),
    method: expectString(event.method, kind, `events[${index}].method`),
    path: expectString(event.path, kind, `events[${index}].path`),
    ...(statusCode !== undefined ? { statusCode } : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
    event: Object.fromEntries(Object.entries(eventPayload)),
  };
}

function parseAggregationBucket(
  value: unknown,
  kind: string,
  path: string,
): EventAggregationBucket {
  const bucket = expectPlainObject(value, kind, `${path} must be a JSON object`);

  return {
    key: expectString(bucket.key, kind, `${path}.key`),
    count: expectInteger(bucket.count, kind, `${path}.count`),
  };
}

function parseDurationSummary(
  value: unknown,
  kind: string,
  path: string,
): EventDurationSummary {
  const summary = expectPlainObject(value, kind, `${path} must be a JSON object`);

  return {
    avgMs: parseNullableFiniteNumber(summary.avgMs, kind, `${path}.avgMs`),
    p95Ms: parseNullableFiniteNumber(summary.p95Ms, kind, `${path}.p95Ms`),
    maxMs: parseNullableFiniteNumber(summary.maxMs, kind, `${path}.maxMs`),
  };
}

function parseTopPath(
  value: unknown,
  kind: string,
  path: string,
): EventPathAggregation {
  const topPath = expectPlainObject(value, kind, `${path} must be a JSON object`);
  const duration = parseDurationSummary(topPath, kind, path);

  return {
    path: expectString(topPath.path, kind, `${path}.path`),
    count: expectInteger(topPath.count, kind, `${path}.count`),
    errorCount: expectInteger(topPath.errorCount, kind, `${path}.errorCount`),
    avgMs: duration.avgMs,
    p95Ms: duration.p95Ms,
    maxMs: duration.maxMs,
  };
}

function parseAggregationSummary(value: unknown, kind: string): EventAggregationSummary {
  const summary = expectPlainObject(value, kind, 'summary must be a JSON object');
  const channels = Array.isArray(summary.channels) ? summary.channels : null;
  const eventTypes = Array.isArray(summary.eventTypes) ? summary.eventTypes : null;
  const levels = Array.isArray(summary.levels) ? summary.levels : null;
  const methods = Array.isArray(summary.methods) ? summary.methods : null;
  const statusClasses = Array.isArray(summary.statusClasses) ? summary.statusClasses : null;
  const outcomes = Array.isArray(summary.outcomes) ? summary.outcomes : null;
  const topPaths = Array.isArray(summary.topPaths) ? summary.topPaths : null;

  if (!channels) {
    throw invalidRuntimeResponse(kind, 'summary.channels must be an array');
  }
  if (!eventTypes) {
    throw invalidRuntimeResponse(kind, 'summary.eventTypes must be an array');
  }
  if (!levels) {
    throw invalidRuntimeResponse(kind, 'summary.levels must be an array');
  }
  if (!methods) {
    throw invalidRuntimeResponse(kind, 'summary.methods must be an array');
  }
  if (!statusClasses) {
    throw invalidRuntimeResponse(kind, 'summary.statusClasses must be an array');
  }
  if (!outcomes) {
    throw invalidRuntimeResponse(kind, 'summary.outcomes must be an array');
  }
  if (!topPaths) {
    throw invalidRuntimeResponse(kind, 'summary.topPaths must be an array');
  }

  return {
    totalMatches: expectInteger(summary.totalMatches, kind, 'summary.totalMatches'),
    channels: channels.map((bucket, index) => parseAggregationBucket(bucket, kind, `summary.channels[${index}]`)),
    eventTypes: eventTypes.map((bucket, index) => parseAggregationBucket(bucket, kind, `summary.eventTypes[${index}]`)),
    levels: levels.map((bucket, index) => parseAggregationBucket(bucket, kind, `summary.levels[${index}]`)),
    methods: methods.map((bucket, index) => parseAggregationBucket(bucket, kind, `summary.methods[${index}]`)),
    statusClasses: statusClasses.map((bucket, index) => parseAggregationBucket(bucket, kind, `summary.statusClasses[${index}]`)),
    outcomes: outcomes.map((bucket, index) => parseAggregationBucket(bucket, kind, `summary.outcomes[${index}]`)),
    topPaths: topPaths.map((bucket, index) => parseTopPath(bucket, kind, `summary.topPaths[${index}]`)),
    duration: parseDurationSummary(summary.duration, kind, 'summary.duration'),
  };
}

export function parseEventsRecentResponse(value: unknown): EventsRecentResponse {
  const response = expectPlainObject(value, 'recent events', 'response must be a JSON object');
  if (response.ok !== true) {
    throw invalidRuntimeResponse('recent events', 'ok must be true');
  }
  if (!Array.isArray(response.events)) {
    throw invalidRuntimeResponse('recent events', 'events must be an array');
  }

  return {
    ok: true,
    events: response.events.map((event, index) => parseCapturedEvent(event, 'recent events', index)),
    stats: parseEventBufferStats(response.stats, 'recent events'),
  };
}

export function parseEventsAggregateResponse(value: unknown): EventsAggregateResponse {
  const response = expectPlainObject(value, 'aggregate events', 'response must be a JSON object');
  if (response.ok !== true) {
    throw invalidRuntimeResponse('aggregate events', 'ok must be true');
  }

  return {
    ok: true,
    summary: parseAggregationSummary(response.summary, 'aggregate events'),
    stats: parseEventBufferStats(response.stats, 'aggregate events'),
  };
}

export function parseEventsClearResponse(value: unknown): EventsClearResponse {
  const response = expectPlainObject(value, 'clear events', 'response must be a JSON object');
  if (response.ok !== true) {
    throw invalidRuntimeResponse('clear events', 'ok must be true');
  }

  return {
    ok: true,
    stats: parseEventBufferStats(response.stats, 'clear events'),
  };
}

export function parseRuntimeObjectResponse(value: unknown, kind: string): Record<string, unknown> {
  const response = expectPlainObject(value, kind, 'response must be a JSON object');
  return Object.fromEntries(Object.entries(response));
}

export function toRuntimeControlPayload(payload: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(payload));
}
