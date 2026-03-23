import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import type { CompressionFormat, DeliveryConfig, HttpOutputConfig, HttpOutputFormat, HttpOutputProfile, OverflowPolicy } from './transports.js';
import {
  SUPPORTED_DELIVERY_ACTIONS,
  type DeliveryControlAction,
  type DeliveryControlOptions,
  type DeliveryControlResult,
  type DeliveryManagerControlResponse,
  type DeliveryManagerRuntimeState,
} from './delivery-controls.js';
import { buildLoggingVendorPayload } from './vendor-profiles.js';

export interface ResolvedDeliveryConfig {
  queue: {
    maxItems: number;
    maxBytes: number;
    overflow: OverflowPolicy;
    blockTimeoutMs: number;
  };
  batch: {
    maxItems: number;
    maxBytes: number;
    flushIntervalMs: number;
  };
  retry: {
    maxAttempts: number;
    initialDelayMs: number;
    maxDelayMs: number;
    statusCodes: number[];
  };
}

export interface ResolvedHttpOutputConfig {
  id: string;
  enabled: boolean;
  profile: HttpOutputProfile;
  url: string;
  format: HttpOutputFormat;
  headers: Record<string, string>;
  timeoutMs: number;
  compression: CompressionFormat;
  datadog?: {
    source: string;
    service?: string;
    host?: string;
    tags: string[];
  };
}

export interface HttpOutputRuntimeState {
  id: string;
  profile: HttpOutputProfile;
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
  encoded: string;
  bytes: number;
  enqueuedAt: number;
}

interface BatchPayload {
  entries: QueueEntry[];
  body: string | Buffer;
  headers: Record<string, string>;
}

export interface HttpDeliverySerializeContext<TEvent> {
  output: ResolvedHttpOutputConfig;
  event: TEvent;
}

export interface HttpDeliveryManagerOptions<TEvent> {
  serializeEvent?: (context: HttpDeliverySerializeContext<TEvent>) => Record<string, unknown>;
  createDiagnosticEvent?: (output: ResolvedHttpOutputConfig) => TEvent;
}

const DEFAULT_RETRY_STATUS_CODES = [408, 429, 500, 502, 503, 504];
const CLOSE_TIMEOUT_MS = 2000;

export function normalizeDeliveryConfig(config: DeliveryConfig | undefined): ResolvedDeliveryConfig {
  return {
    queue: {
      maxItems: config?.queue?.maxItems ?? 5000,
      maxBytes: config?.queue?.maxBytes ?? 20_000_000,
      overflow: config?.queue?.overflow ?? 'drop-oldest',
      blockTimeoutMs: config?.queue?.blockTimeoutMs ?? 250,
    },
    batch: {
      maxItems: config?.batch?.maxItems ?? 200,
      maxBytes: config?.batch?.maxBytes ?? 1_000_000,
      flushIntervalMs: config?.batch?.flushIntervalMs ?? 1000,
    },
    retry: {
      maxAttempts: config?.retry?.maxAttempts ?? 5,
      initialDelayMs: config?.retry?.initialDelayMs ?? 500,
      maxDelayMs: config?.retry?.maxDelayMs ?? 10_000,
      statusCodes: config?.retry?.statusCodes ?? DEFAULT_RETRY_STATUS_CODES,
    },
  };
}

export function resolveHttpOutputs(configs: HttpOutputConfig[] | undefined): ResolvedHttpOutputConfig[] {
  if (!Array.isArray(configs) || configs.length === 0) {
    return [];
  }

  return configs.map((config, index) => resolveHttpOutput(config, index));
}

