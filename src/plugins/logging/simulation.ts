import pino from 'pino';
import type { PlugContext } from '../../core/context.js';
import { createMasker, type Masker } from './masking.js';
import { resolveHttpOutputs } from './http-delivery.js';
import { buildOtlpExportRequestPreview, resolveOtlpOutputs } from './otlp-delivery.js';
import {
  buildLoggingVendorBatch,
  buildLoggingVendorPayload,
} from './vendor-profiles.js';
import {
  compileLoggingProcessors,
  describeLoggingProcessors,
  type CompiledLoggingProcessor,
} from './processors.js';
import { resolveLoggingSinkConfigs } from './sinks.js';
import { matchesOutputRouting } from './routing.js';
import { resolveReusableLoggingConfig } from './template-resolution.js';
import { cloneTransportAuthConfig, sanitizeHeaderRecord } from './transport-auth.js';
import { cloneTransportTlsConfig } from './transport-security.js';
import {
  readTransportAuthConfig,
  readTransportTlsConfig,
  type CompressionFormat,
  type HttpOutputFormat,
} from './transports.js';
import type {
  InspectorSimulationRequestSnapshot,
  EventRingBuffer,
} from './event-inspector.js';
import {
  applySchemaProfile,
  collectLogEnrichments,
  processBody,
  redactQueryParams,
  resolveServiceMetadata,
  sanitizeHeaders,
  truncateStringToBytes,
} from './event-builder.js';
import {
  cloneOutputRoutingConfig,
  mergeLoggingConfig,
  normalizeConfig,
  validateLoggingConfig,
} from './config-resolution.js';
import { cloneValue, isPlainObject, isStringRecord } from './shared.js';
import type {
  CanonicalLogEvent,
  EventType,
  LoggingConfig,
  LoggingRuntimeChannelName,
  LoggingSimulationPolicyInfo,
  LoggingSimulationRoutingResult,
  LoggingSimulationTarget,
  LoggingSimulationTargetPreview,
  LoggingSimulationSamplePayload,
  LogEvent,
  RuntimeChannelPolicy,
  RuntimePolicy,
} from './types.js';

const SIMULATOR_SAMPLE_TEXT_MAX_BYTES = 64 * 1024;
const SIMULATOR_PREVIEW_MAX_BYTES = 128 * 1024;
const SIMULATOR_MAX_STATE_ENTRIES = 100;
const SIMULATOR_MAX_HEADER_ENTRIES = 64;
const SIMULATOR_PREVIEW_HTTP_URL = 'https://preview.invalid/logs';
const SIMULATOR_PREVIEW_OTLP_URL = 'https://preview.invalid/v1/logs';

function isEventType(value: unknown): value is EventType {
  return value === 'http.request' || value === 'http.response' || value === 'http.error';
}

function isChannel(value: unknown): value is CanonicalLogEvent['channel'] {
  return value === 'http' || value === 'audit';
}

function isOutcome(value: unknown): value is CanonicalLogEvent['outcome'] {
  return value === 'received' || value === 'success' || value === 'failure';
}

function isLogLevel(value: unknown): value is CanonicalLogEvent['level'] {
  return value === 'debug' || value === 'info' || value === 'warn' || value === 'error';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function isStringArrayRecord(value: unknown): value is Record<string, string | string[]> {
  return isPlainObject(value)
    && Object.values(value).every((entry) => typeof entry === 'string' || isStringArray(entry));
}

function isCanonicalLogEvent(value: unknown): value is CanonicalLogEvent {
  return isPlainObject(value)
    && isEventType(value.eventType)
    && isChannel(value.channel)
    && isOutcome(value.outcome)
    && typeof value.message === 'string'
    && isLogLevel(value.level)
    && typeof value.timestamp === 'string'
    && typeof value.requestId === 'string'
    && typeof value.correlationId === 'string'
    && typeof value.method === 'string'
    && typeof value.path === 'string'
    && typeof value.url === 'string'
    && typeof value.clientIp === 'string'
    && isStringRecord(value.service)
    && (value.statusCode === undefined || (typeof value.statusCode === 'number' && Number.isFinite(value.statusCode)))
    && (value.durationMs === undefined || (typeof value.durationMs === 'number' && Number.isFinite(value.durationMs)))
    && (value.query === undefined || isStringArrayRecord(value.query))
    && (value.requestHeaders === undefined || isStringArrayRecord(value.requestHeaders))
    && (value.responseHeaders === undefined || isStringArrayRecord(value.responseHeaders))
    && (value.requestBody === undefined || typeof value.requestBody === 'string')
    && (value.responseBody === undefined || typeof value.responseBody === 'string')
    && (
      value.error === undefined
      || (
        isPlainObject(value.error)
        && typeof value.error.name === 'string'
        && typeof value.error.message === 'string'
        && (value.error.stack === undefined || typeof value.error.stack === 'string')
      )
    )
    && (
      value.timing === undefined
      || (
        isPlainObject(value.timing)
        && typeof value.timing.proxyDurationMs === 'number'
        && Number.isFinite(value.timing.proxyDurationMs)
        && typeof value.timing.totalDurationMs === 'number'
        && Number.isFinite(value.timing.totalDurationMs)
        && isPlainObject(value.timing.pluginDurations)
        && Object.values(value.timing.pluginDurations).every(
          (duration) => typeof duration === 'number' && Number.isFinite(duration),
        )
      )
    )
    && (value.enrichments === undefined || isPlainObject(value.enrichments))
    && (value.staticFields === undefined || isPlainObject(value.staticFields));
}

function readSnapshotBaseEventInfo(snapshot: InspectorSimulationRequestSnapshot): {
  eventType: EventType;
  channel: CanonicalLogEvent['channel'];
  statusCode?: number;
} {
  const baseEvent = isPlainObject(snapshot.baseEvent) ? snapshot.baseEvent : {};
  return {
    eventType: isEventType(baseEvent.eventType) ? baseEvent.eventType : 'http.response',
    channel: isChannel(baseEvent.channel) ? baseEvent.channel : 'http',
    ...(typeof baseEvent.statusCode === 'number' && Number.isFinite(baseEvent.statusCode)
      ? { statusCode: baseEvent.statusCode }
      : {}),
  };
}

function readSimulationTarget(value: unknown): LoggingSimulationTarget | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (!isPlainObject(value)) {
    throw new Error('Simulation target must be a JSON object when provided');
  }

  if (value.kind !== 'output' && value.kind !== 'template') {
    throw new Error('Simulation target.kind must be "output" or "template" when provided');
  }

  if (value.transport !== 'http' && value.transport !== 'otlp' && value.transport !== 'sink') {
    throw new Error('Simulation target.transport must be "http", "otlp", or "sink" when provided');
  }

  return {
    kind: value.kind,
    transport: value.transport,
    ...(typeof value.id === 'string' ? { id: value.id } : {}),
    ...(typeof value.name === 'string' ? { name: value.name } : {}),
    ...(typeof value.sinkType === 'string' ? { sinkType: value.sinkType } : {}),
  };
}

