import os from 'node:os';
import type { PlugContext } from '../../core/context.js';
import type { Masker } from './masking.js';
import { DEFAULT_PLUGCORE_SERVICE_VERSION, isPlainObject } from './shared.js';
import type {
  CanonicalLogEvent,
  EventOutcome,
  EventType,
  LogEvent,
  LogLevel,
  OmittedBodyState,
  OmittedRequestBodyState,
  OmittedResponseBodyState,
  ResolvedBodyCapturePolicy,
  RuntimeChannelPolicy,
  SchemaProfile,
  ServiceConfig,
} from './types.js';

const TEXT_CONTENT_TYPES = [
  'application/json',
  'text/',
  'application/xml',
  'application/x-www-form-urlencoded',
];

function isTextContentType(contentType: string | undefined): boolean {
  if (!contentType) {
    return true;
  }

  const lower = contentType.toLowerCase();
  return TEXT_CONTENT_TYPES.some((type) => lower.includes(type));
}

export function truncateStringToBytes(value: string, maxBytes: number): string {
  const buf = Buffer.from(value, 'utf-8');
  if (buf.length <= maxBytes) {
    return value;
  }

  return buf.subarray(0, maxBytes).toString('utf-8') + `... [truncated, ${buf.length} bytes total]`;
}

export function sanitizeHeaders(
  headers: Record<string, string | string[] | undefined>,
  redactHeaders: string[],
): Record<string, string | string[]> {
  const normalized = new Set(redactHeaders.map((header) => header.toLowerCase()));
  const sanitized: Record<string, string | string[]> = {};

  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }

    sanitized[key] = normalized.has(key.toLowerCase()) ? '[REDACTED]' : value;
  }

  return sanitized;
}

export function redactQueryParams(
  query: Record<string, string | string[]>,
  redactKeys: string[],
): Record<string, string | string[]> | undefined {
  if (Object.keys(query).length === 0) {
    return undefined;
  }

  const normalized = new Set(redactKeys.map((key) => key.toLowerCase()));
  const result: Record<string, string | string[]> = {};

  for (const [key, value] of Object.entries(query)) {
    result[key] = normalized.has(key.toLowerCase()) ? '[REDACTED]' : value;
  }

  return result;
}

function redactParsedBody(value: unknown, fieldSet: Set<string>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactParsedBody(item, fieldSet));
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (fieldSet.has(key.toLowerCase())) {
        result[key] = '[REDACTED]';
      } else {
        result[key] = redactParsedBody(entry, fieldSet);
      }
    }
    return result;
  }

  return value;
}

function redactBodyFields(bodyValue: string, redactKeys: string[]): string {
  if (redactKeys.length === 0) {
    return bodyValue;
  }

  try {
    const parsed = JSON.parse(bodyValue);
    const redacted = redactParsedBody(parsed, new Set(redactKeys.map((key) => key.toLowerCase())));
    return JSON.stringify(redacted);
  } catch {
    return bodyValue;
  }
}