class HttpDeliverySink<TEvent> {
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
    private readonly output: ResolvedHttpOutputConfig,
    private readonly delivery: ResolvedDeliveryConfig,
    private readonly options: HttpDeliveryManagerOptions<TEvent>,
  ) {}

  async enqueue(event: TEvent): Promise<void> {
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

  getRuntimeState(): HttpOutputRuntimeState {
    const oldestQueued = this.queue[0];

    return {
      id: this.output.id,
      profile: this.output.profile,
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

  matchesDestinationId(destinationId: string): boolean {
    return this.output.id === destinationId;
  }

  pause(): DeliveryControlResult<HttpOutputRuntimeState> {
    const changed = !this.paused;
    this.paused = true;
    this.retrying = false;
    this.clearFlushTimer();

    return this.buildControlResult(
      'pause',
      true,
      changed,
      changed
        ? 'Destination paused; events will continue to queue under the current overflow policy'
        : 'Destination was already paused',
    );
  }

  resume(): DeliveryControlResult<HttpOutputRuntimeState> {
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

  async flush(): Promise<DeliveryControlResult<HttpOutputRuntimeState>> {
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

  async test(): Promise<DeliveryControlResult<HttpOutputRuntimeState>> {
    this.lastTestAt = new Date().toISOString();

    try {
      const diagnostic = this.buildBatchPayload([
        this.serializeEvent(this.options.createDiagnosticEvent
          ? this.options.createDiagnosticEvent(this.output)
          : createHttpDiagnosticEvent(this.output) as TEvent),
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

  private serializeEvent(event: TEvent): QueueEntry {
    const payload = this.options.serializeEvent
      ? this.options.serializeEvent({ output: this.output, event })
      : defaultSerializeHttpEvent(this.output, event as Record<string, unknown>);
    const encoded = JSON.stringify(payload);

    return {
      encoded,
      bytes: Buffer.byteLength(encoded),
      enqueuedAt: Date.now(),
    };
  }

  private buildControlResult(
    action: DeliveryControlAction,
    ok: boolean,
    changed: boolean,
    message: string,
  ): DeliveryControlResult<HttpOutputRuntimeState> {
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
      if (!this.closed && this.queue.length > 0) {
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
      ...this.output.headers,
    };

    const serialized: string = this.output.format === 'ndjson'
      ? entries.map((entry) => entry.encoded).join('\n')
      : `[${entries.map((entry) => entry.encoded).join(',')}]`;

    headers['content-type'] = this.output.format === 'ndjson'
      ? 'application/x-ndjson'
      : 'application/json';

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

export class HttpDeliveryManager<TEvent = Record<string, unknown>> {
  private readonly sinks: HttpDeliverySink<TEvent>[];

  constructor(
    outputConfigs: HttpOutputConfig[] | undefined,
    deliveryConfig: DeliveryConfig | undefined,
    options: HttpDeliveryManagerOptions<TEvent> = {},
  ) {
    const resolvedOutputs = resolveHttpOutputs(outputConfigs).filter((output) => output.enabled);
    const resolvedDelivery = normalizeDeliveryConfig(deliveryConfig);
    this.sinks = resolvedOutputs.map((output) => new HttpDeliverySink(output, resolvedDelivery, options));
  }

  get isConfigured(): boolean {
    return this.sinks.length > 0;
  }

  async enqueue(event: TEvent): Promise<void> {
    if (this.sinks.length === 0) {
      return;
    }

    await Promise.all(this.sinks.map((sink) => sink.enqueue(event)));
  }

  async control(
    action: DeliveryControlAction,
    options: DeliveryControlOptions = {},
  ): Promise<DeliveryManagerControlResponse<HttpOutputRuntimeState>> {
    const sinks = this.selectSinks(options.destinationId);
    if (sinks.length === 0) {
      throw new Error(
        options.destinationId
          ? `No HTTP delivery destination matched "${options.destinationId}"`
          : 'No HTTP delivery destinations are configured',
      );
    }

    const destinations: DeliveryControlResult<HttpOutputRuntimeState>[] = [];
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

  getRuntimeState(): DeliveryManagerRuntimeState<HttpOutputRuntimeState> {
    return {
      supportedActions: [...SUPPORTED_DELIVERY_ACTIONS],
      destinations: this.sinks.map((sink) => sink.getRuntimeState()),
    };
  }

  async close(): Promise<void> {
    await Promise.all(this.sinks.map((sink) => sink.close()));
  }

  private selectSinks(destinationId?: string): HttpDeliverySink<TEvent>[] {
    if (!destinationId) {
      return [...this.sinks];
    }

    return this.sinks.filter((sink) => sink.matchesDestinationId(destinationId));
  }
}

function resolveHttpOutput(config: HttpOutputConfig, index: number): ResolvedHttpOutputConfig {
  const profile = config.profile ?? 'generic';
  const enabled = config.enabled !== false;

  if (profile === 'datadog') {
    return resolveDatadogOutput(config, index, enabled);
  }

  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] requires "url" for the generic profile`);
  }

  return {
    id: config.id ?? `http-${index + 1}`,
    enabled,
    profile,
    url: config.url,
    format: config.format ?? 'json-array',
    headers: { ...(config.headers ?? {}) },
    timeoutMs: config.timeoutMs ?? 5000,
    compression: config.compression ?? 'none',
  };
}

function resolveDatadogOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  const site = config.datadog?.site ?? 'datadoghq.com';
  const apiKey = config.datadog?.apiKey ?? readEnv(config.datadog?.apiKeyEnv);
  if (!apiKey) {
    throw new Error(`logging.outputs.http[${index}] datadog profile requires datadog.apiKey or datadog.apiKeyEnv`);
  }

  const url = config.url ?? `https://http-intake.logs.${site}/api/v2/logs`;
  const format = config.format ?? 'json-array';
  if (format !== 'json-array') {
    throw new Error(`logging.outputs.http[${index}] datadog profile only supports format "json-array"`);
  }

  return {
    id: config.id ?? `datadog-${index + 1}`,
    enabled,
    profile: 'datadog',
    url,
    format,
    headers: {
      'dd-api-key': apiKey,
      ...(config.headers ?? {}),
    },
    timeoutMs: config.timeoutMs ?? 5000,
    compression: config.compression ?? 'none',
    datadog: {
      source: config.datadog?.source ?? 'plugcore',
      service: config.datadog?.service,
      host: config.datadog?.host,
      tags: [...(config.datadog?.tags ?? [])],
    },
  };
}

function readEnv(name: string | undefined): string | undefined {
  if (!name) {
    return undefined;
  }

  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
}

function defaultSerializeHttpEvent(
  output: ResolvedHttpOutputConfig,
  event: Record<string, unknown>,
): Record<string, unknown> {
  return buildLoggingVendorPayload(output.profile, {
    sinkId: output.id,
    event: {
      shaped: event,
    },
    config: output.datadog ? {
      source: output.datadog.source,
      service: output.datadog.service,
      host: output.datadog.host,
      tags: [...output.datadog.tags],
    } : {},
  });
}

function createHttpDiagnosticEvent(output: ResolvedHttpOutputConfig): Record<string, unknown> {
  return {
    msg: 'PlugCore delivery diagnostic',
    eventType: 'plugcore.delivery.test',
    outcome: 'success',
    timestamp: new Date().toISOString(),
    requestId: `delivery-test-${output.id}`,
    correlationId: `delivery-test-${output.id}`,
    serviceName: 'plugcore',
    serviceVersion: '4.0.0',
    environment: process.env.NODE_ENV ?? 'development',
    hostname: 'plugcore',
    diagnostic: {
      destinationId: output.id,
      profile: output.profile,
      kind: 'http-delivery',
    },
  };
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