export function buildLoggingSimulatorState() {
  return {
    supportedSources: ['recent', 'sample'],
    supportedTargets: ['output', 'template'],
    supportedTransports: ['http', 'otlp', 'sink'],
    sinkTemplatePreview: {
      supportedTypes: ['buffered-http'],
    },
    limits: {
      maxTextBytes: SIMULATOR_SAMPLE_TEXT_MAX_BYTES,
      maxPreviewBytes: SIMULATOR_PREVIEW_MAX_BYTES,
      maxStateEntries: SIMULATOR_MAX_STATE_ENTRIES,
      maxHeaderEntries: SIMULATOR_MAX_HEADER_ENTRIES,
    },
  };
}

function buildSimulationStateSnapshot(
  state: Map<string, unknown>,
  masker: Masker | null,
): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {};
  let count = 0;

  for (const [key, value] of state.entries()) {
    if (count >= SIMULATOR_MAX_STATE_ENTRIES) {
      snapshot._simulationStateTruncated = true;
      break;
    }

    snapshot[key] = sanitizeSimulationValue(value, masker);
    count += 1;
  }

  return snapshot;
}

function sanitizeSimulationValue(
  value: unknown,
  masker: Masker | null,
  activeStack = new WeakSet<object>(),
): unknown {
  if (Buffer.isBuffer(value)) {
    const text = truncateStringToBytes(value.toString('utf-8'), SIMULATOR_SAMPLE_TEXT_MAX_BYTES);
    return masker ? masker.mask(text) : text;
  }

  if (Array.isArray(value)) {
    if (activeStack.has(value)) {
      return '[Circular]';
    }

    activeStack.add(value);
    try {
      return value.map((entry) => sanitizeSimulationValue(entry, masker, activeStack));
    } finally {
      activeStack.delete(value);
    }
  }

  if (isPlainObject(value)) {
    if (activeStack.has(value)) {
      return '[Circular]';
    }

    activeStack.add(value);
    try {
      const cloned = Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, sanitizeSimulationValue(entry, null, activeStack)]),
      );
      return masker ? masker.maskObject(cloned as Record<string, unknown>) : cloned;
    } finally {
      activeStack.delete(value);
    }
  }

  if (typeof value === 'string') {
    const text = truncateStringToBytes(value, SIMULATOR_SAMPLE_TEXT_MAX_BYTES);
    return masker ? masker.mask(text) : text;
  }

  return value;
}

function normalizeSimulationHeaders(
  headers: Record<string, string | string[]>,
): Record<string, string | string[]> {
  const entries = Object.entries(headers).slice(0, SIMULATOR_MAX_HEADER_ENTRIES);
  return Object.fromEntries(entries.map(([key, value]) => [key, cloneValue(value)]));
}

export function buildSimulationSnapshot(
  ctx: PlugContext,
  event: CanonicalLogEvent,
  policy: RuntimeChannelPolicy,
  masker: Masker | null,
): InspectorSimulationRequestSnapshot {
  const requestHeaders = sanitizeHeaders(ctx.request.headers, policy.redaction.headers);
  const responseHeaders = sanitizeHeaders(ctx.response.headers, policy.redaction.headers);
  const query = redactQueryParams(ctx.request.query, policy.redaction.queryParams) ?? {};

  return {
    baseEvent: Object.fromEntries(Object.entries(cloneValue(event))),
    request: {
      id: ctx.request.id,
      correlationId: ctx.request.correlationId,
      traceId: ctx.request.traceId,
      spanId: ctx.request.spanId,
      method: ctx.request.method,
      url: ctx.request.url,
      path: ctx.request.path,
      query: cloneValue(masker ? masker.maskObject(query) as Record<string, string | string[]> : query),
      headers: normalizeSimulationHeaders(masker ? masker.maskObject(requestHeaders) as Record<string, string | string[]> : requestHeaders),
      clientIp: ctx.request.clientIp,
      body: typeof event.requestBody === 'string' ? event.requestBody : undefined,
    },
    response: {
      statusCode: ctx.response.statusCode,
      headers: normalizeSimulationHeaders(masker ? masker.maskObject(responseHeaders) as Record<string, string | string[]> : responseHeaders),
      body: typeof event.responseBody === 'string' ? event.responseBody : undefined,
    },
    state: buildSimulationStateSnapshot(ctx.state, masker),
    timing: {
      proxyDurationMs: ctx.timing.proxyDuration,
      totalDurationMs: ctx.timing.totalDuration,
      pluginDurations: Object.fromEntries(ctx.timing.pluginDurations),
    },
  };
}

function createSimulationContext(snapshot: InspectorSimulationRequestSnapshot): PlugContext {
  return {
    request: {
      id: snapshot.request.id,
      correlationId: snapshot.request.correlationId,
      traceId: snapshot.request.traceId,
      spanId: snapshot.request.spanId,
      method: snapshot.request.method,
      url: snapshot.request.url,
      path: snapshot.request.path,
      query: cloneValue(snapshot.request.query),
      headers: cloneValue(snapshot.request.headers),
      clientIp: snapshot.request.clientIp,
      body: snapshot.request.body ? Buffer.from(snapshot.request.body, 'utf-8') : null,
      startTime: process.hrtime.bigint(),
      timestamp: Date.now(),
    },
    response: {
      statusCode: snapshot.response.statusCode,
      headers: cloneValue(snapshot.response.headers),
      body: snapshot.response.body ? Buffer.from(snapshot.response.body, 'utf-8') : null,
      sent: false,
    },
    state: new Map(Object.entries(cloneValue(snapshot.state))),
    targetUrl: undefined,
    skipProxy: false,
    error: null,
    logger: pino({ level: 'silent' }),
    timing: {
      pluginDurations: new Map(Object.entries(snapshot.timing.pluginDurations)),
      pluginErrors: new Set(),
      proxyDuration: snapshot.timing.proxyDurationMs,
      totalDuration: snapshot.timing.totalDurationMs,
      requestBytes: snapshot.request.body ? Buffer.byteLength(snapshot.request.body) : 0,
      responseBytes: snapshot.response.body ? Buffer.byteLength(snapshot.response.body) : 0,
    },
    raw: {
      req: {} as PlugContext['raw']['req'],
      res: {} as PlugContext['raw']['res'],
    },
  };
}

