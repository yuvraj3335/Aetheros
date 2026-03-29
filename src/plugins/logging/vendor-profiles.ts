import type { CanonicalLogEvent } from '../logging.plugin.js';
import { toDatadogSpanId, toDatadogTraceId } from './datadog-ids.js';
import type { HttpOutputFormat } from './transports.js';

export interface LoggingVendorProfileEvent {
  shaped: Record<string, unknown>;
  canonical?: CanonicalLogEvent;
}

export interface LoggingVendorProfileContext {
  sinkId: string;
  event: LoggingVendorProfileEvent;
  config: Record<string, unknown>;
}

export interface LoggingVendorProfileBatchContext {
  sinkId: string;
  payloads: Record<string, unknown>[];
  config: Record<string, unknown>;
  format: HttpOutputFormat;
}

export interface LoggingVendorSerializedBatch {
  body: string;
  contentType: string;
}

export interface LoggingVendorProfileDefinition {
  type: string;
  buildPayload(context: LoggingVendorProfileContext): Record<string, unknown>;
  buildBatch?(context: LoggingVendorProfileBatchContext): LoggingVendorSerializedBatch;
}

interface DatadogVendorProfileConfig {
  source?: string;
  service?: string;
  host?: string;
  tags?: string[];
}

type VendorScalarValue = string | number | boolean;

interface SplunkHecVendorProfileConfig {
  source?: string;
  sourcetype?: string;
  host?: string;
  index?: string;
  fields?: Record<string, VendorScalarValue>;
}

interface ElasticVendorProfileConfig {
  index?: string;
  action?: 'create' | 'index';
  pipeline?: string;
  dataStream?: {
    type?: string;
    dataset?: string;
    namespace?: string;
  };
}

interface LokiVendorProfileConfig {
  tenantId?: string;
  lineFormat?: 'json' | 'message';
  includeDefaultLabels?: boolean;
  labels?: Record<string, VendorScalarValue>;
  labelFields?: Record<string, string>;
}

const LOKI_LABEL_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const BUILTIN_VENDOR_PROFILES = new Map<string, LoggingVendorProfileDefinition>([
  ['generic', {
    type: 'generic',
    buildPayload(context: LoggingVendorProfileContext) {
      return context.event.shaped;
    },
  }],
  ['datadog', {
    type: 'datadog',
    buildPayload(context: LoggingVendorProfileContext) {
      return toDatadogPayload(
        normalizeDatadogVendorProfileConfig(context.config),
        context.event,
      );
    },
  }],
  ['splunk-hec', {
    type: 'splunk-hec',
    buildPayload(context: LoggingVendorProfileContext) {
      return toSplunkHecPayload(
        normalizeSplunkHecVendorProfileConfig(context.config),
        context.event,
      );
    },
  }],
  ['elastic', {
    type: 'elastic',
    buildPayload(context: LoggingVendorProfileContext) {
      return toElasticPayload(
        normalizeElasticVendorProfileConfig(context.config),
        context.event,
      );
    },
    buildBatch(context: LoggingVendorProfileBatchContext) {
      return toElasticBatch(context.payloads);
    },
  }],
  ['loki', {
    type: 'loki',
    buildPayload(context: LoggingVendorProfileContext) {
      return toLokiPayload(
        normalizeLokiVendorProfileConfig(context.config),
        context.event,
      );
    },
    buildBatch(context: LoggingVendorProfileBatchContext) {
      return toLokiBatch(context.payloads);
    },
  }],
]);

const CUSTOM_VENDOR_PROFILES = new Map<string, LoggingVendorProfileDefinition>();

export function buildLoggingVendorPayload(
  profile: string | undefined,
  context: LoggingVendorProfileContext,
): Record<string, unknown> {
  const definition = resolveLoggingVendorProfile(profile);
  return definition.buildPayload(context);
}

