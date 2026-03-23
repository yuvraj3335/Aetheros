import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import type { CanonicalLogEvent } from '../logging.plugin.js';
import {
  SUPPORTED_DELIVERY_ACTIONS,
  type DeliveryControlAction,
  type DeliveryControlOptions,
  type DeliveryControlResult,
  type DeliveryManagerControlResponse,
  type DeliveryManagerRuntimeState,
} from './delivery-controls.js';
import { normalizeDeliveryConfig, type ResolvedDeliveryConfig } from './http-delivery.js';
import type {
  CompressionFormat,
  DeliveryConfig,
  OtlpOutputConfig,
  OtlpProtocol,
  TelemetryValue,
} from './transports.js';

export interface ResolvedOtlpOutputConfig {
  id: string;
  enabled: boolean;
  protocol: OtlpProtocol;
  url: string;
  headers: Record<string, string>;
  timeoutMs: number;
  compression: CompressionFormat;
  resourceAttributes: Record<string, TelemetryValue>;
  scopeName: string;
  scopeVersion: string;
}

export interface OtlpOutputRuntimeState {
  id: string;
  protocol: OtlpProtocol;
  url: string;
  health: 'healthy' | 'retrying' | 'degraded' | 'paused';
  paused: boolean;
  inFlight: boolean;
  queueSize: number;
  queuedBytes: number;
  oldestQueuedAt?: string;
  oldestQueuedAgeMs?: number;
  acceptedEvents: number;
  sentEvents: number;
  droppedEvents: number;
  retriedBatches: number;
  failedBatches: number;
  consecutiveFailures: number;
  lastAttemptAt?: string;
  lastSuccessAt?: string;
  lastErrorAt?: string;
  lastError?: string;
  lastTestAt?: string;
  lastTestStatus?: 'success' | 'failure';
  lastTestError?: string;
}

interface QueueEntry {
  event: CanonicalLogEvent;
  bytes: number;
  enqueuedAt: number;
}

interface BatchPayload {
  entries: QueueEntry[];
  body: string | Buffer;
  headers: Record<string, string>;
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

const CLOSE_TIMEOUT_MS = 2000;
const DEFAULT_SCOPE_NAME = 'plugcore.logging';
const DEFAULT_SCOPE_VERSION = '4.0.0';

export function resolveOtlpOutputs(configs: OtlpOutputConfig[] | undefined): ResolvedOtlpOutputConfig[] {
  if (!Array.isArray(configs) || configs.length === 0) {
    return [];
  }

  return configs.map((config, index) => resolveOtlpOutput(config, index));
}

class OtlpDeliverySink {
  private queue: QueueEntry[] = [];
  private queuedBytes = 0;
  private flushTimer: NodeJS.Timeout | null = null;
  private flushPromise: Promise<void> | null = null;
  private closed = false;
  private retrying = false;
  private paused = false;
  private acceptedEvents = 0;
  private sentEvents = 0;
  private droppedEvents = 0;
  private retriedBatches = 0;
  private failedBatches = 0;
  private consecutiveFailures = 0;
  private lastAttemptAt?: string;
  private lastSuccessAt?: string;
  private lastErrorAt?: string;
  private lastError?: string;
  private lastTestAt?: string;
  private lastTestStatus?: 'success' | 'failure';
  private lastTestError?: string;
  private lastFailureTs?: number;
  private lastSuccessTs?: number;
  private capacityWaiters = new Set<() => void>();

  constructor(
    private readonly output: ResolvedOtlpOutputConfig,
    private readonly delivery: ResolvedDeliveryConfig,
  ) {}

  async enqueue(event: CanonicalLogEvent): Promise<void> {
    if (this.closed || !this.output.enabled) {
      return;
    }

    const entry = this.serializeEvent(event);
    if (entry.bytes > this.delivery.batch.maxBytes) {
      this.dropEntries([entry], `event exceeds delivery.batch.maxBytes (${this.delivery.batch.maxBytes} bytes)`);
      return;
    }

    const accepted = await this.reserveCapacity(entry.bytes);
    if (!accepted) {
      this.dropEntries([entry], 'delivery queue remained full');
      return;
    }

    this.queue.push(entry);
    this.queuedBytes += entry.bytes;
    this.acceptedEvents += 1;

    if (this.paused) {
      return;
    }

    if (this.shouldFlushImmediately()) {
      this.requestFlush();
      return;
    }

    this.scheduleFlush();
  }