function buildPreviewEventFromSnapshot(
  snapshot: InspectorSimulationRequestSnapshot,
  policy: RuntimeChannelPolicy,
  masker: Masker | null,
  channel: CanonicalLogEvent['channel'],
  applyPrivacy = true,
): CanonicalLogEvent {
  const event = cloneValue(snapshot.baseEvent);
  if (!isCanonicalLogEvent(event)) {
    throw new Error('Simulation snapshot baseEvent is invalid');
  }

  event.channel = channel;
  event.service = resolveServiceMetadata(policy.service);
  event.staticFields = { ...policy.staticFields };
  const privacyMasker = applyPrivacy ? masker : null;
  const requestQuery = cloneValue(snapshot.request.query);
  const requestHeaders = normalizeSimulationHeaders(cloneValue(snapshot.request.headers));
  const responseHeaders = normalizeSimulationHeaders(cloneValue(snapshot.response.headers));
  const capturedEnrichments = isPlainObject(event.enrichments)
    ? cloneValue(event.enrichments) as Record<string, unknown>
    : {};
  const stateEnrichments = collectLogEnrichments(
    new Map(Object.entries(snapshot.state)),
    privacyMasker,
    channel === 'audit' ? ['_log.', '_audit.'] : ['_log.'],
  );

  const enrichments = {
    ...capturedEnrichments,
    ...stateEnrichments,
  };
  if (Object.keys(enrichments).length > 0) {
    event.enrichments = enrichments;
  } else {
    delete event.enrichments;
  }

  stripPreviewEventToRuntimeShape(event);

  if (event.eventType !== 'http.error') {
    const query = applyPrivacy
      ? redactQueryParams(requestQuery, policy.redaction.queryParams)
      : (Object.keys(requestQuery).length > 0 ? requestQuery : undefined);
    if (query) {
      event.query = privacyMasker ? privacyMasker.maskObject(query) : query;
    } else {
      delete event.query;
    }
  }

  if (event.eventType === 'http.request') {
    if (!policy.capture.request.headers) {
      delete event.requestHeaders;
    } else {
      const sanitizedRequestHeaders = applyPrivacy
        ? sanitizeHeaders(requestHeaders, policy.redaction.headers)
        : requestHeaders;
      event.requestHeaders = privacyMasker
        ? privacyMasker.maskObject(sanitizedRequestHeaders)
        : sanitizedRequestHeaders;
    }
    if (!policy.capture.request.body) {
      delete event.requestBody;
    } else if (snapshot.request.body !== undefined) {
      if (applyPrivacy) {
        const processed = processBody(
          Buffer.from(snapshot.request.body, 'utf-8'),
          typeof requestHeaders['content-type'] === 'string'
            ? requestHeaders['content-type']
            : Array.isArray(requestHeaders['content-type'])
              ? requestHeaders['content-type'][0]
              : undefined,
          policy.capture.body,
          privacyMasker,
          policy.redaction.bodyFields,
        );
        event.requestBody = processed.value;
      } else {
        event.requestBody = snapshot.request.body;
      }
    }
  }

  if (event.eventType === 'http.response') {
    if (!policy.capture.response.headers) {
      delete event.responseHeaders;
    } else {
      const sanitizedResponseHeaders = applyPrivacy
        ? sanitizeHeaders(responseHeaders, policy.redaction.headers)
        : responseHeaders;
      event.responseHeaders = privacyMasker
        ? privacyMasker.maskObject(sanitizedResponseHeaders)
        : sanitizedResponseHeaders;
    }
    if (!policy.capture.response.body) {
      delete event.responseBody;
    } else if (snapshot.response.body !== undefined) {
      if (applyPrivacy) {
        const rawContentType = responseHeaders['content-type'];
        const processed = processBody(
          Buffer.from(snapshot.response.body, 'utf-8'),
          typeof rawContentType === 'string'
            ? rawContentType
            : Array.isArray(rawContentType)
              ? rawContentType[0]
              : undefined,
          policy.capture.body,
          privacyMasker,
          policy.redaction.bodyFields,
        );
        event.responseBody = processed.value;
      } else {
        event.responseBody = snapshot.response.body;
      }
    }
  }

  if (event.eventType === 'http.error' && event.error && !policy.capture.error.includeStack) {
    delete event.error.stack;
  }

  if (!event.enrichments || Object.keys(event.enrichments).length === 0) {
    delete event.enrichments;
  }

  return event;
}

function stripPreviewEventToRuntimeShape(event: CanonicalLogEvent): void {
  switch (event.eventType) {
    case 'http.request':
      delete event.statusCode;
      delete event.durationMs;
      delete event.responseHeaders;
      delete event.responseBody;
      delete event.error;
      delete event.timing;
      delete event.slow;
      break;
    case 'http.response':
      delete event.requestHeaders;
      delete event.requestBody;
      delete event.error;
      delete event.timing;
      break;
    case 'http.error':
      delete event.query;
      delete event.requestHeaders;
      delete event.requestBody;
      delete event.responseHeaders;
      delete event.responseBody;
      delete event.slow;
      break;
  }
}

function assertSimulationTextLimit(value: string | undefined, label: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const bytes = Buffer.byteLength(value, 'utf-8');
  if (bytes > SIMULATOR_SAMPLE_TEXT_MAX_BYTES) {
    throw new Error(`${label} exceeds the ${SIMULATOR_SAMPLE_TEXT_MAX_BYTES}-byte simulator limit`);
  }

  return value;
}

function resolveSimulationUrlAndPath(
  rawUrl: string | undefined,
  rawPath: string | undefined,
  query: Record<string, string | string[]> | undefined,
): { url: string; path: string; query: Record<string, string | string[]> } {
  const normalizedQuery = normalizeSimulationQueryInput(query);
  const fallbackPath = rawPath && rawPath.trim().length > 0 ? rawPath.trim() : '/simulation';
  const normalizedUrl = rawUrl && rawUrl.trim().length > 0
    ? rawUrl.trim()
    : buildSimulationUrlFromParts(fallbackPath, normalizedQuery);

  let path = fallbackPath;
  let resolvedQuery = normalizedQuery;

  try {
    const parsed = new URL(normalizedUrl, 'http://aetheros.local');
    path = parsed.pathname || fallbackPath;
    if (query === undefined) {
      resolvedQuery = Object.fromEntries(
        Array.from(parsed.searchParams.keys()).map((key) => {
          const values = parsed.searchParams.getAll(key);
          return [key, values.length > 1 ? values : values[0] ?? ''];
        }),
      );
    }
  } catch {
    // Fall back to the explicit path/query inputs when the URL preview is not parseable.
  }

  return {
    url: normalizedUrl,
    path,
    query: resolvedQuery,
  };
}