export function buildLoggingVendorBatch(
  profile: string | undefined,
  context: LoggingVendorProfileBatchContext,
): LoggingVendorSerializedBatch {
  const definition = resolveLoggingVendorProfile(profile);
  if (definition.buildBatch) {
    return definition.buildBatch(context);
  }

  return buildDefaultVendorBatch(context.payloads, context.format);
}

export function listLoggingVendorProfileTypes(): {
  builtIn: string[];
  custom: string[];
} {
  return {
    builtIn: [...BUILTIN_VENDOR_PROFILES.keys()].sort(),
    custom: [...CUSTOM_VENDOR_PROFILES.keys()].sort(),
  };
}

export function registerLoggingVendorProfile(definition: LoggingVendorProfileDefinition): void {
  if (!definition.type || definition.type.trim().length === 0) {
    throw new Error('Logging vendor profiles require a non-empty "type"');
  }

  if (BUILTIN_VENDOR_PROFILES.has(definition.type)) {
    throw new Error(`Logging vendor profile "${definition.type}" is reserved by a built-in profile`);
  }

  CUSTOM_VENDOR_PROFILES.set(definition.type, definition);
}

export function unregisterLoggingVendorProfile(type: string): void {
  CUSTOM_VENDOR_PROFILES.delete(type);
}

export function resetLoggingVendorProfileRegistry(): void {
  CUSTOM_VENDOR_PROFILES.clear();
}

function resolveLoggingVendorProfile(profile: string | undefined): LoggingVendorProfileDefinition {
  const resolvedProfile = profile ?? 'generic';
  const definition = CUSTOM_VENDOR_PROFILES.get(resolvedProfile) ?? BUILTIN_VENDOR_PROFILES.get(resolvedProfile);
  if (!definition) {
    throw new Error(`Unknown logging vendor profile "${resolvedProfile}"`);
  }

  return definition;
}

function buildDefaultVendorBatch(
  payloads: Record<string, unknown>[],
  format: HttpOutputFormat,
): LoggingVendorSerializedBatch {
  if (format === 'ndjson') {
    return {
      body: payloads.map((payload) => JSON.stringify(payload)).join('\n'),
      contentType: 'application/x-ndjson',
    };
  }

  if (format === 'json-array') {
    return {
      body: JSON.stringify(payloads),
      contentType: 'application/json',
    };
  }

  throw new Error('JSON object batches require a vendor profile with custom batch serialization');
}

function normalizeDatadogVendorProfileConfig(config: Record<string, unknown>): DatadogVendorProfileConfig {
  return {
    source: typeof config.source === 'string' ? config.source : undefined,
    service: typeof config.service === 'string' ? config.service : undefined,
    host: typeof config.host === 'string' ? config.host : undefined,
    tags: Array.isArray(config.tags)
      ? config.tags.filter((tag): tag is string => typeof tag === 'string')
      : undefined,
  };
}

function toDatadogPayload(
  config: DatadogVendorProfileConfig,
  event: LoggingVendorProfileEvent,
): Record<string, unknown> {
  const shaped = event.shaped;
  const canonical = event.canonical;
  const serviceName = config.service
    ?? readStringField(shaped, 'service')
    ?? canonical?.service.serviceName
    ?? readStringField(shaped, 'serviceName');
  const hostname = config.host
    ?? readStringField(shaped, 'hostname')
    ?? canonical?.service.hostname;
  const environment = readStringField(shaped, 'env')
    ?? canonical?.service.environment
    ?? readStringField(shaped, 'environment');
  const version = readStringField(shaped, 'version')
    ?? canonical?.service.serviceVersion;
  const message = canonical?.message
    ?? readStringField(shaped, 'msg')
    ?? readStringField(shaped, 'message')
    ?? 'PlugCore log event';
  const ddTraceId = readStringField(shaped, 'dd.trace_id')
    ?? toDatadogTraceId(canonical?.traceId)
    ?? readStringField(shaped, 'trace_id');
  const ddSpanId = readStringField(shaped, 'dd.span_id')
    ?? toDatadogSpanId(canonical?.spanId)
    ?? readStringField(shaped, 'span_id');

  const tags = [
    ...(environment ? [`env:${environment}`] : []),
    ...(config.tags ?? []),
  ];

  return {
    ...shaped,
    message,
    service: serviceName,
    hostname,
    ddsource: readStringField(shaped, 'ddsource') ?? config.source ?? 'plugcore',
    env: environment,
    version,
    'dd.trace_id': ddTraceId,
    'dd.span_id': ddSpanId,
    ddtags: tags.length > 0 ? tags.join(',') : undefined,
  };
}