  getRuntimeState(): OtlpOutputRuntimeState {
    const oldestQueued = this.queue[0];

    return {
      id: this.output.id,
      protocol: this.output.protocol,
      url: this.output.url,
      health: this.resolveHealth(),
      paused: this.paused,
      inFlight: this.flushPromise !== null,
      queueSize: this.queue.length,
      queuedBytes: this.queuedBytes,
      oldestQueuedAt: oldestQueued ? new Date(oldestQueued.enqueuedAt).toISOString() : undefined,
      oldestQueuedAgeMs: oldestQueued ? Date.now() - oldestQueued.enqueuedAt : undefined,
      acceptedEvents: this.acceptedEvents,
      sentEvents: this.sentEvents,
      droppedEvents: this.droppedEvents,
      retriedBatches: this.retriedBatches,
      failedBatches: this.failedBatches,
      consecutiveFailures: this.consecutiveFailures,
      lastAttemptAt: this.lastAttemptAt,
      lastSuccessAt: this.lastSuccessAt,
      lastErrorAt: this.lastErrorAt,
      lastError: this.lastError,
      lastTestAt: this.lastTestAt,
      lastTestStatus: this.lastTestStatus,
      lastTestError: this.lastTestError,
    };
  }

  matchesDestinationId(destinationId: string): boolean {
    return this.output.id === destinationId;
  }

  pause(): DeliveryControlResult<OtlpOutputRuntimeState> {
    const changed = !this.paused;
    this.paused = true;
    this.retrying = false;
    this.clearFlushTimer();

    return this.buildControlResult(
      'pause',
      true,
      changed,
      changed
        ? 'Destination paused; canonical events will continue to queue under the current overflow policy'
        : 'Destination was already paused',
    );
  }

  resume(): DeliveryControlResult<OtlpOutputRuntimeState> {
    const changed = this.paused;
    this.paused = false;

    if (this.queue.length > 0) {
      this.requestFlush();
    }

    return this.buildControlResult(
      'resume',
      true,
      changed,
      changed
        ? 'Destination resumed and any queued events are eligible to drain'
        : 'Destination was already active',
    );
  }

  async flush(): Promise<DeliveryControlResult<OtlpOutputRuntimeState>> {
    if (this.paused) {
      return this.buildControlResult(
        'flush',
        false,
        false,
        'Destination is paused; resume it before forcing a flush',
      );
    }

    if (this.queue.length === 0 && !this.flushPromise) {
      return this.buildControlResult(
        'flush',
        true,
        false,
        'Destination queue is already empty',
      );
    }

    this.requestFlush();
    await this.flushPromise;

    return this.buildControlResult(
      'flush',
      true,
      true,
      'Flush completed for the selected destination',
    );
  }