function buildSimulationUrlFromParts(
  path: string,
  query: Record<string, string | string[]>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      value.forEach((entry) => searchParams.append(key, entry));
    } else {
      searchParams.set(key, value);
    }
  }

  const search = searchParams.toString();
  return search.length > 0 ? `${normalizedPath}?${search}` : normalizedPath;
}

function normalizeSimulationQueryInput(
  query: Record<string, string | string[]> | undefined,
): Record<string, string | string[]> {
  if (!query) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(query).map(([key, value]) => [
      key,
      Array.isArray(value)
        ? value.map((entry) => assertSimulationTextLimit(String(entry), `sample.request.query.${key}`) ?? '')
        : assertSimulationTextLimit(String(value), `sample.request.query.${key}`) ?? '',
    ]),
  );
}

function normalizeSimulationHeaderInput(
  headers: Record<string, string> | undefined,
): Record<string, string | string[]> {
  if (!headers) {
    return {};
  }

  const entries = Object.entries(headers);
  if (entries.length > SIMULATOR_MAX_HEADER_ENTRIES) {
    throw new Error(`sample.headers exceeds the ${SIMULATOR_MAX_HEADER_ENTRIES}-header simulator limit`);
  }

  return Object.fromEntries(
    entries.map(([key, value]) => [key.toLowerCase(), assertSimulationTextLimit(value, `sample.headers.${key}`) ?? '']),
  );
}

function normalizeSimulationStateValue(value: unknown, label: string): unknown {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    return assertSimulationTextLimit(value, label);
  }

  if (Array.isArray(value)) {
    return value.map((entry, index) => normalizeSimulationStateValue(entry, `${label}[${index}]`));
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, normalizeSimulationStateValue(entry, `${label}.${key}`)]),
    );
  }

  return assertSimulationTextLimit(String(value), label);
}

function normalizeSimulationStateInput(
  state: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!state) {
    return {};
  }

  const entries = Object.entries(state);
  if (entries.length > SIMULATOR_MAX_STATE_ENTRIES) {
    throw new Error(`sample.state exceeds the ${SIMULATOR_MAX_STATE_ENTRIES}-entry simulator limit`);
  }

  return Object.fromEntries(
    entries.map(([key, value]) => [key, normalizeSimulationStateValue(value, `sample.state.${key}`)]),
  );
}

function normalizeSimulationSample(
  sample: LoggingSimulationSamplePayload,
  policy: RuntimeChannelPolicy,
): InspectorSimulationRequestSnapshot {
  const eventType = sample.eventType ?? 'http.response';
  const channel = sample.channel === 'audit' ? 'audit' : 'http';
  const method = (sample.request?.method ?? 'GET').toUpperCase();
  const requestId = sample.request?.id ?? 'simulation-request';
  const correlationId = sample.request?.correlationId ?? requestId;
  const requestUrlInfo = resolveSimulationUrlAndPath(sample.request?.url, sample.request?.path, sample.request?.query);
  const requestHeaders = normalizeSimulationHeaderInput(sample.request?.headers);
  const responseHeaders = normalizeSimulationHeaderInput(sample.response?.headers);
  const statusCode = eventType === 'http.request'
    ? undefined
    : sample.response?.statusCode ?? (eventType === 'http.error' ? 500 : 200);
  const outcome = sample.outcome
    ?? (eventType === 'http.request'
      ? 'received'
      : eventType === 'http.error'
        ? 'failure'
      : (statusCode ?? 200) >= 400
        ? 'failure'
        : 'success');
  const level = sample.level
    ?? (eventType === 'http.error'
      ? 'error'
      : (statusCode ?? 200) >= 500
        ? 'error'
        : (statusCode ?? 200) >= 400
          ? 'warn'
          : policy.level);
  const message = sample.message
    ?? (eventType === 'http.request'
      ? 'incoming request'
      : eventType === 'http.error'
        ? 'request error'
        : 'response sent');
  const state = normalizeSimulationStateInput(sample.state);
  const enrichments = collectLogEnrichments(
    new Map(Object.entries(state)),
    null,
    channel === 'audit' ? ['_log.', '_audit.'] : ['_log.'],
  );

  const baseEvent: CanonicalLogEvent = {
    eventType,
    channel,
    outcome,
    message,
    level,
    timestamp: sample.timestamp ?? new Date().toISOString(),
    requestId,
    correlationId,
    traceId: sample.request?.traceId,
    spanId: sample.request?.spanId,
    method,
    path: requestUrlInfo.path,
    url: requestUrlInfo.url,
    clientIp: sample.request?.clientIp ?? '127.0.0.1',
    userAgent: typeof requestHeaders['user-agent'] === 'string'
      ? requestHeaders['user-agent']
      : Array.isArray(requestHeaders['user-agent'])
        ? requestHeaders['user-agent'][0]
        : undefined,
    statusCode,
    durationMs: eventType === 'http.request'
      ? undefined
      : sample.timing?.totalDurationMs ?? sample.timing?.proxyDurationMs ?? 12.5,
    query: eventType === 'http.error'
      ? undefined
      : requestUrlInfo.query,
    requestHeaders: eventType === 'http.request' && Object.keys(requestHeaders).length > 0
      ? requestHeaders
      : undefined,
    responseHeaders: eventType === 'http.response' && Object.keys(responseHeaders).length > 0
      ? responseHeaders
      : undefined,
    requestBody: eventType === 'http.request'
      ? assertSimulationTextLimit(sample.request?.body, 'sample.request.body')
      : undefined,
    responseBody: eventType === 'http.response'
      ? assertSimulationTextLimit(sample.response?.body, 'sample.response.body')
      : undefined,
    service: resolveServiceMetadata(policy.service),
    staticFields: { ...policy.staticFields },
    error: eventType === 'http.error'
      ? {
        name: sample.error?.name ?? 'SimulationError',
        message: sample.error?.message ?? 'Simulated request failure',
        stack: assertSimulationTextLimit(sample.error?.stack, 'sample.error.stack'),
      }
      : undefined,
    timing: eventType === 'http.error'
      ? {
        proxyDurationMs: sample.timing?.proxyDurationMs ?? 0,
        totalDurationMs: sample.timing?.totalDurationMs ?? sample.timing?.proxyDurationMs ?? 0,
        pluginDurations: cloneValue(sample.timing?.pluginDurations ?? {}),
      }
      : undefined,
    enrichments,
  };

  return {
    baseEvent: Object.fromEntries(Object.entries(baseEvent)),
    request: {
      id: requestId,
      correlationId,
      traceId: sample.request?.traceId,
      spanId: sample.request?.spanId,
      method,
      url: requestUrlInfo.url,
      path: requestUrlInfo.path,
      query: requestUrlInfo.query,
      headers: requestHeaders,
      clientIp: sample.request?.clientIp ?? '127.0.0.1',
      body: assertSimulationTextLimit(sample.request?.body, 'sample.request.body'),
    },
    response: {
      statusCode: statusCode ?? 200,
      headers: responseHeaders,
      body: eventType === 'http.request'
        ? undefined
        : assertSimulationTextLimit(sample.response?.body, 'sample.response.body'),
    },
    state,
    timing: {
      proxyDurationMs: sample.timing?.proxyDurationMs ?? 0,
      totalDurationMs: sample.timing?.totalDurationMs ?? sample.timing?.proxyDurationMs ?? 0,
      pluginDurations: cloneValue(sample.timing?.pluginDurations ?? {}),
    },
  };
}