function normalizeSplunkHecVendorProfileConfig(config: Record<string, unknown>): SplunkHecVendorProfileConfig {
  return {
    source: typeof config.source === 'string' ? config.source : undefined,
    sourcetype: typeof config.sourcetype === 'string' ? config.sourcetype : undefined,
    host: typeof config.host === 'string' ? config.host : undefined,
    index: typeof config.index === 'string' ? config.index : undefined,
    fields: isScalarRecord(config.fields) ? { ...config.fields } : undefined,
  };
}

function toSplunkHecPayload(
  config: SplunkHecVendorProfileConfig,
  event: LoggingVendorProfileEvent,
): Record<string, unknown> {
  const shaped = event.shaped;
  const canonical = event.canonical;
  const serviceName = canonical?.service.serviceName
    ?? readStringField(shaped, 'service')
    ?? readStringField(shaped, 'serviceName');
  const environment = canonical?.service.environment
    ?? readStringField(shaped, 'env')
    ?? readStringField(shaped, 'environment');
  const version = canonical?.service.serviceVersion
    ?? readStringField(shaped, 'version');

  return {
    time: toSplunkEpochSeconds(canonical?.timestamp ?? readStringField(shaped, '@timestamp') ?? readStringField(shaped, 'timestamp')),
    host: config.host
      ?? canonical?.service.hostname
      ?? readStringField(shaped, 'host')
      ?? readStringField(shaped, 'hostname'),
    source: config.source ?? 'plugcore',
    sourcetype: config.sourcetype ?? '_json',
    index: config.index,
    fields: compactScalarRecord({
      service: serviceName,
      environment,
      version,
      channel: canonical?.channel,
      eventType: canonical?.eventType,
      outcome: canonical?.outcome,
      level: canonical?.level,
      ...(config.fields ?? {}),
    }),
    event: shaped,
  };
}

function normalizeElasticVendorProfileConfig(config: Record<string, unknown>): ElasticVendorProfileConfig {
  return {
    index: typeof config.index === 'string' ? config.index : undefined,
    action: config.action === 'index' ? 'index' : 'create',
    pipeline: typeof config.pipeline === 'string' ? config.pipeline : undefined,
    dataStream: isPlainObject(config.dataStream)
      ? {
        type: typeof config.dataStream.type === 'string' ? config.dataStream.type : undefined,
        dataset: typeof config.dataStream.dataset === 'string' ? config.dataStream.dataset : undefined,
        namespace: typeof config.dataStream.namespace === 'string' ? config.dataStream.namespace : undefined,
      }
      : undefined,
  };
}

function toElasticPayload(
  config: ElasticVendorProfileConfig,
  event: LoggingVendorProfileEvent,
): Record<string, unknown> {
  const document = toElasticDocument(event, config);
  return {
    action: {
      [config.action ?? 'create']: compactRecord({
        _index: config.index,
        pipeline: config.pipeline,
      }),
    },
    document,
  };
}

function toElasticBatch(payloads: Record<string, unknown>[]): LoggingVendorSerializedBatch {
  const lines: string[] = [];

  for (const payload of payloads) {
    const action = isPlainObject(payload.action) ? payload.action : undefined;
    const document = isPlainObject(payload.document) ? payload.document : undefined;
    if (!action || !document) {
      throw new Error('Elastic vendor profile requires payloads with "action" and "document" objects');
    }

    lines.push(JSON.stringify(action));
    lines.push(JSON.stringify(document));
  }

  return {
    body: `${lines.join('\n')}\n`,
    contentType: 'application/x-ndjson',
  };
}