  async test(): Promise<DeliveryControlResult<OtlpOutputRuntimeState>> {
    this.lastTestAt = new Date().toISOString();

    try {
      const diagnostic = this.buildBatchPayload([
        this.serializeEvent(createOtlpDiagnosticEvent(this.output)),
      ]);
      const response = await this.sendBatch(diagnostic);
      if (!response.ok) {
        const body = await readResponseBody(response);
        const message = `Diagnostic failed with HTTP ${response.status}${body ? `: ${body}` : ''}`;
        this.lastTestStatus = 'failure';
        this.lastTestError = message;
        return this.buildControlResult('test', false, false, message);
      }

      this.lastTestStatus = 'success';
      this.lastTestError = undefined;
      return this.buildControlResult('test', true, false, 'Diagnostic request succeeded');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.lastTestStatus = 'failure';
      this.lastTestError = message;
      return this.buildControlResult('test', false, false, `Diagnostic failed: ${message}`);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    this.clearFlushTimer();

    if (this.paused && !this.flushPromise && this.queue.length > 0) {
      const remaining = this.queue.splice(0);
      this.queuedBytes = 0;
      this.dropEntries(remaining, 'delivery shutdown while paused');
      this.notifyCapacityAvailable();
      return;
    }

    if (this.queue.length === 0 && !this.flushPromise) {
      return;
    }

    this.requestFlush();

    const flushPromise = this.flushPromise;
    if (!flushPromise) {
      return;
    }

    const timedOut = await Promise.race([
      flushPromise.then(() => false),
      delay(CLOSE_TIMEOUT_MS, true),
    ]);

    if (timedOut && this.queue.length > 0) {
      const remaining = this.queue.splice(0);
      this.queuedBytes = 0;
      this.dropEntries(remaining, 'delivery shutdown flush timed out');
      this.notifyCapacityAvailable();
    }
  }

  private resolveHealth(): 'healthy' | 'retrying' | 'degraded' | 'paused' {
    if (this.paused) {
      return 'paused';
    }

    if (this.retrying) {
      return 'retrying';
    }

    if (this.consecutiveFailures > 0 && this.lastFailureTs && (!this.lastSuccessTs || this.lastFailureTs > this.lastSuccessTs)) {
      return 'degraded';
    }

    return 'healthy';
  }

  private serializeEvent(event: CanonicalLogEvent): QueueEntry {
    const encoded = JSON.stringify(event);
    return {
      event,
      bytes: Buffer.byteLength(encoded),
      enqueuedAt: Date.now(),
    };
  }

  private buildControlResult(
    action: DeliveryControlAction,
    ok: boolean,
    changed: boolean,
    message: string,
  ): DeliveryControlResult<OtlpOutputRuntimeState> {
    return {
      id: this.output.id,
      action,
      ok,
      changed,
      message,
      runtime: this.getRuntimeState(),
    };
  }

  private async reserveCapacity(bytes: number): Promise<boolean> {
    while (this.isQueueFull(bytes)) {
      switch (this.delivery.queue.overflow) {
        case 'drop-oldest':
          this.dropOldestUntilFits(bytes);
          if (!this.isQueueFull(bytes)) {
            return true;
          }
          return false;
        case 'drop-newest':
          return false;
        case 'block':
          this.requestFlush();
          if (!await this.waitForCapacity()) {
            return false;
          }
          break;
        default:
          return false;
      }
    }

    return true;
  }

  private isQueueFull(nextBytes: number): boolean {
    return this.queue.length >= this.delivery.queue.maxItems
      || (this.queuedBytes + nextBytes) > this.delivery.queue.maxBytes;
  }

  private dropOldestUntilFits(nextBytes: number): void {
    while (this.queue.length > 0 && this.isQueueFull(nextBytes)) {
      const oldest = this.queue.shift();
      if (!oldest) {
        break;
      }

      this.queuedBytes -= oldest.bytes;
      this.dropEntries([oldest], 'delivery queue overflow: dropped oldest');
    }

    this.notifyCapacityAvailable();
  }

  private waitForCapacity(): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.capacityWaiters.delete(release);
        resolve(false);
      }, this.delivery.queue.blockTimeoutMs);
      timer.unref();

      const release = () => {
        clearTimeout(timer);
        this.capacityWaiters.delete(release);
        resolve(true);
      };