export function processBody(
  body: Buffer | null,
  contentType: string | undefined,
  bodyConfig: ResolvedBodyCapturePolicy,
  masker: Masker | null,
  redactBodyFieldsList: string[],
): { value?: string; error?: string } {
  if (!body) {
    return {};
  }

  if (contentType) {
    const lower = contentType.toLowerCase();
    if (bodyConfig.excludeContentTypes.some((excluded) => lower.includes(excluded.toLowerCase()))) {
      return {};
    }
  }

  if (!isTextContentType(contentType)) {
    return { value: `<binary, ${body.length} bytes>` };
  }

  try {
    let result = body.toString('utf-8');
    result = redactBodyFields(result, redactBodyFieldsList);
    if (masker) {
      result = masker.mask(result);
    }
    result = truncateStringToBytes(result, bodyConfig.maxSize);
    return { value: result };
  } catch (error) {
    return {
      value: '<unable to parse>',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function resolveOmittedBodyState(
  state: Map<string, unknown>,
  key: string,
): OmittedBodyState | undefined {
  const omitted = state.get(key);
  if (!omitted || typeof omitted !== 'object' || omitted === null) {
    return undefined;
  }

  const candidate = omitted as Partial<OmittedBodyState>;
  if (candidate.kind !== 'too-large' || typeof candidate.bytes !== 'number' || typeof candidate.maxBytes !== 'number') {
    return undefined;
  }

  return candidate as OmittedBodyState;
}

export function resolveOmittedRequestBody(
  state: Map<string, unknown>,
): OmittedRequestBodyState | undefined {
  return resolveOmittedBodyState(state, '_logging.requestBodyOmitted');
}

export function resolveOmittedResponseBody(
  state: Map<string, unknown>,
): OmittedResponseBodyState | undefined {
  return resolveOmittedBodyState(state, '_logging.responseBodyOmitted');
}

export function formatOmittedRequestBodyMessage(omittedRequestBody: OmittedRequestBodyState): string {
  const limitLabel = omittedRequestBody.source === 'buffer-limit' ? 'buffer limit' : 'capture limit';
  return `<omitted, declared content-length ${omittedRequestBody.bytes} exceeds ${limitLabel} ${omittedRequestBody.maxBytes} bytes>`;
}

export function formatOmittedResponseBodyMessage(omittedResponseBody: OmittedResponseBodyState): string {
  return `<omitted, streamed response body exceeded capture limit ${omittedResponseBody.maxBytes} bytes after ${omittedResponseBody.bytes} bytes>`;
}

export function collectLogEnrichments(
  state: Map<string, unknown>,
  masker: Masker | null,
  prefixes: string[] = ['_log.'],
): Record<string, unknown> | undefined {
  const enrichments: Record<string, unknown> = {};

  for (const [key, value] of state.entries()) {
    for (const prefix of prefixes) {
      if (key.startsWith(prefix)) {
        enrichments[key.slice(prefix.length)] = value;
      }
    }
  }

  if (Object.keys(enrichments).length === 0) {
    return undefined;
  }

  return masker ? masker.maskObject(enrichments) as Record<string, unknown> : enrichments;
}

export function resolveServiceMetadata(config: ServiceConfig | undefined): Record<string, string> {
  return {
    serviceName: config?.name ?? process.env.OTEL_SERVICE_NAME ?? process.env.SERVICE_NAME ?? 'plugcore',
    serviceVersion: config?.version ?? DEFAULT_PLUGCORE_SERVICE_VERSION,
    environment: config?.environment ?? process.env.NODE_ENV ?? 'development',
    hostname: config?.hostname ?? os.hostname(),
  };
}

function toPlugcoreSchema(event: CanonicalLogEvent): LogEvent {
  const flattened: LogEvent = {
    msg: event.message,
    eventType: event.eventType,
    channel: event.channel,
    outcome: event.outcome,
    timestamp: event.timestamp,
    requestId: event.requestId,
    correlationId: event.correlationId,
    method: event.method,
    path: event.path,
    url: event.url,
    clientIp: event.clientIp,
    userAgent: event.userAgent,
    statusCode: event.statusCode,
    durationMs: event.durationMs,
    requestHeaders: event.requestHeaders,
    responseHeaders: event.responseHeaders,
    requestBody: event.requestBody,
    responseBody: event.responseBody,
    query: event.query,
    error: event.error,
    timing: event.timing,
    slow: event.slow,
    ...event.service,
    ...(event.staticFields ?? {}),
    ...(event.enrichments ?? {}),
  };

  if (event.traceId) {
    flattened.traceId = event.traceId;
  }
  if (event.spanId) {
    flattened.spanId = event.spanId;
  }

  return flattened;
}

function toEcsSchema(event: CanonicalLogEvent): LogEvent {
  const flat = toPlugcoreSchema(event);
  const ecs: LogEvent = {
    '@timestamp': event.timestamp,
    message: event.message,
    'log.level': event.level,
    'event.kind': 'event',
    'event.category': ['web'],
    'event.type': [event.eventType],
    'event.outcome': event.outcome,
    'labels.channel': event.channel,
  };

  if (event.traceId) ecs['trace.id'] = event.traceId;
  if (event.spanId) ecs['span.id'] = event.spanId;
  ecs['labels.requestId'] = event.requestId;
  ecs['labels.correlationId'] = event.correlationId;
  ecs['http.request.method'] = event.method;
  ecs['url.path'] = event.path;
  ecs['url.original'] = event.url;
  ecs['client.ip'] = event.clientIp;
  if (event.userAgent) ecs['user_agent.original'] = event.userAgent;
  if (event.statusCode !== undefined) ecs['http.response.status_code'] = event.statusCode;
  if (event.durationMs !== undefined) ecs['event.duration'] = Math.round(event.durationMs * 1_000_000);
  ecs['service.name'] = event.service.serviceName;
  ecs['service.version'] = event.service.serviceVersion;
  ecs['service.environment'] = event.service.environment;
  ecs['host.hostname'] = event.service.hostname;

  if (event.error) {
    ecs['error.type'] = event.error.name;
    ecs['error.message'] = event.error.message;
    ecs['error.stack_trace'] = event.error.stack;
  }

  const mappedKeys = new Set([
    'msg',
    'eventType',
    'channel',
    'outcome',
    'timestamp',
    'requestId',
    'correlationId',
    'traceId',
    'spanId',
    'method',
    'path',
    'url',
    'clientIp',
    'userAgent',
    'statusCode',
    'durationMs',
    'serviceName',
    'serviceVersion',
    'environment',
    'hostname',
    'error',
  ]);

  for (const [key, value] of Object.entries(flat)) {
    if (!mappedKeys.has(key) && value !== undefined) {
      ecs[key] = value;
    }
  }

  return ecs;
}

function toOtelFlatSchema(event: CanonicalLogEvent): LogEvent {
  const flat = toPlugcoreSchema(event);
  const otel: LogEvent = {
    timestamp: event.timestamp,
    body: event.message,
    severity_text: event.level,
    'attributes.event.type': event.eventType,
    'attributes.channel': event.channel,
    'attributes.outcome': event.outcome,
    'attributes.request.id': event.requestId,
    'attributes.correlation.id': event.correlationId,
    'attributes.http.request.method': event.method,
    'attributes.url.path': event.path,
    'attributes.url.full': event.url,
    'attributes.client.address': event.clientIp,
    'resource.service.name': event.service.serviceName,
    'resource.service.version': event.service.serviceVersion,
    'resource.deployment.environment': event.service.environment,
    'resource.host.name': event.service.hostname,
  };

  if (event.userAgent) otel['attributes.user_agent.original'] = event.userAgent;
  if (event.traceId) otel.trace_id = event.traceId;
  if (event.spanId) otel.span_id = event.spanId;
  if (event.statusCode !== undefined) otel['attributes.http.response.status_code'] = event.statusCode;
  if (event.durationMs !== undefined) otel['attributes.http.request.duration_ms'] = event.durationMs;

  if (event.error) {
    otel['attributes.exception.type'] = event.error.name;
    otel['attributes.exception.message'] = event.error.message;
    otel['attributes.exception.stacktrace'] = event.error.stack;
  }

  const mappedKeys = new Set([
    'msg',
    'eventType',
    'channel',
    'outcome',
    'timestamp',
    'requestId',
    'correlationId',
    'traceId',
    'spanId',
    'method',
    'path',
    'url',
    'clientIp',
    'userAgent',
    'statusCode',
    'durationMs',
    'serviceName',
    'serviceVersion',
    'environment',
    'hostname',
    'error',
  ]);

  for (const [key, value] of Object.entries(flat)) {
    if (!mappedKeys.has(key) && value !== undefined) {
      otel[`attributes.${key}`] = value;
    }
  }

  return otel;
}

export function applySchemaProfile(profile: SchemaProfile, event: CanonicalLogEvent): LogEvent {
  switch (profile) {
    case 'ecs':
      return toEcsSchema(event);
    case 'otel-flat':
      return toOtelFlatSchema(event);
    case 'plugcore':
    default:
      return toPlugcoreSchema(event);
  }
}

export function buildBaseEvent(
  ctx: PlugContext,
  policy: RuntimeChannelPolicy,
  channel: CanonicalLogEvent['channel'],
  eventType: EventType,
  message: string,
  outcome: EventOutcome,
  level: LogLevel,
): CanonicalLogEvent {
  return {
    eventType,
    channel,
    outcome,
    message,
    level,
    timestamp: new Date().toISOString(),
    requestId: ctx.request.id,
    correlationId: ctx.request.correlationId,
    traceId: ctx.request.traceId,
    spanId: ctx.request.spanId,
    method: ctx.request.method,
    path: ctx.request.path,
    url: ctx.request.url,
    clientIp: ctx.request.clientIp,
    userAgent: typeof ctx.request.headers['user-agent'] === 'string'
      ? ctx.request.headers['user-agent']
      : Array.isArray(ctx.request.headers['user-agent'])
        ? ctx.request.headers['user-agent'][0]
        : undefined,
    service: resolveServiceMetadata(policy.service),
    staticFields: { ...policy.staticFields },
  };
}

export function buildRequestEventFromContext(
  ctx: PlugContext,
  channel: CanonicalLogEvent['channel'],
  channelPolicy: RuntimeChannelPolicy,
  channelMasker: Masker | null,
  enrichments: Record<string, unknown> | undefined,
): CanonicalLogEvent {
  const event = buildBaseEvent(ctx, channelPolicy, channel, 'http.request', 'incoming request', 'received', channelPolicy.level);
  const query = redactQueryParams(ctx.request.query, channelPolicy.redaction.queryParams);
  if (query) {
    event.query = channelMasker ? channelMasker.maskObject(query) : query;
  }

  if (channelPolicy.capture.request.headers) {
    const headers = sanitizeHeaders(ctx.request.headers, channelPolicy.redaction.headers);
    event.requestHeaders = channelMasker ? channelMasker.maskObject(headers) : headers;
  }

  if (channelPolicy.capture.request.body) {
    const contentType = ctx.request.headers['content-type'] as string | undefined;
    if (ctx.request.body) {
      const result = processBody(
        ctx.request.body,
        contentType,
        channelPolicy.capture.body,
        channelMasker,
        channelPolicy.redaction.bodyFields,
      );
      if (result.value !== undefined) {
        event.requestBody = result.value;
      }
    } else {
      const omittedRequestBody = resolveOmittedRequestBody(ctx.state);
      if (omittedRequestBody) {
        event.requestBody = formatOmittedRequestBodyMessage(omittedRequestBody);
      }
    }
  }

  if (enrichments) {
    event.enrichments = enrichments;
  }

  return event;
}

export function buildResponseEventFromContext(
  ctx: PlugContext,
  channel: CanonicalLogEvent['channel'],
  channelPolicy: RuntimeChannelPolicy,
  channelMasker: Masker | null,
  enrichments: Record<string, unknown> | undefined,
  durationMs: number,
  level: LogLevel,
  slow: boolean,
): CanonicalLogEvent {
  const outcome: EventOutcome = ctx.response.statusCode >= 400 ? 'failure' : 'success';
  const event = buildBaseEvent(ctx, channelPolicy, channel, 'http.response', 'response sent', outcome, level);
  event.statusCode = ctx.response.statusCode;
  event.durationMs = Number(durationMs.toFixed(2));
  event.slow = slow || undefined;

  const query = redactQueryParams(ctx.request.query, channelPolicy.redaction.queryParams);
  if (query) {
    event.query = channelMasker ? channelMasker.maskObject(query) : query;
  }

  if (channelPolicy.capture.response.headers) {
    const headers = sanitizeHeaders(ctx.response.headers, channelPolicy.redaction.headers);
    event.responseHeaders = channelMasker ? channelMasker.maskObject(headers) : headers;
  }

  if (channelPolicy.capture.response.body) {
    const rawContentType = ctx.response.headers['content-type'];
    const contentType = Array.isArray(rawContentType) ? rawContentType[0] : rawContentType;
    if (ctx.response.body) {
      const result = processBody(
        ctx.response.body,
        contentType,
        channelPolicy.capture.body,
        channelMasker,
        channelPolicy.redaction.bodyFields,
      );
      if (result.value !== undefined) {
        event.responseBody = result.value;
      }
    } else {
      const omittedResponseBody = resolveOmittedResponseBody(ctx.state);
      if (omittedResponseBody) {
        event.responseBody = formatOmittedResponseBodyMessage(omittedResponseBody);
      }
    }
  }

  if (enrichments) {
    event.enrichments = enrichments;
  }

  return event;
}

export function buildErrorEventFromContext(
  ctx: PlugContext,
  channel: CanonicalLogEvent['channel'],
  channelPolicy: RuntimeChannelPolicy,
  enrichments: Record<string, unknown> | undefined,
  error: Error,
  durationMs: number,
): CanonicalLogEvent {
  const event = buildBaseEvent(ctx, channelPolicy, channel, 'http.error', 'request error', 'failure', 'error');
  event.durationMs = Number(durationMs.toFixed(2));
  event.statusCode = ctx.response.statusCode;
  event.error = {
    name: error.name,
    message: error.message,
  };
  if (channelPolicy.capture.error.includeStack) {
    event.error.stack = error.stack;
  }
  event.timing = {
    proxyDurationMs: ctx.timing.proxyDuration,
    totalDurationMs: ctx.timing.totalDuration,
    pluginDurations: Object.fromEntries(ctx.timing.pluginDurations),
  };

  if (enrichments) {
    event.enrichments = enrichments;
  }

  return event;
}