function buildSimulationPolicyInfo(
  channelPolicy: RuntimeChannelPolicy,
  processors: CompiledLoggingProcessor[],
): LoggingSimulationPolicyInfo {
  return {
    schemaProfile: channelPolicy.schemaProfile,
    enrichmentProfiles: [...channelPolicy.enrichmentProfiles],
    processorTemplates: [...channelPolicy.processorTemplates],
    processors: describeLoggingProcessors(processors),
    privacy: {
      redaction: {
        profile: channelPolicy.redaction.profile,
        template: channelPolicy.redaction.template,
        headers: [...channelPolicy.redaction.headers],
        queryParams: [...channelPolicy.redaction.queryParams],
        bodyFields: [...channelPolicy.redaction.bodyFields],
      },
      masking: channelPolicy.redaction.masking
        ? {
          enabled: channelPolicy.redaction.masking.enabled !== false,
          template: channelPolicy.redaction.maskingTemplate,
          builtinPatterns: channelPolicy.redaction.masking.builtinPatterns
            ? cloneValue(channelPolicy.redaction.masking.builtinPatterns)
            : [],
          customPatterns: channelPolicy.redaction.masking.customPatterns
            ? channelPolicy.redaction.masking.customPatterns.map((pattern) => pattern.name)
            : [],
          maskFields: channelPolicy.redaction.masking.maskFields
            ? [...channelPolicy.redaction.masking.maskFields]
            : [],
          replacement: channelPolicy.redaction.masking.replacement ?? '[MASKED]',
        }
        : {
          enabled: false,
          template: channelPolicy.redaction.maskingTemplate,
          builtinPatterns: [],
          customPatterns: [],
          maskFields: [],
          replacement: '[MASKED]',
        },
    },
  };
}

function buildConfiguredRoutingResults(
  channelPolicy: RuntimeChannelPolicy,
  event: CanonicalLogEvent,
): LoggingSimulationRoutingResult[] {
  const httpResults = resolveHttpOutputs(channelPolicy.outputs.http)
    .filter((output) => output.enabled)
    .map((output) => ({
      kind: 'output' as const,
      transport: 'http' as const,
      id: output.id,
      label: output.id,
      matched: matchesOutputRouting(output.routing, event),
      profile: output.profile,
      template: output.template,
      defaultsApplied: output.defaultsApplied,
      routing: cloneOutputRoutingConfig(output.routing),
    }));

  const otlpResults = resolveOtlpOutputs(channelPolicy.outputs.otlp)
    .filter((output) => output.enabled)
    .map((output) => ({
      kind: 'output' as const,
      transport: 'otlp' as const,
      id: output.id,
      label: output.id,
      matched: matchesOutputRouting(output.routing, event),
      template: output.template,
      defaultsApplied: output.defaultsApplied,
      routing: cloneOutputRoutingConfig(output.routing),
    }));

  const sinkResults = resolveLoggingSinkConfigs(channelPolicy.outputs.sinks)
    .filter((sink) => sink.enabled)
    .map((sink) => ({
      kind: 'output' as const,
      transport: 'sink' as const,
      id: sink.id,
      label: sink.id,
      matched: matchesOutputRouting(sink.routing, event),
      profile: sink.profile,
      template: sink.template,
      defaultsApplied: sink.defaultsApplied,
      sinkType: sink.type,
      routing: cloneOutputRoutingConfig(sink.routing),
    }));

  return [...httpResults, ...otlpResults, ...sinkResults];
}

function buildHttpPreview(
  id: string,
  output: ReturnType<typeof resolveHttpOutputs>[number],
  canonical: CanonicalLogEvent,
  shaped: LogEvent,
  result: LoggingSimulationRoutingResult,
): LoggingSimulationTargetPreview {
  const payload = buildLoggingVendorPayload(output.profile, {
    sinkId: output.id,
    event: {
      shaped,
      canonical,
    },
    config: { ...output.profileConfig },
  });
  const batch = buildLoggingVendorBatch(output.profile, {
    sinkId: output.id,
    payloads: [payload],
    config: { ...output.profileConfig },
    format: output.format,
  });
  const truncated = Buffer.byteLength(batch.body, 'utf-8') > SIMULATOR_PREVIEW_MAX_BYTES;

  return {
    ...result,
    id,
    request: {
      headers: sanitizeHeaderRecord({
        ...output.headers,
        'content-type': batch.contentType,
        ...(output.compression === 'gzip' ? { 'content-encoding': 'gzip' } : {}),
      }) ?? {},
      contentType: batch.contentType,
      compression: output.compression,
      body: truncated ? truncateStringToBytes(batch.body, SIMULATOR_PREVIEW_MAX_BYTES) : batch.body,
      truncated,
    },
  };
}

function buildOtlpPreview(
  id: string,
  output: ReturnType<typeof resolveOtlpOutputs>[number],
  canonical: CanonicalLogEvent,
  result: LoggingSimulationRoutingResult,
): LoggingSimulationTargetPreview {
  const request = buildOtlpExportRequestPreview(output, [canonical]);
  const rawBody = JSON.stringify(request, null, 2);
  const truncated = Buffer.byteLength(rawBody, 'utf-8') > SIMULATOR_PREVIEW_MAX_BYTES;

  return {
    ...result,
    id,
    request: {
      headers: sanitizeHeaderRecord({
        ...output.headers,
        'content-type': 'application/json',
        ...(output.compression === 'gzip' ? { 'content-encoding': 'gzip' } : {}),
      }) ?? {},
      contentType: 'application/json',
      compression: output.compression,
      body: truncated ? truncateStringToBytes(rawBody, SIMULATOR_PREVIEW_MAX_BYTES) : rawBody,
      truncated,
    },
  };
}

