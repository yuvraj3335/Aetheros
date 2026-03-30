import type { CanonicalLogEvent } from '../logging.plugin.js';
import type { ResolvedOtlpOutputConfig } from './otlp-delivery.js';

interface OtlpExportEntry {
  event: CanonicalLogEvent;
  bytes?: number;
  enqueuedAt?: number;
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

export const DEFAULT_OTLP_SCOPE_NAME = 'plugcore.logging';
export const DEFAULT_OTLP_SCOPE_VERSION = '4.0.0';

export function buildOtlpExportRequestPreview(
  output: ResolvedOtlpOutputConfig,
  events: CanonicalLogEvent[],
): Record<string, unknown> {
  return toOtlpExportRequest(output, events.map((event) => ({
    event,
    bytes: Buffer.byteLength(JSON.stringify(event)),
    enqueuedAt: Date.now(),
  })));
}

export function toOtlpExportRequest(
  output: ResolvedOtlpOutputConfig,
  entries: OtlpExportEntry[],
): Record<string, unknown> {
  const groups = new Map<string, {
    resourceAttributes: OtlpAttribute[];
    scope: { name: string; version: string };
    logRecords: OtlpLogRecord[];
  }>();

  for (const entry of entries) {
    const resourceAttributes = toAttributes({
      'service.name': entry.event.service.serviceName,
      'service.version': entry.event.service.serviceVersion,
      'deployment.environment.name': entry.event.service.environment,
      'host.name': entry.event.service.hostname,
      'telemetry.sdk.name': 'plugcore',
      'telemetry.sdk.language': 'nodejs',
      'telemetry.sdk.version': DEFAULT_OTLP_SCOPE_VERSION,
      ...output.resourceAttributes,
    });

    const scope = {
      name: output.scopeName,
      version: output.scopeVersion,
    };

    const key = JSON.stringify({
      resourceAttributes,
      scope,
    });

    const existing = groups.get(key);
    if (existing) {
      existing.logRecords.push(toOtlpLogRecord(entry.event));
      continue;
    }

    groups.set(key, {
      resourceAttributes,
      scope,
      logRecords: [toOtlpLogRecord(entry.event)],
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

export function toOtlpLogRecord(event: CanonicalLogEvent): OtlpLogRecord {
  const timestampMs = Date.parse(event.timestamp);
  const timeUnixNano = Number.isNaN(timestampMs)
    ? String(Date.now() * 1_000_000)
    : String(timestampMs * 1_000_000);

  const attributes = toAttributes({
    'plugcore.event_type': event.eventType,
    'plugcore.channel': event.channel,
    'plugcore.outcome': event.outcome,
    'plugcore.request_id': event.requestId,
    'plugcore.correlation_id': event.correlationId,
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
    'plugcore.timing': event.timing,
    'plugcore.slow': event.slow,
    'plugcore.enrichments': event.enrichments,
    'plugcore.static_fields': event.staticFields,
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

function toAttributes(values: Record<string, unknown>): OtlpAttribute[] {
  const attributes: OtlpAttribute[] = [];

  for (const [key, value] of Object.entries(values)) {
    const anyValue = toAnyValue(value);
    if (!anyValue) {
      continue;
    }

    attributes.push({ key, value: anyValue });
  }

  return attributes;
}

export function toAnyValue(value: unknown): OtlpAnyValue | undefined {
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
    return {
      arrayValue: {
        values: value
          .map((item) => toAnyValue(item))
          .filter((item): item is OtlpAnyValue => item !== undefined),
      },
    };
  }

  if (typeof value === 'object') {
    return {
      kvlistValue: {
        values: toAttributes(value as Record<string, unknown>),
      },
    };
  }

  return { stringValue: String(value) };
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