      this.capacityWaiters.add(release);
    });
  }

  private notifyCapacityAvailable(): void {
    if (this.capacityWaiters.size === 0) {
      return;
    }

    const waiters = [...this.capacityWaiters];
    this.capacityWaiters.clear();
    for (const release of waiters) {
      release();
    }
  }

  private shouldFlushImmediately(): boolean {
    return this.queue.length >= this.delivery.batch.maxItems
      || this.queuedBytes >= this.delivery.batch.maxBytes;
  }

  private scheduleFlush(): void {
    if (this.flushTimer || this.closed || this.paused || this.queue.length === 0) {
      return;
    }

    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.requestFlush();
    }, this.delivery.batch.flushIntervalMs);
    this.flushTimer.unref();
  }

  private clearFlushTimer(): void {
    if (!this.flushTimer) {
      return;
    }

    clearTimeout(this.flushTimer);
    this.flushTimer = null;
  }

  private requestFlush(): void {
    if (this.flushPromise || this.paused || this.queue.length === 0) {
      return;
    }

    this.clearFlushTimer();
    this.flushPromise = this.flushLoop().finally(() => {
      this.flushPromise = null;
      if (!this.closed && !this.paused && this.queue.length > 0) {
        this.scheduleFlush();
      }
    });
  }

  private async flushLoop(): Promise<void> {
    while (this.queue.length > 0) {
      if (this.paused) {
        break;
      }

      const batch = this.takeBatch();
      const delivered = await this.sendBatchWithRetry(batch);
      this.notifyCapacityAvailable();

      if (!delivered && this.closed) {
        break;
      }
    }
  }

  private takeBatch(): BatchPayload {
    const entries: QueueEntry[] = [];
    let batchBytes = 0;

    while (this.queue.length > 0 && entries.length < this.delivery.batch.maxItems) {
      const next = this.queue[0];
      const nextSize = batchBytes + next.bytes;
      if (entries.length > 0 && nextSize > this.delivery.batch.maxBytes) {
        break;
      }

      entries.push(this.queue.shift()!);
      batchBytes = nextSize;
      this.queuedBytes -= next.bytes;
    }

    return this.buildBatchPayload(entries);
  }

  private buildBatchPayload(entries: QueueEntry[]): BatchPayload {
    const headers: Record<string, string> = {
      accept: 'application/json',
      'content-type': 'application/json',
      ...this.output.headers,
    };

    const serialized = JSON.stringify(toOtlpExportRequest(this.output, entries));

    let body: string | Buffer = serialized;
    if (this.output.compression === 'gzip') {
      body = gzipSync(serialized);
      headers['content-encoding'] = 'gzip';
      headers['content-length'] = String(body.length);
    } else {
      headers['content-length'] = String(Buffer.byteLength(serialized));
    }

    return { entries, body, headers };
  }

  private async sendBatchWithRetry(batch: BatchPayload): Promise<boolean> {
    for (let attempt = 1; attempt <= this.delivery.retry.maxAttempts; attempt += 1) {
      this.lastAttemptAt = new Date().toISOString();

      try {
        const response = await this.sendBatch(batch);
        if (response.ok) {
          this.retrying = false;
          this.consecutiveFailures = 0;
          this.sentEvents += batch.entries.length;
          this.lastSuccessAt = new Date().toISOString();
          this.lastSuccessTs = Date.now();
          this.lastError = undefined;
          return true;
        }

        const body = await readResponseBody(response);
        const message = `HTTP ${response.status}${body ? `: ${body}` : ''}`;
        if (!this.delivery.retry.statusCodes.includes(response.status) || attempt === this.delivery.retry.maxAttempts) {
          this.markFailure(message);
          this.failedBatches += 1;
          this.dropEntries(batch.entries, message);
          return false;
        }

        this.markRetry(message);
        await this.waitForRetry(attempt);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (attempt === this.delivery.retry.maxAttempts) {
          this.markFailure(message);
          this.failedBatches += 1;
          this.dropEntries(batch.entries, message);
          return false;
        }

        this.markRetry(message);
        await this.waitForRetry(attempt);
      }
    }

    return false;
  }

  private async sendBatch(batch: BatchPayload): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.output.timeoutMs);
    timeout.unref();

    try {
      return await fetch(this.output.url, {
        method: 'POST',
        headers: batch.headers,
        body: typeof batch.body === 'string' ? batch.body : new Uint8Array(batch.body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  private async waitForRetry(attempt: number): Promise<void> {
    const delayMs = Math.min(
      this.delivery.retry.maxDelayMs,
      this.delivery.retry.initialDelayMs * (2 ** Math.max(0, attempt - 1)),
    );
    await delay(delayMs);
  }

  private dropEntries(entries: QueueEntry[], reason: string): void {
    this.droppedEvents += entries.length;
    this.lastError = reason;
    this.lastErrorAt = new Date().toISOString();
    this.lastFailureTs = Date.now();
  }

  private markRetry(message: string): void {
    this.retrying = true;
    this.retriedBatches += 1;
    this.lastError = message;
    this.lastErrorAt = new Date().toISOString();
    this.lastFailureTs = Date.now();
  }

  private markFailure(message: string): void {
    this.retrying = false;
    this.consecutiveFailures += 1;
    this.lastError = message;
    this.lastErrorAt = new Date().toISOString();
    this.lastFailureTs = Date.now();
  }
}

export class OtlpDeliveryManager {
  private readonly sinks: OtlpDeliverySink[];

  constructor(
    outputConfigs: OtlpOutputConfig[] | undefined,
    deliveryConfig: DeliveryConfig | undefined,
  ) {
    const resolvedOutputs = resolveOtlpOutputs(outputConfigs).filter((output) => output.enabled);
    const resolvedDelivery = normalizeDeliveryConfig(deliveryConfig);
    this.sinks = resolvedOutputs.map((output) => new OtlpDeliverySink(output, resolvedDelivery));
  }

  get isConfigured(): boolean {
    return this.sinks.length > 0;
  }

  async enqueue(event: CanonicalLogEvent): Promise<void> {
    if (this.sinks.length === 0) {
      return;
    }

    await Promise.all(this.sinks.map((sink) => sink.enqueue(event)));
  }

  async control(
    action: DeliveryControlAction,
    options: DeliveryControlOptions = {},
  ): Promise<DeliveryManagerControlResponse<OtlpOutputRuntimeState>> {
    const sinks = this.selectSinks(options.destinationId);
    if (sinks.length === 0) {
      throw new Error(
        options.destinationId
          ? `No OTLP delivery destination matched "${options.destinationId}"`
          : 'No OTLP delivery destinations are configured',
      );
    }

    const destinations: Array<DeliveryControlResult<OtlpOutputRuntimeState>> = [];
    for (const sink of sinks) {
      switch (action) {
        case 'pause':
          destinations.push(sink.pause());
          break;
        case 'resume':
          destinations.push(sink.resume());
          break;
        case 'flush':
          destinations.push(await sink.flush());
          break;
        case 'test':
          destinations.push(await sink.test());
          break;
      }
    }

    return { action, destinations };
  }

  getRuntimeState(): DeliveryManagerRuntimeState<OtlpOutputRuntimeState> {
    return {
      supportedActions: [...SUPPORTED_DELIVERY_ACTIONS],
      destinations: this.sinks.map((sink) => sink.getRuntimeState()),
    };
  }

  async close(): Promise<void> {
    await Promise.all(this.sinks.map((sink) => sink.close()));
  }

  private selectSinks(destinationId?: string): OtlpDeliverySink[] {
    if (!destinationId) {
      return [...this.sinks];
    }

    return this.sinks.filter((sink) => sink.matchesDestinationId(destinationId));
  }
}

function resolveOtlpOutput(config: OtlpOutputConfig, index: number): ResolvedOtlpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.otlp[${index}] requires "url"`);
  }

  return {
    id: config.id ?? `otlp-${index + 1}`,
    enabled: config.enabled !== false,
    protocol: config.protocol ?? 'http/json',
    url: config.url,
    headers: { ...(config.headers ?? {}) },
    timeoutMs: config.timeoutMs ?? 5000,
    compression: config.compression ?? 'none',
    resourceAttributes: { ...(config.resourceAttributes ?? {}) },
    scopeName: config.scopeName ?? DEFAULT_SCOPE_NAME,
    scopeVersion: config.scopeVersion ?? DEFAULT_SCOPE_VERSION,
  };
}

function toOtlpExportRequest(output: ResolvedOtlpOutputConfig, entries: QueueEntry[]): Record<string, unknown> {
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
      'telemetry.sdk.version': DEFAULT_SCOPE_VERSION,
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

function toOtlpLogRecord(event: CanonicalLogEvent): OtlpLogRecord {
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

function toAnyValue(value: unknown): OtlpAnyValue | undefined {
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

function normalizeTraceId(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  return /^[0-9a-f]{32}$/.test(normalized) ? normalized : undefined;
}

function normalizeSpanId(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  return /^[0-9a-f]{16}$/.test(normalized) ? normalized : undefined;
}

async function readResponseBody(response: Response): Promise<string> {
  try {
    return truncate(await response.text(), 512);
  } catch {
    return '';
  }
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}...`;
}

function createOtlpDiagnosticEvent(output: ResolvedOtlpOutputConfig): CanonicalLogEvent {
  const timestamp = new Date().toISOString();

  return {
    eventType: 'http.response',
    channel: 'http',
    outcome: 'success',
    message: 'PlugCore delivery diagnostic',
    level: 'info',
    timestamp,
    requestId: `delivery-test-${output.id}`,
    correlationId: `delivery-test-${output.id}`,
    method: 'POST',
    path: '/_plugcore/logging/delivery-test',
    url: '/_plugcore/logging/delivery-test',
    clientIp: '127.0.0.1',
    service: {
      serviceName: 'plugcore',
      serviceVersion: DEFAULT_SCOPE_VERSION,
      environment: process.env.NODE_ENV ?? 'development',
      hostname: 'plugcore',
    },
    enrichments: {
      'plugcore.delivery.test': true,
      'plugcore.delivery.destination_id': output.id,
      'plugcore.delivery.transport': 'otlp',
    },
  };
}
