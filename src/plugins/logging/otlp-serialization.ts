import type { CanonicalLogEvent } from '../logging.plugin.js';
import type { ResolvedOtlpOutputConfig } from './otlp-delivery.js';

interface OtlpExportEntry {
  event: CanonicalLogEvent;
}

interface OtlpAttribute {
  key: string;
  value: OtlpAnyValue;
}

interface OtlpAnyValue {
  stringValue?: string;
  boolValue?: boolean;
  intValue?: string;
  doubleValue?: number;
  arrayValue?: {
    values: OtlpAnyValue[];
  };
  kvlistValue?: {
    values: OtlpAttribute[];
  };
}

interface OtlpScope {
  name: string;
  version: string;
}

interface OtlpLogRecord {
  timeUnixNano: string;
  observedTimeUnixNano: string;
  severityNumber: number;
  severityText: string;
  body: OtlpAnyValue;
  attributes: OtlpAttribute[];
  traceId?: string;
  spanId?: string;
}

export interface PreparedOtlpExportEntry {
  resourceAttributes: OtlpAttribute[];
  scope: OtlpScope;
  groupKey: string;
  logRecord: OtlpLogRecord;
}

export const DEFAULT_OTLP_SCOPE_NAME = 'aetheros.logging';
export const DEFAULT_OTLP_SCOPE_VERSION = '4.0.0';
export const MAX_OTLP_ANY_VALUE_DEPTH = 32;

const OTLP_MAX_DEPTH_PLACEHOLDER = '[Truncated: max depth exceeded]';

export function buildOtlpExportRequestPreview(
  output: ResolvedOtlpOutputConfig,
  events: CanonicalLogEvent[],
): Record<string, unknown> {
  return buildOtlpExportRequestFromPreparedEntries(
    events.map((event) => prepareOtlpExportEntry(output, event)),
  );
}

export function toOtlpExportRequest(
  output: ResolvedOtlpOutputConfig,
  entries: OtlpExportEntry[],
): Record<string, unknown> {
  return buildOtlpExportRequestFromPreparedEntries(
    entries.map((entry) => prepareOtlpExportEntry(output, entry.event)),
  );
}

export function prepareOtlpExportEntry(
  output: ResolvedOtlpOutputConfig,
  event: CanonicalLogEvent,
): PreparedOtlpExportEntry {
  const resourceAttributes = buildResourceAttributes(output, event);
  const scope = buildScope(output);

  return {
    resourceAttributes,
    scope,
    groupKey: buildGroupKey(resourceAttributes, scope),
    logRecord: toOtlpLogRecord(event),
  };
}

export function estimatePreparedOtlpExportEntryBytes(entry: PreparedOtlpExportEntry): number {
  return estimateJsonEncodedBytes(buildOtlpExportRequestFromPreparedEntries([entry]));
}

export function buildOtlpExportRequestFromPreparedEntries(
  entries: PreparedOtlpExportEntry[],
): Record<string, unknown> {
  const groups = new Map<string, {
    resourceAttributes: OtlpAttribute[];
    scope: OtlpScope;
    logRecords: OtlpLogRecord[];
  }>();

  for (const entry of entries) {
    const existing = groups.get(entry.groupKey);
    if (existing) {
      existing.logRecords.push(entry.logRecord);
      continue;
    }

    groups.set(entry.groupKey, {
      resourceAttributes: entry.resourceAttributes,
      scope: entry.scope,
      logRecords: [entry.logRecord],
    });
  }

  return {
    resourceLogs: [...groups.values()].map((group) => ({
      resource: {
        attributes: group.resourceAttributes,
      },
      scopeLogs: [
        {
          scope: group.scope,
          logRecords: group.logRecords,
        },
      ],
    })),
  };
}

function buildResourceAttributes(
  output: ResolvedOtlpOutputConfig,
  event: CanonicalLogEvent,
): OtlpAttribute[] {
  return toAttributes({
    'service.name': event.service.serviceName,
    'service.version': event.service.serviceVersion,
    'deployment.environment.name': event.service.environment,
    'host.name': event.service.hostname,
    'telemetry.sdk.name': 'aetheros',
    'telemetry.sdk.language': 'nodejs',
    'telemetry.sdk.version': DEFAULT_OTLP_SCOPE_VERSION,
    ...output.resourceAttributes,
  });
}

function buildScope(output: ResolvedOtlpOutputConfig): OtlpScope {
  return {
    name: output.scopeName,
    version: output.scopeVersion,
  };
}

function buildGroupKey(resourceAttributes: OtlpAttribute[], scope: OtlpScope): string {
  return JSON.stringify({
    resourceAttributes,
    scope,
  });
}