function resolveBufferedSinkAsHttpOutput(
  sinkConfig: ReturnType<typeof resolveLoggingSinkConfigs>[number],
): ReturnType<typeof resolveHttpOutputs>[number] {
  if (sinkConfig.type !== 'buffered-http') {
    throw new Error(`Sink "${sinkConfig.id}" is not previewable because type "${sinkConfig.type}" is not supported`);
  }

  const config = sinkConfig.config;
  return resolveHttpOutputs([{
    id: sinkConfig.id,
    enabled: sinkConfig.enabled,
    profile: sinkConfig.profile,
    template: sinkConfig.template,
    routing: cloneOutputRoutingConfig(sinkConfig.routing),
    url: typeof config.url === 'string' && config.url.trim().length > 0 ? config.url : SIMULATOR_PREVIEW_HTTP_URL,
    allowInternalTargets: typeof config.allowInternalTargets === 'boolean' ? config.allowInternalTargets : undefined,
    format: config.format as HttpOutputFormat | undefined,
    headers: isStringRecord(config.headers) ? { ...config.headers } : undefined,
    auth: cloneTransportAuthConfig(readTransportAuthConfig(config.auth)),
    tls: cloneTransportTlsConfig(readTransportTlsConfig(config.tls)),
    profileConfig: isPlainObject(config.profileConfig) ? cloneValue(config.profileConfig) : undefined,
    timeoutMs: typeof config.timeoutMs === 'number' ? config.timeoutMs : undefined,
    compression: config.compression as CompressionFormat | undefined,
    __resolvedFrom: {
      template: sinkConfig.template,
      defaultsApplied: sinkConfig.defaultsApplied,
    },
  }])[0];
}

function buildTargetPreview(
  target: LoggingSimulationTarget | undefined,
  channelPolicy: RuntimeChannelPolicy,
  config: LoggingConfig,
  event: CanonicalLogEvent,
  shaped: LogEvent,
): LoggingSimulationTargetPreview | null {
  if (!target) {
    return null;
  }

  if (target.kind === 'output') {
    if (!target.id || typeof target.id !== 'string') {
      throw new Error('Simulation target.id is required when target.kind is "output"');
    }

    if (target.transport === 'http') {
      const output = resolveHttpOutputs(channelPolicy.outputs.http)
        .find((candidate) => candidate.enabled && candidate.id === target.id);
      if (!output) {
        throw new Error(`No HTTP output matched "${target.id}" on the simulated channel`);
      }

      return buildHttpPreview(target.id, output, event, shaped, {
        kind: 'output',
        transport: 'http',
        id: output.id,
        label: output.id,
        matched: matchesOutputRouting(output.routing, event),
        profile: output.profile,
        template: output.template,
        defaultsApplied: output.defaultsApplied,
        routing: cloneOutputRoutingConfig(output.routing),
      });
    }

    if (target.transport === 'otlp') {
      const output = resolveOtlpOutputs(channelPolicy.outputs.otlp)
        .find((candidate) => candidate.enabled && candidate.id === target.id);
      if (!output) {
        throw new Error(`No OTLP output matched "${target.id}" on the simulated channel`);
      }

      return buildOtlpPreview(target.id, output, event, {
        kind: 'output',
        transport: 'otlp',
        id: output.id,
        label: output.id,
        matched: matchesOutputRouting(output.routing, event),
        template: output.template,
        defaultsApplied: output.defaultsApplied,
        routing: cloneOutputRoutingConfig(output.routing),
      });
    }

    const sinkConfig = resolveLoggingSinkConfigs(channelPolicy.outputs.sinks)
      .find((candidate) => candidate.enabled && candidate.id === target.id);
    if (!sinkConfig) {
      throw new Error(`No sink output matched "${target.id}" on the simulated channel`);
    }

    return buildHttpPreview(target.id, resolveBufferedSinkAsHttpOutput(sinkConfig), event, shaped, {
      kind: 'output',
      transport: 'sink',
      id: sinkConfig.id,
      label: sinkConfig.id,
      matched: matchesOutputRouting(sinkConfig.routing, event),
      profile: sinkConfig.profile,
      template: sinkConfig.template,
      defaultsApplied: sinkConfig.defaultsApplied,
      sinkType: sinkConfig.type,
      routing: cloneOutputRoutingConfig(sinkConfig.routing),
    });
  }

  if (!target.name || typeof target.name !== 'string') {
    throw new Error('Simulation target.name is required when target.kind is "template"');
  }

  if (target.transport === 'http') {
    if (!config.templates?.outputs?.http?.[target.name]) {
      throw new Error(`No HTTP output template matched "${target.name}"`);
    }

    const resolved = resolveReusableLoggingConfig({
      outputs: {
        http: [{
          id: `template:${target.name}`,
          template: target.name,
          url: SIMULATOR_PREVIEW_HTTP_URL,
        }],
      },
      remoteDefaults: config.remoteDefaults,
      templates: config.templates,
    }, 'logging.simulation');
    const output = resolveHttpOutputs(resolved.outputs?.http)[0];

    return buildHttpPreview(target.name, output, event, shaped, {
      kind: 'template',
      transport: 'http',
      id: target.name,
      label: target.name,
      matched: matchesOutputRouting(output.routing, event),
      profile: output.profile,
      template: target.name,
      defaultsApplied: output.defaultsApplied,
      routing: cloneOutputRoutingConfig(output.routing),
    });
  }

  if (target.transport === 'otlp') {
    if (!config.templates?.outputs?.otlp?.[target.name]) {
      throw new Error(`No OTLP output template matched "${target.name}"`);
    }

    const resolved = resolveReusableLoggingConfig({
      outputs: {
        otlp: [{
          id: `template:${target.name}`,
          template: target.name,
          url: SIMULATOR_PREVIEW_OTLP_URL,
        }],
      },
      remoteDefaults: config.remoteDefaults,
      templates: config.templates,
    }, 'logging.simulation');
    const output = resolveOtlpOutputs(resolved.outputs?.otlp)[0];

    return buildOtlpPreview(target.name, output, event, {
      kind: 'template',
      transport: 'otlp',
      id: target.name,
      label: target.name,
      matched: matchesOutputRouting(output.routing, event),
      template: target.name,
      defaultsApplied: output.defaultsApplied,
      routing: cloneOutputRoutingConfig(output.routing),
    });
  }

  const sinkTemplate = config.templates?.outputs?.sinks?.[target.name];
  if (!sinkTemplate) {
    throw new Error(`No sink output template matched "${target.name}"`);
  }

  const resolved = resolveReusableLoggingConfig({
    outputs: {
      sinks: [{
        id: `template:${target.name}`,
        template: target.name,
        type: typeof sinkTemplate.type === 'string' ? sinkTemplate.type : target.sinkType,
        config: {
          url: SIMULATOR_PREVIEW_HTTP_URL,
        },
      }],
    },
    remoteDefaults: config.remoteDefaults,
    templates: config.templates,
  }, 'logging.simulation');
  const sinkConfig = resolveLoggingSinkConfigs(resolved.outputs?.sinks)[0];

  return buildHttpPreview(target.name, resolveBufferedSinkAsHttpOutput(sinkConfig), event, shaped, {
    kind: 'template',
    transport: 'sink',
    id: target.name,
    label: target.name,
    matched: matchesOutputRouting(sinkConfig.routing, event),
    profile: sinkConfig.profile,
    template: target.name,
    defaultsApplied: sinkConfig.defaultsApplied,
    sinkType: sinkConfig.type,
    routing: cloneOutputRoutingConfig(sinkConfig.routing),
  });
}