function toElasticDocument(
  event: LoggingVendorProfileEvent,
  config: ElasticVendorProfileConfig,
): Record<string, unknown> {
  const document = expandDottedFields(cloneValue(event.shaped));
  const canonical = event.canonical;
  const timestamp = readStringField(event.shaped, '@timestamp')
    ?? readStringField(event.shaped, 'timestamp')
    ?? canonical?.timestamp;
  const message = canonical?.message
    ?? readStringField(event.shaped, 'message')
    ?? readStringField(event.shaped, 'msg');
  const serviceName = canonical?.service.serviceName
    ?? readStringField(event.shaped, 'service.name')
    ?? readStringField(event.shaped, 'service')
    ?? readStringField(event.shaped, 'serviceName');
  const serviceVersion = canonical?.service.serviceVersion
    ?? readStringField(event.shaped, 'service.version')
    ?? readStringField(event.shaped, 'version')
    ?? readStringField(event.shaped, 'serviceVersion');
  const environment = canonical?.service.environment
    ?? readStringField(event.shaped, 'service.environment')
    ?? readStringField(event.shaped, 'env')
    ?? readStringField(event.shaped, 'environment');
  const hostname = canonical?.service.hostname
    ?? readStringField(event.shaped, 'host.name')
    ?? readStringField(event.shaped, 'hostname')
    ?? readStringField(event.shaped, 'host');
  const logLevel = canonical?.level
    ?? readStringField(event.shaped, 'log.level')
    ?? readStringField(event.shaped, 'level');
  const traceId = canonical?.traceId
    ?? readStringField(event.shaped, 'trace.id')
    ?? readStringField(event.shaped, 'traceId')
    ?? readStringField(event.shaped, 'trace_id');
  const spanId = canonical?.spanId
    ?? readStringField(event.shaped, 'span.id')
    ?? readStringField(event.shaped, 'spanId')
    ?? readStringField(event.shaped, 'span_id');

  setNestedValueIfMissing(document, ['@timestamp'], timestamp);
  setNestedValueIfMissing(document, ['message'], message);
  setNestedValueIfMissing(document, ['log', 'level'], logLevel);
  setNestedValueIfMissing(document, ['service', 'name'], serviceName);
  setNestedValueIfMissing(document, ['service', 'version'], serviceVersion);
  setNestedValueIfMissing(document, ['service', 'environment'], environment);
  setNestedValueIfMissing(document, ['host', 'name'], hostname);
  setNestedValueIfMissing(document, ['trace', 'id'], traceId);
  setNestedValueIfMissing(document, ['span', 'id'], spanId);

  if (config.dataStream) {
    setNestedValueIfMissing(document, ['data_stream', 'type'], config.dataStream.type);
    setNestedValueIfMissing(document, ['data_stream', 'dataset'], config.dataStream.dataset);
    setNestedValueIfMissing(document, ['data_stream', 'namespace'], config.dataStream.namespace);
    setNestedValueIfMissing(document, ['event', 'dataset'], config.dataStream.dataset);
  }

  return document;
}

function normalizeLokiVendorProfileConfig(config: Record<string, unknown>): LokiVendorProfileConfig {
  return {
    tenantId: typeof config.tenantId === 'string' ? config.tenantId : undefined,
    lineFormat: config.lineFormat === 'message' ? 'message' : 'json',
    includeDefaultLabels: config.includeDefaultLabels !== false,
    labels: isScalarRecord(config.labels) ? { ...config.labels } : undefined,
    labelFields: isStringRecord(config.labelFields) ? { ...config.labelFields } : undefined,
  };
}