export function toOtlpLogRecord(event: CanonicalLogEvent): OtlpLogRecord {
  const timestampMs = Date.parse(event.timestamp);
  const timeUnixNano = Number.isNaN(timestampMs)
    ? String(Date.now() * 1_000_000)
    : String(timestampMs * 1_000_000);

  const attributes = toAttributes({
    'aetheros.event_type': event.eventType,
    'aetheros.channel': event.channel,
    'aetheros.outcome': event.outcome,
    'aetheros.request_id': event.requestId,
    'aetheros.correlation_id': event.correlationId,
    'http.request.method': event.method,
    'url.path': event.path,
    'url.full': event.url,
    'client.address': event.clientIp,
    'user_agent.original': event.userAgent,
    'http.response.status_code': event.statusCode,
    'http.request.duration_ms': event.durationMs,
    'http.request.header': event.requestHeaders,
    'http.response.header': event.responseHeaders,
    'http.request.body': event.requestBody,
    'http.response.body': event.responseBody,
    'url.query': event.query,
    'exception.type': event.error?.name,
    'exception.message': event.error?.message,
    'exception.stacktrace': event.error?.stack,
    'aetheros.timing': event.timing,
    'aetheros.slow': event.slow,
    'aetheros.enrichments': event.enrichments,
    'aetheros.static_fields': event.staticFields,
  });

  const logRecord: OtlpLogRecord = {
    timeUnixNano,
    observedTimeUnixNano: timeUnixNano,
    severityNumber: toSeverityNumber(event.level),
    severityText: event.level.toUpperCase(),
    body: { stringValue: event.message },
    attributes,
  };

  const traceId = normalizeTraceId(event.traceId);
  const spanId = normalizeSpanId(event.spanId);
  if (traceId) {
    logRecord.traceId = traceId;
  }
  if (spanId) {
    logRecord.spanId = spanId;
  }

  return logRecord;
}

function toSeverityNumber(level: CanonicalLogEvent['level']): number {
  switch (level) {
    case 'debug':
      return 5;
    case 'warn':
      return 13;
    case 'error':
      return 17;
    case 'info':
    default:
      return 9;
  }
}

function toAttributes(values: Record<string, unknown>, depth = 0): OtlpAttribute[] {
  const attributes: OtlpAttribute[] = [];

  for (const [key, value] of Object.entries(values)) {
    const anyValue = toAnyValue(value, depth);
    if (!anyValue) {
      continue;
    }

    attributes.push({ key, value: anyValue });
  }

  return attributes;
}

export function toAnyValue(value: unknown, depth = 0): OtlpAnyValue | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === 'string') {
    return { stringValue: value };
  }

  if (typeof value === 'boolean') {
    return { boolValue: value };
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return { stringValue: String(value) };
    }

    return Number.isInteger(value)
      ? { intValue: String(value) }
      : { doubleValue: value };
  }

  if (Array.isArray(value)) {
    if (depth >= MAX_OTLP_ANY_VALUE_DEPTH) {
      return { stringValue: OTLP_MAX_DEPTH_PLACEHOLDER };
    }

    return {
      arrayValue: {
        values: value
          .map((item) => toAnyValue(item, depth + 1))
          .filter((item): item is OtlpAnyValue => item !== undefined),
      },
    };
  }

  if (typeof value === 'object') {
    if (depth >= MAX_OTLP_ANY_VALUE_DEPTH) {
      return { stringValue: OTLP_MAX_DEPTH_PLACEHOLDER };
    }

    return {
      kvlistValue: {
        values: toAttributes(value as Record<string, unknown>, depth + 1),
      },
    };
  }

  return { stringValue: String(value) };
}

function estimateJsonEncodedBytes(value: unknown): number {
  if (value === null) {
    return 4;
  }

  if (typeof value === 'string') {
    return Buffer.byteLength(JSON.stringify(value));
  }

  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? Buffer.byteLength(String(value))
      : 4;
  }

  if (typeof value === 'boolean') {
    return value ? 4 : 5;
  }

  if (Array.isArray(value)) {
    let bytes = 2;
    for (const [index, item] of value.entries()) {
      if (index > 0) {
        bytes += 1;
      }
      const normalized = item === undefined || typeof item === 'function' || typeof item === 'symbol'
        ? null
        : item;
      bytes += estimateJsonEncodedBytes(normalized);
    }
    return bytes;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value).filter(([, entry]) => (
      entry !== undefined
      && typeof entry !== 'function'
      && typeof entry !== 'symbol'
    ));

    let bytes = 2;
    for (const [index, [key, entry]] of entries.entries()) {
      if (index > 0) {
        bytes += 1;
      }

      bytes += Buffer.byteLength(JSON.stringify(key));
      bytes += 1;
      bytes += estimateJsonEncodedBytes(entry);
    }

    return bytes;
  }

  return Buffer.byteLength(JSON.stringify(String(value)));
}

export function normalizeTraceId(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  return /^[0-9a-f]{32}$/.test(normalized) ? normalized : undefined;
}

export function normalizeSpanId(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  return /^[0-9a-f]{16}$/.test(normalized) ? normalized : undefined;
}