function resolveSimulationRuntimeConfig(
  storedConfig: LoggingConfig,
  payload: Record<string, unknown>,
): { config: LoggingConfig; runtimePolicy: RuntimePolicy } {
  const configOverride = payload.configOverride;
  if (configOverride !== undefined && (!isPlainObject(configOverride) || Array.isArray(configOverride))) {
    throw new Error('Simulation configOverride must be a JSON object when provided');
  }

  const nextConfig = configOverride
    ? mergeLoggingConfig(storedConfig, configOverride as LoggingConfig)
    : storedConfig;
  validateLoggingConfig(nextConfig);
  return {
    config: nextConfig,
    runtimePolicy: normalizeConfig(nextConfig),
  };
}

function resolveSimulationSource(
  payload: Record<string, unknown>,
  runtimePolicy: RuntimePolicy,
  inspectorEnabled: boolean,
  eventBuffer: EventRingBuffer,
): {
  channelName: LoggingRuntimeChannelName;
  snapshot: InspectorSimulationRequestSnapshot;
  sourceInfo: {
    type: 'recent' | 'sample';
    seq?: number;
    eventType: EventType;
    channel: CanonicalLogEvent['channel'];
    method: string;
    path: string;
    statusCode?: number;
  };
} {
  if (!isPlainObject(payload.source)) {
    throw new Error('Simulation source is required');
  }

  if (payload.source.type === 'recent') {
    if (!inspectorEnabled) {
      throw new Error('The event inspector is disabled, so recent-event simulation is unavailable');
    }

    const seq = payload.source.seq;
    if (typeof seq !== 'number' || !Number.isFinite(seq)) {
      throw new Error('Simulation source.seq must be a number for recent-event simulation');
    }

    const snapshot = eventBuffer.getSimulationSnapshot(seq);
    if (!snapshot) {
      throw new Error(`No recent inspector event matched seq ${seq}`);
    }

    const baseEvent = readSnapshotBaseEventInfo(snapshot);
    const channelName = baseEvent.channel === 'audit' ? 'audit' : 'default';
    return {
      channelName,
      snapshot,
      sourceInfo: {
        type: 'recent',
        seq,
        eventType: baseEvent.eventType,
        channel: baseEvent.channel,
        method: snapshot.request.method,
        path: snapshot.request.path,
        statusCode: baseEvent.statusCode,
      },
    };
  }

  if (payload.source.type !== 'sample' || !isPlainObject(payload.source.sample)) {
    throw new Error('Simulation source.type must be "recent" or "sample"');
  }

  const channelName = payload.source.sample.channel === 'audit' ? 'audit' : 'default';
  const channelPolicy = channelName === 'audit' ? runtimePolicy.audit : runtimePolicy;
  const snapshot = normalizeSimulationSample(payload.source.sample, channelPolicy);
  const baseEvent = readSnapshotBaseEventInfo(snapshot);

  return {
    channelName,
    snapshot,
    sourceInfo: {
      type: 'sample',
      eventType: baseEvent.eventType,
      channel: baseEvent.channel,
      method: snapshot.request.method,
      path: snapshot.request.path,
      statusCode: baseEvent.statusCode,
    },
  };
}

export type SimulationProcessorRunner = (
  processors: CompiledLoggingProcessor[],
  ctx: PlugContext,
  channelPolicy: RuntimeChannelPolicy,
  masker: Masker | null,
  event: CanonicalLogEvent,
) => Promise<{ event: CanonicalLogEvent | null; droppedBy?: string }>;

export async function runLoggingSimulationPreview(input: {
  payload: Record<string, unknown>;
  storedConfig: LoggingConfig;
  inspectorEnabled: boolean;
  eventBuffer: EventRingBuffer;
  runProcessorChain: SimulationProcessorRunner;
}) {
  const { payload, storedConfig, inspectorEnabled, eventBuffer, runProcessorChain } = input;
  const { config, runtimePolicy } = resolveSimulationRuntimeConfig(storedConfig, payload);
  const { channelName, snapshot, sourceInfo } = resolveSimulationSource(payload, runtimePolicy, inspectorEnabled, eventBuffer);
  const channelPolicy = channelName === 'audit' ? runtimePolicy.audit : runtimePolicy;
  const masker = channelPolicy.redaction.masking?.enabled
    ? createMasker(channelPolicy.redaction.masking)
    : null;
  const processors = compileLoggingProcessors(
    channelPolicy.processors,
    channelName === 'audit' ? 'logging.audit.processors' : 'logging.processors',
  );
  const ctx = createSimulationContext(snapshot);
  const previewBaseEvent = buildPreviewEventFromSnapshot(
    snapshot,
    channelPolicy,
    masker,
    channelName === 'audit' ? 'audit' : 'http',
  );
  const processorResult = await runProcessorChain(
    processors,
    ctx,
    channelPolicy,
    masker,
    previewBaseEvent,
  );
  const routingEvent = processorResult.event ?? previewBaseEvent;
  const routing = buildConfiguredRoutingResults(channelPolicy, routingEvent);

  if (!processorResult.event) {
    return {
      ok: true,
      source: sourceInfo,
      policy: buildSimulationPolicyInfo(channelPolicy, processors),
      baseEvent: previewBaseEvent,
      canonicalEvent: null,
      shapedEvent: null,
      droppedByProcessor: processorResult.droppedBy,
      routing,
      targetPreview: null,
    };
  }

  const shaped = applySchemaProfile(channelPolicy.schemaProfile, processorResult.event);
  const targetPreview = buildTargetPreview(
    readSimulationTarget(payload.target),
    channelPolicy,
    config,
    processorResult.event,
    shaped,
  );

  return {
    ok: true,
    source: sourceInfo,
    policy: buildSimulationPolicyInfo(channelPolicy, processors),
    baseEvent: previewBaseEvent,
    canonicalEvent: processorResult.event,
    shapedEvent: shaped,
    droppedByProcessor: null,
    routing,
    targetPreview,
  };
}