function toLokiPayload(
  config: LokiVendorProfileConfig,
  event: LoggingVendorProfileEvent,
): Record<string, unknown> {
  const document = toLokiDocument(event);
  const lineFormat = config.lineFormat ?? 'json';
  const stream = resolveLokiStream(config, event, document);
  const timestamp = toUnixEpochNanoseconds(
    readStringField(document, '@timestamp')
      ?? readStringField(document, 'timestamp')
      ?? event.canonical?.timestamp,
  );
  const line = lineFormat === 'message'
    ? event.canonical?.message
      ?? readStringField(document, 'message')
      ?? readStringField(document, 'msg')
      ?? 'PlugCore log event'
    : JSON.stringify(document);

  return {
    stream,
    timestamp,
    line,
  };
}

function toLokiBatch(payloads: Record<string, unknown>[]): LoggingVendorSerializedBatch {
  const grouped = new Map<string, { stream: Record<string, string>; values: Array<[string, string]> }>();

  for (const payload of payloads) {
    const stream = isStringRecord(payload.stream) ? { ...payload.stream } : undefined;
    const timestamp = typeof payload.timestamp === 'string' ? payload.timestamp : undefined;
    const line = typeof payload.line === 'string' ? payload.line : undefined;
    if (!stream || !timestamp || !line) {
      throw new Error('Loki vendor profile requires payloads with "stream", "timestamp", and "line" values');
    }

    const key = stableJsonStringify(stream);
    const existing = grouped.get(key);
    if (existing) {
      existing.values.push([timestamp, line]);
      continue;
    }

    grouped.set(key, {
      stream,
      values: [[timestamp, line]],
    });
  }

  return {
    body: JSON.stringify({
      streams: [...grouped.values()],
    }),
    contentType: 'application/json',
  };
}

function toLokiDocument(event: LoggingVendorProfileEvent): Record<string, unknown> {
  const document = cloneValue(event.shaped);
  const canonical = event.canonical;

  setRecordValueIfMissing(
    document,
    '@timestamp',
    readStringField(document, '@timestamp')
      ?? readStringField(document, 'timestamp')
      ?? canonical?.timestamp,
  );
  setRecordValueIfMissing(
    document,
    'message',
    canonical?.message
      ?? readStringField(document, 'message')
      ?? readStringField(document, 'msg'),
  );

  return document;
}

function resolveLokiStream(
  config: LokiVendorProfileConfig,
  event: LoggingVendorProfileEvent,
  document: Record<string, unknown>,
): Record<string, string> {
  const labels: Record<string, string> = {};

  if (config.includeDefaultLabels !== false) {
    assignLokiLabel(labels, 'service', event.canonical?.service.serviceName
      ?? readStringField(document, 'service.name')
      ?? readStringField(document, 'service')
      ?? readStringField(document, 'serviceName'));
    assignLokiLabel(labels, 'environment', event.canonical?.service.environment
      ?? readStringField(document, 'service.environment')
      ?? readStringField(document, 'env')
      ?? readStringField(document, 'environment'));
    assignLokiLabel(labels, 'channel', event.canonical?.channel);
    assignLokiLabel(labels, 'event', event.canonical?.eventType ?? readStringField(document, 'eventType'));
    assignLokiLabel(labels, 'level', event.canonical?.level ?? readStringField(document, 'level') ?? readStringField(document, 'log.level'));
  }

  for (const [key, value] of Object.entries(config.labels ?? {})) {
    assignLokiLabel(labels, key, String(value));
  }

  for (const [sourceField, labelName] of Object.entries(config.labelFields ?? {})) {
    const value = readFieldValue(document, sourceField);
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      assignLokiLabel(labels, labelName, String(value));
    }
  }

  if (Object.keys(labels).length === 0) {
    labels.job = 'plugcore';
  }

  return Object.fromEntries(Object.entries(labels).sort(([left], [right]) => left.localeCompare(right)));
}

function assignLokiLabel(labels: Record<string, string>, name: string, value: string | undefined): void {
  if (!value) {
    return;
  }

  if (!LOKI_LABEL_NAME_PATTERN.test(name)) {
    return;
  }

  labels[name] = value;
}

function readStringField(record: Record<string, unknown>, key: string): string | undefined {
  const value = readFieldValue(record, key);
  return typeof value === 'string' ? value : undefined;
}