function summarizePrivacyBaselineValue(value: unknown): unknown {
  if (typeof value === 'string') {
    const bytes = Buffer.byteLength(value, 'utf-8');
    return `[hidden ${bytes} byte string]`;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => summarizePrivacyBaselineValue(entry));
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, summarizePrivacyBaselineValue(entry)]),
    );
  }

  return value;
}

function buildSafePrivacyBaseline(event: CanonicalLogEvent): Record<string, unknown> {
  const baseline: Record<string, unknown> = {
    eventType: event.eventType,
    channel: event.channel,
    outcome: event.outcome,
    level: event.level,
    method: event.method,
    path: event.path,
    statusCode: event.statusCode,
    durationMs: event.durationMs,
    message: event.message,
  };

  if (event.query) baseline.query = summarizePrivacyBaselineValue(event.query);
  if (event.requestHeaders) baseline.requestHeaders = summarizePrivacyBaselineValue(event.requestHeaders);
  if (event.responseHeaders) baseline.responseHeaders = summarizePrivacyBaselineValue(event.responseHeaders);
  if (event.requestBody) baseline.requestBody = summarizePrivacyBaselineValue(event.requestBody);
  if (event.responseBody) baseline.responseBody = summarizePrivacyBaselineValue(event.responseBody);
  if (event.error) baseline.error = summarizePrivacyBaselineValue(event.error);
  if (event.enrichments) baseline.enrichments = summarizePrivacyBaselineValue(event.enrichments);
  if (event.staticFields) baseline.staticFields = summarizePrivacyBaselineValue(event.staticFields);

  return baseline;
}

function buildPrivacyPreviewPolicy(
  policy: RuntimeChannelPolicy,
  snapshot: InspectorSimulationRequestSnapshot,
  sourceType: 'recent' | 'sample',
): RuntimeChannelPolicy {
  if (sourceType !== 'sample') {
    return policy;
  }

  const sampleBaseEvent = snapshot.baseEvent as Partial<CanonicalLogEvent>;
  const hasRequestHeaders = Object.keys(snapshot.request.headers).length > 0;
  const hasResponseHeaders = Object.keys(snapshot.response.headers).length > 0;
  const hasRequestBody = snapshot.request.body !== undefined;
  const hasResponseBody = snapshot.response.body !== undefined;
  const hasErrorStack = typeof sampleBaseEvent.error?.stack === 'string' && sampleBaseEvent.error.stack.length > 0;

  if (!hasRequestHeaders && !hasResponseHeaders && !hasRequestBody && !hasResponseBody && !hasErrorStack) {
    return policy;
  }

  return {
    ...policy,
    capture: {
      ...policy.capture,
      request: {
        ...policy.capture.request,
        headers: policy.capture.request.headers || hasRequestHeaders,
        body: policy.capture.request.body || hasRequestBody,
      },
      response: {
        ...policy.capture.response,
        headers: policy.capture.response.headers || hasResponseHeaders,
        body: policy.capture.response.body || hasResponseBody,
      },
      error: {
        ...policy.capture.error,
        includeStack: policy.capture.error.includeStack || hasErrorStack,
      },
    },
  };
}

function collectPrivacyChanges(
  before: unknown,
  after: unknown,
  path = '',
  changes: Array<{ path: string; type: 'redacted' | 'masked'; before: unknown; after: unknown }> = [],
): Array<{ path: string; type: 'redacted' | 'masked'; before: unknown; after: unknown }> {
  if (changes.length >= 50) {
    return changes;
  }

  if (typeof before === 'string' && typeof after === 'string') {
    if (before !== after) {
      changes.push({
        path: path || '$',
        type: after === '[REDACTED]' ? 'redacted' : 'masked',
        before: summarizePrivacyBaselineValue(before),
        after,
      });
    }
    return changes;
  }

  if (Array.isArray(before) && Array.isArray(after)) {
    const max = Math.max(before.length, after.length);
    for (let index = 0; index < max; index += 1) {
      collectPrivacyChanges(before[index], after[index], `${path}[${index}]`, changes);
      if (changes.length >= 50) {
        break;
      }
    }
    return changes;
  }

  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of keys) {
      collectPrivacyChanges(
        before[key],
        after[key],
        path ? `${path}.${key}` : key,
        changes,
      );
      if (changes.length >= 50) {
        break;
      }
    }
    return changes;
  }

  if (JSON.stringify(before) !== JSON.stringify(after)) {
    changes.push({
      path: path || '$',
      type: after === '[REDACTED]' ? 'redacted' : 'masked',
      before: summarizePrivacyBaselineValue(before),
      after,
    });
  }

  return changes;
}

export function runLoggingPrivacyPreview(input: {
  payload: Record<string, unknown>;
  storedConfig: LoggingConfig;
  inspectorEnabled: boolean;
  eventBuffer: EventRingBuffer;
}) {
  const { payload, storedConfig, inspectorEnabled, eventBuffer } = input;
  const { runtimePolicy } = resolveSimulationRuntimeConfig(storedConfig, payload);
  const { channelName, snapshot, sourceInfo } = resolveSimulationSource(payload, runtimePolicy, inspectorEnabled, eventBuffer);
  const channelPolicy = channelName === 'audit' ? runtimePolicy.audit : runtimePolicy;
  const previewPolicy = buildPrivacyPreviewPolicy(channelPolicy, snapshot, sourceInfo.type);
  const masker = previewPolicy.redaction.masking?.enabled
    ? createMasker(previewPolicy.redaction.masking)
    : null;
  const rawEvent = buildPreviewEventFromSnapshot(
    snapshot,
    previewPolicy,
    null,
    channelName === 'audit' ? 'audit' : 'http',
    false,
  );
  const protectedEvent = buildPreviewEventFromSnapshot(
    snapshot,
    previewPolicy,
    masker,
    channelName === 'audit' ? 'audit' : 'http',
    true,
  );

  return {
    ok: true,
    source: sourceInfo,
    privacy: buildSimulationPolicyInfo(channelPolicy, []).privacy,
    before: buildSafePrivacyBaseline(rawEvent),
    after: protectedEvent,
    changes: collectPrivacyChanges(rawEvent, protectedEvent),
  };
}