function readFieldValue(record: Record<string, unknown>, key: string): unknown {
  if (Object.prototype.hasOwnProperty.call(record, key)) {
    return record[key];
  }

  if (!key.includes('.')) {
    return undefined;
  }

  const segments = key.split('.');
  let current: unknown = record;
  for (const segment of segments) {
    if (!isPlainObject(current) || !Object.prototype.hasOwnProperty.call(current, segment)) {
      return undefined;
    }

    current = current[segment];
  }

  return current;
}

function setRecordValueIfMissing(record: Record<string, unknown>, key: string, value: unknown): void {
  if (value === undefined || Object.prototype.hasOwnProperty.call(record, key)) {
    return;
  }

  record[key] = value;
}

function setNestedValueIfMissing(
  record: Record<string, unknown>,
  path: string[],
  value: unknown,
): void {
  if (value === undefined || path.length === 0) {
    return;
  }

  let current: Record<string, unknown> = record;
  for (const [index, segment] of path.entries()) {
    if (index === path.length - 1) {
      if (!Object.prototype.hasOwnProperty.call(current, segment)) {
        current[segment] = value;
      }
      return;
    }

    const existing = current[segment];
    if (existing === undefined) {
      current[segment] = {};
    } else if (!isPlainObject(existing)) {
      return;
    }

    current = current[segment] as Record<string, unknown>;
  }
}

function expandDottedFields(record: Record<string, unknown>): Record<string, unknown> {
  const expanded: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(record)) {
    const clonedValue = cloneValue(value);
    if (!key.includes('.') || key.startsWith('@')) {
      expanded[key] = clonedValue;
      continue;
    }

    const applied = setExpandedPath(expanded, key.split('.'), clonedValue);
    if (!applied) {
      expanded[key] = clonedValue;
    }
  }

  return expanded;
}

function setExpandedPath(record: Record<string, unknown>, path: string[], value: unknown): boolean {
  let current: Record<string, unknown> = record;

  for (const [index, segment] of path.entries()) {
    if (index === path.length - 1) {
      if (Object.prototype.hasOwnProperty.call(current, segment) && isPlainObject(current[segment]) && isPlainObject(value)) {
        current[segment] = {
          ...(current[segment] as Record<string, unknown>),
          ...(value as Record<string, unknown>),
        };
      } else {
        current[segment] = value;
      }
      return true;
    }

    const existing = current[segment];
    if (existing === undefined) {
      current[segment] = {};
    } else if (!isPlainObject(existing)) {
      return false;
    }

    current = current[segment] as Record<string, unknown>;
  }

  return true;
}

function toSplunkEpochSeconds(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    return undefined;
  }

  return Number((timestamp / 1000).toFixed(3));
}

function toUnixEpochNanoseconds(value: string | undefined): string {
  const timestamp = value ? Date.parse(value) : Number.NaN;
  const resolved = Number.isNaN(timestamp) ? Date.now() : timestamp;
  return (BigInt(resolved) * 1_000_000n).toString(10);
}

function compactScalarRecord(
  fields: Record<string, VendorScalarValue | undefined>,
): Record<string, VendorScalarValue> | undefined {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  return entries.length > 0
    ? Object.fromEntries(entries) as Record<string, VendorScalarValue>
    : undefined;
}

function compactRecord(fields: Record<string, unknown>): Record<string, unknown> | undefined {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  return entries.length > 0
    ? Object.fromEntries(entries)
    : undefined;
}

function isScalarRecord(value: unknown): value is Record<string, VendorScalarValue> {
  return typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
    && Object.values(value).every((entry) => (
      typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean'
    ));
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
    && Object.values(value).every((entry) => typeof entry === 'string');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneValue(entry)) as T;
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, cloneValue(entry)]),
    ) as T;
  }

  return value;
}

function stableJsonStringify(value: Record<string, string>): string {
  return JSON.stringify(Object.fromEntries(
    Object.entries(value).sort(([left], [right]) => left.localeCompare(right)),
  ));
}
