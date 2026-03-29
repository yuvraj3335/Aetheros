import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import type { Agent } from 'undici';
import type { CanonicalLogEvent } from '../logging.plugin.js';
import { isDestinationTargeted, type DeliveryEnqueueOptions } from './delivery-targeting.js';
import {
  DeliverySpilloverStore,
  type DeliverySpilloverBatch,
  type DeliverySpilloverPayload,
  type DeliverySpilloverRuntimeState,
  type DeliverySpilloverScope,
} from './delivery-spillover.js';
import {
  SUPPORTED_DELIVERY_ACTIONS,
  type DeliveryControlAction,
  type DeliveryControlOptions,
  type DeliveryControlResult,
  type DeliveryManagerControlResponse,
  type DeliveryManagerRuntimeState,
} from './delivery-controls.js';
import { normalizeDeliveryConfig, type ResolvedDeliveryConfig } from './http-delivery.js';
import {
  cloneOutputRouting,
  intersectOutputRouting,
  matchesOutputRouting,
  normalizeOutputRouting,
  type ResolvedOutputRouting,
} from './routing.js';
import {
  prepareTransportAuthHeaders,
  sanitizeHeaderRecord,
  type TransportAuthRuntimeState,
} from './transport-auth.js';
import {
  closeTransportDispatchers,
  prepareTransportTls,
  type TransportTlsRuntimeState,
} from './transport-security.js';
import {
  combineSecretComponentPostures,
  cloneSecretPosture,
  type SecretPostureRuntimeState,
} from './secret-posture.js';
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
  ruleOnly?: boolean;
  routing: ResolvedOutputRouting;
  template?: string;
  defaultsApplied: boolean;
  protocol: OtlpProtocol;
  url: string;
  headers: Record<string, string>;
  auth?: TransportAuthRuntimeState;
  tls?: TransportTlsRuntimeState;
  secretPosture?: SecretPostureRuntimeState;
  timeoutMs: number;
  compression: CompressionFormat;
  resourceAttributes: Record<string, TelemetryValue>;
  scopeName: string;
  scopeVersion: string;
  dispatcher?: Agent;
}

export interface OtlpOutputRuntimeState {
  id: string;
  protocol: OtlpProtocol;
  url: string;
  routing: ResolvedOutputRouting;
  auth?: TransportAuthRuntimeState;
  tls?: TransportTlsRuntimeState;
  secretPosture?: SecretPostureRuntimeState;
  template?: string;
  defaultsApplied: boolean;
  resolvedConfig: {
    compression: CompressionFormat;
    timeoutMs: number;
    headers: Record<string, string>;
    resourceAttributes: Record<string, TelemetryValue>;
    scopeName: string;
    scopeVersion: string;
  };
  health: 'healthy' | 'retrying' | 'degraded' | 'paused';
  paused: boolean;
  inFlight: boolean;
  queueSize: number;
  queuedBytes: number;
  oldestQueuedAt?: string;
  oldestQueuedAgeMs?: number;
  spillover: DeliverySpilloverRuntimeState;
  acceptedEvents: number;
  sentEvents: number;
  droppedEvents: number;
  retriedBatches: number;
  failedBatches: number;
  filteredEvents: number;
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

interface PersistedOtlpQueueEntry {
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
  private flushPromise: Promise<boolean> | null = null;
  private closed = false;
  private retrying = false;
  private paused = false;
  private acceptedEvents = 0;
  private sentEvents = 0;
  private droppedEvents = 0;
  private retriedBatches = 0;
  private failedBatches = 0;
  private filteredEvents = 0;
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
  private readonly spillover: DeliverySpilloverStore<PersistedOtlpQueueEntry>;

  constructor(
    private readonly output: ResolvedOtlpOutputConfig,
    private readonly delivery: ResolvedDeliveryConfig,
    scope: Omit<DeliverySpilloverScope, 'destinationId'>,
  ) {
    this.spillover = new DeliverySpilloverStore<PersistedOtlpQueueEntry>(
      delivery.spillover,
      {
        channel: scope.channel,
        transport: scope.transport,
        sinkId: scope.sinkId,
        destinationId: output.id,
      },
    );

    if (this.spillover.hasItems && !this.paused && this.isReadyForDelivery()) {
      this.scheduleFlush();
    }

    if (!this.isReadyForDelivery() && this.output.secretPosture) {
      this.lastError = this.output.secretPosture.summary;
      this.lastErrorAt = new Date().toISOString();
      this.lastFailureTs = Date.now();
    }
  }

  async enqueue(event: CanonicalLogEvent, targeting?: DeliveryEnqueueOptions): Promise<void> {
    if (this.closed || !this.output.enabled) {
      return;
    }

    if (!isDestinationTargeted(targeting, this.output.id, this.output.ruleOnly === true)) {
      return;
    }

    const routing = targeting?.routingByDestinationId?.[this.output.id]
      ? intersectOutputRouting(this.output.routing, targeting.routingByDestinationId[this.output.id]!)
      : this.output.routing;

    if (!matchesOutputRouting(routing, event)) {
      this.filteredEvents += 1;
      return;
    }

    const entry = this.serializeEvent(event);
    if (entry.bytes > this.delivery.batch.maxBytes) {
      this.dropEntries([entry], `event exceeds delivery.batch.maxBytes (${this.delivery.batch.maxBytes} bytes)`);
      return;
    }

    const outcome = await this.reserveCapacity(entry);
    if (outcome === 'rejected') {
      this.dropEntries([entry], 'delivery queue remained full');
      return;
    }

    if (outcome === 'spilled') {
      this.acceptedEvents += 1;
      if (!this.paused && this.isReadyForDelivery()) {
        this.scheduleFlush();
      }
      return;
    }

    this.queue.push(entry);
    this.queuedBytes += entry.bytes;
    this.acceptedEvents += 1;

    if (this.paused || !this.isReadyForDelivery()) {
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
      routing: cloneOutputRouting(this.output.routing),
      auth: this.output.auth ? {
        ...this.output.auth,
        sources: { ...this.output.auth.sources },
      } : undefined,
      tls: this.output.tls ? {
        ...this.output.tls,
        sources: { ...this.output.tls.sources },
      } : undefined,
      secretPosture: cloneSecretPosture(this.output.secretPosture),
      template: this.output.template,
      defaultsApplied: this.output.defaultsApplied,
      resolvedConfig: {
        compression: this.output.compression,
        timeoutMs: this.output.timeoutMs,
        headers: sanitizeHeaderRecord(this.output.headers) ?? {},
        resourceAttributes: cloneValue(this.output.resourceAttributes),
        scopeName: this.output.scopeName,
        scopeVersion: this.output.scopeVersion,
      },
      health: this.resolveHealth(),
      paused: this.paused,
      inFlight: this.flushPromise !== null,
      queueSize: this.queue.length,
      queuedBytes: this.queuedBytes,
      oldestQueuedAt: oldestQueued ? new Date(oldestQueued.enqueuedAt).toISOString() : undefined,
      oldestQueuedAgeMs: oldestQueued ? Date.now() - oldestQueued.enqueuedAt : undefined,
      spillover: this.spillover.getRuntimeState(),
      acceptedEvents: this.acceptedEvents,
      sentEvents: this.sentEvents,
      droppedEvents: this.droppedEvents,
      retriedBatches: this.retriedBatches,
      failedBatches: this.failedBatches,
      filteredEvents: this.filteredEvents,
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

  isRuleOnly(): boolean {
    return this.output.ruleOnly === true;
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

    if (this.isReadyForDelivery() && (this.queue.length > 0 || this.spillover.hasItems)) {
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

    if (!this.isReadyForDelivery()) {
      return this.buildControlResult(
        'flush',
        false,
        false,
        this.output.secretPosture?.summary ?? 'Secret references must be fixed before this destination can flush',
      );
    }

    if (this.queue.length === 0 && !this.flushPromise && !this.spillover.hasItems) {
      return this.buildControlResult(
        'flush',
        true,
        false,
        'Destination queue and spillover are already empty',
      );
    }

    this.requestFlush();
    const flushed = this.flushPromise ? await this.flushPromise : true;

    return this.buildControlResult(
      'flush',
      flushed,
      flushed,
      flushed
        ? 'Flush completed for the selected destination'
        : 'Flush stopped before the selected destination drained',
    );
  }

  async replay(): Promise<DeliveryControlResult<OtlpOutputRuntimeState>> {
    if (this.paused) {
      return this.buildControlResult(
        'replay',
        false,
        false,
        'Destination is paused; resume it before replaying spillover',
      );
    }

    if (!this.isReadyForDelivery()) {
      return this.buildControlResult(
        'replay',
        false,
        false,
        this.output.secretPosture?.summary ?? 'Secret references must be fixed before this destination can replay spillover',
      );
    }

    if (!this.delivery.spillover.enabled) {
      return this.buildControlResult(
        'replay',
        false,
        false,
        'Disk spillover is disabled for this destination',
      );
    }

    if (!this.spillover.hasItems && !this.flushPromise) {
      return this.buildControlResult(
        'replay',
        true,
        false,
        'No spooled events are waiting for replay',
      );
    }

    this.requestFlush();
    const replayed = this.flushPromise ? await this.flushPromise : true;

    return this.buildControlResult(
      'replay',
      replayed,
      replayed,
      replayed
        ? 'Replay completed for the selected destination'
        : 'Replay stopped before the selected destination drained',
    );
  }

  async purge(): Promise<DeliveryControlResult<OtlpOutputRuntimeState>> {
    if (!this.delivery.spillover.enabled) {
      return this.buildControlResult(
        'purge',
        false,
        false,
        'Disk spillover is disabled for this destination',
      );
    }

    if (this.flushPromise !== null) {
      return this.buildControlResult(
        'purge',
        false,
        false,
        'Destination is actively flushing; wait for delivery to settle before purging spillover',
      );
    }

    const purged = await this.spillover.purge();
    return this.buildControlResult(
      'purge',
      true,
      purged.purgedItems > 0,
      purged.purgedItems > 0
        ? `Purged ${purged.purgedItems} spooled events from disk spillover`
        : 'Disk spillover was already empty',
    );
  }

  async test(): Promise<DeliveryControlResult<OtlpOutputRuntimeState>> {
    this.lastTestAt = new Date().toISOString();

    if (!this.isReadyForDelivery()) {
      const message = this.output.secretPosture?.summary
        ?? 'Destination is not ready because secret references need attention';
      this.lastTestStatus = 'failure';
      this.lastTestError = message;
      return this.buildControlResult('test', false, false, message);
    }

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

    if ((this.paused || !this.isReadyForDelivery()) && !this.flushPromise && this.queue.length > 0) {
      await this.persistOrDrop(this.drainQueue(), 'delivery shutdown while paused');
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
      await this.persistOrDrop(this.drainQueue(), 'delivery shutdown flush timed out');
    }
  }

  private resolveHealth(): 'healthy' | 'retrying' | 'degraded' | 'paused' {
    if (this.paused) {
      return 'paused';
    }

    if (!this.isReadyForDelivery()) {
      return 'degraded';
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
    const snapshot = cloneValue(event);
    const enqueuedAt = Date.now();
    const encoded = JSON.stringify(toOtlpExportRequest(this.output, [{
      event: snapshot,
      bytes: 0,
      enqueuedAt,
    }]));
    return {
      event: snapshot,
      bytes: Buffer.byteLength(encoded),
      enqueuedAt,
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

  private async reserveCapacity(entry: QueueEntry): Promise<'queued' | 'spilled' | 'rejected'> {
    while (this.isQueueFull(entry.bytes)) {
      switch (this.delivery.queue.overflow) {
        case 'drop-oldest':
          await this.evictOldestUntilFits(entry.bytes);
          if (!this.isQueueFull(entry.bytes)) {
            return 'queued';
          }
          return 'rejected';
        case 'drop-newest':
          return await this.persistEntryDirectly(entry, 'delivery queue overflow: dropped newest');
        case 'block':
          await this.waitForQueueCapacity(entry.bytes);
          if (!this.isQueueFull(entry.bytes)) {
            return 'queued';
          }
          return await this.persistEntryDirectly(
            entry,
            `delivery queue remained full after waiting ${this.delivery.queue.blockTimeoutMs}ms under block overflow policy`,
          );
        default:
          return 'rejected';
      }
    }

    return 'queued';
  }

  private async waitForQueueCapacity(nextBytes: number): Promise<void> {
    this.requestFlush();

    if (!this.isQueueFull(nextBytes)) {
      return;
    }

    const timeoutMs = this.delivery.queue.blockTimeoutMs;
    if (timeoutMs <= 0) {
      return;
    }

    if (!this.flushPromise) {
      await delay(timeoutMs);
      return;
    }

    await Promise.race([
      this.flushPromise.catch(() => undefined),
      delay(timeoutMs),
    ]);
  }

  private isQueueFull(nextBytes: number): boolean {
    return this.queue.length >= this.delivery.queue.maxItems
      || (this.queuedBytes + nextBytes) > this.delivery.queue.maxBytes;
  }

  private async evictOldestUntilFits(nextBytes: number): Promise<void> {
    while (this.queue.length > 0 && this.isQueueFull(nextBytes)) {
      const oldest = this.queue.shift();
      if (!oldest) {
        break;
      }

      this.queuedBytes -= oldest.bytes;
      await this.persistOrDrop([oldest], 'delivery queue overflow: spilled oldest');
    }
  }

  private shouldFlushImmediately(): boolean {
    return this.queue.length >= this.delivery.batch.maxItems
      || this.queuedBytes >= this.delivery.batch.maxBytes;
  }

  private scheduleFlush(): void {
    if (
      this.flushTimer
      || this.closed
      || this.paused
      || !this.isReadyForDelivery()
      || (this.queue.length === 0 && !this.spillover.hasItems)
    ) {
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
    if (
      this.flushPromise
      || this.paused
      || !this.isReadyForDelivery()
      || (this.queue.length === 0 && !this.spillover.hasItems)
    ) {
      return;
    }

    this.clearFlushTimer();
    this.flushPromise = this.flushLoop().finally(() => {
      this.flushPromise = null;
      if (!this.closed && !this.paused && (this.queue.length > 0 || this.spillover.hasItems)) {
        this.scheduleFlush();
      }
    });
  }

  private async flushLoop(): Promise<boolean> {
    while (this.queue.length > 0 || this.spillover.hasItems) {
      if (this.paused) {
        return false;
      }

      const replayBatch = this.spillover.hasItems
        ? await this.takeReplayBatch()
        : null;
      const batch = replayBatch
        ? this.buildBatchPayload(replayBatch.entries)
        : this.takeQueueBatch();
      if (batch.entries.length === 0) {
        continue;
      }
      if (replayBatch) {
        this.spillover.beginReplay();
      }

      const delivered = await this.sendBatchWithRetry(batch, replayBatch !== null);
      if (replayBatch) {
        if (delivered) {
          await this.spillover.ackBatch(replayBatch.spilloverBatch);
          this.spillover.endReplay(replayBatch.entries.length);
        } else {
          this.spillover.endReplay(0);
        }
      }

      if (!delivered) {
        return false;
      }
    }

    return true;
  }

  private takeQueueBatch(): BatchPayload {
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

  private async takeReplayBatch(): Promise<{
    entries: QueueEntry[];
    spilloverBatch: DeliverySpilloverBatch<PersistedOtlpQueueEntry>;
  } | null> {
    const spilloverBatch = await this.spillover.loadBatch(
      this.delivery.batch.maxItems,
      this.delivery.batch.maxBytes,
    );
    if (spilloverBatch.items.length === 0) {
      return null;
    }

    return {
      entries: spilloverBatch.items.map((item) => ({
        event: cloneValue(item.data.event),
        bytes: item.data.bytes,
        enqueuedAt: item.data.enqueuedAt,
      })),
      spilloverBatch,
    };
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

  private isReadyForDelivery(): boolean {
    return this.output.secretPosture?.ready !== false;
  }

  private async sendBatchWithRetry(batch: BatchPayload, replaying = false): Promise<boolean> {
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
          if (!replaying) {
            await this.persistOrDrop(batch.entries, message);
          }
          return false;
        }

        this.markRetry(message);
        await this.waitForRetry(attempt);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (attempt === this.delivery.retry.maxAttempts) {
          this.markFailure(message);
          this.failedBatches += 1;
          if (!replaying) {
            await this.persistOrDrop(batch.entries, message);
          }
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
    const requestInit: RequestInit & { dispatcher?: Agent } = {
      method: 'POST',
      headers: batch.headers,
      body: typeof batch.body === 'string' ? batch.body : new Uint8Array(batch.body),
      dispatcher: this.output.dispatcher,
      signal: controller.signal,
    };

    try {
      return await fetch(this.output.url, requestInit);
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

  private async persistEntryDirectly(
    entry: QueueEntry,
    reason: string,
  ): Promise<'spilled' | 'rejected'> {
    const persisted = await this.spillover.storeMany([this.toSpilloverPayload(entry)], reason);
    return persisted.stored > 0 ? 'spilled' : 'rejected';
  }

  private async persistOrDrop(entries: QueueEntry[], reason: string): Promise<void> {
    if (entries.length === 0) {
      return;
    }

    const persisted = await this.spillover.storeMany(
      entries.map((entry) => this.toSpilloverPayload(entry)),
      reason,
    );
    if (persisted.rejected > 0) {
      const rejectedEntries = entries.slice(entries.length - persisted.rejected);
      this.dropEntries(rejectedEntries, reason);
    }
  }

  private toSpilloverPayload(entry: QueueEntry): DeliverySpilloverPayload<PersistedOtlpQueueEntry> {
    return {
      bytes: entry.bytes,
      data: {
        event: cloneValue(entry.event),
        bytes: entry.bytes,
        enqueuedAt: entry.enqueuedAt,
      },
    };
  }

  private drainQueue(): QueueEntry[] {
    const entries = this.queue.splice(0);
    this.queuedBytes = 0;
    return entries;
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
  private readonly dispatchers: Array<ResolvedOtlpOutputConfig['dispatcher']>;

  constructor(
    outputConfigs: OtlpOutputConfig[] | undefined,
    deliveryConfig: DeliveryConfig | undefined,
    scope: Omit<DeliverySpilloverScope, 'destinationId'> = {
      channel: 'default',
      transport: 'otlp',
    },
  ) {
    const resolvedOutputs = resolveOtlpOutputs(outputConfigs).filter((output) => output.enabled);
    const resolvedDelivery = normalizeDeliveryConfig(deliveryConfig);
    this.dispatchers = resolvedOutputs.map((output) => output.dispatcher);
    this.sinks = resolvedOutputs.map((output) => new OtlpDeliverySink(output, resolvedDelivery, scope));
  }

  get isConfigured(): boolean {
    return this.sinks.length > 0;
  }

  async enqueue(event: CanonicalLogEvent, targeting?: DeliveryEnqueueOptions): Promise<void> {
    if (this.sinks.length === 0) {
      return;
    }

    await Promise.all(this.sinks.map((sink) => sink.enqueue(event, targeting)));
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
        case 'replay':
          destinations.push(await sink.replay());
          break;
        case 'purge':
          destinations.push(await sink.purge());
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
      destinations: this.sinks
        .filter((sink) => !sink.isRuleOnly())
        .map((sink) => sink.getRuntimeState()),
    };
  }

  async close(): Promise<void> {
    await Promise.all(this.sinks.map((sink) => sink.close()));
    await closeTransportDispatchers(this.dispatchers);
  }

  private selectSinks(destinationId?: string): OtlpDeliverySink[] {
    if (!destinationId) {
      return this.sinks.filter((sink) => !sink.isRuleOnly());
    }

    return this.sinks.filter((sink) => sink.matchesDestinationId(destinationId));
  }
}

function resolveOtlpOutput(config: OtlpOutputConfig, index: number): ResolvedOtlpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.otlp[${index}] requires "url"`);
  }

  assertValidHttpUrl(config.url, `logging.outputs.otlp[${index}].url`);
  assertValidOtlpProtocol(config.protocol, `logging.outputs.otlp[${index}].protocol`);
  assertValidCompression(config.compression, `logging.outputs.otlp[${index}].compression`);
  assertValidTimeout(config.timeoutMs, `logging.outputs.otlp[${index}].timeoutMs`);
  const resolvedTransport = prepareTransportAuthHeaders(
    config.headers,
    config.auth,
    `logging.outputs.otlp[${index}]`,
  );
  const resolvedTls = prepareTransportTls(config.url, config.tls, `logging.outputs.otlp[${index}]`);
  const secretPosture = combineSecretComponentPostures(
    resolvedTransport.posture,
    resolvedTls?.posture,
  );

  return {
    id: config.id ?? `otlp-${index + 1}`,
    enabled: config.enabled !== false,
    ruleOnly: config.__ruleOnly === true,
    routing: normalizeOutputRouting(config.routing),
    template: config.__resolvedFrom?.template ?? config.template,
    defaultsApplied: config.__resolvedFrom?.defaultsApplied === true,
    protocol: config.protocol ?? 'http/json',
    url: config.url,
    headers: resolvedTransport.headers,
    auth: resolvedTransport.auth,
    tls: resolvedTls?.summary,
    secretPosture,
    timeoutMs: config.timeoutMs ?? 5000,
    compression: config.compression ?? 'none',
    resourceAttributes: { ...(config.resourceAttributes ?? {}) },
    scopeName: config.scopeName ?? DEFAULT_SCOPE_NAME,
    scopeVersion: config.scopeVersion ?? DEFAULT_SCOPE_VERSION,
    dispatcher: resolvedTls?.dispatcher,
  };
}

function assertValidOtlpProtocol(value: string | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (value !== 'http/json') {
    throw new Error(`${label} must be "http/json"`);
  }
}

function assertValidCompression(value: CompressionFormat | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (value !== 'none' && value !== 'gzip') {
    throw new Error(`${label} must be "none" or "gzip"`);
  }
}

function assertValidTimeout(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be >= 0`);
  }
}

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

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneValue(entry)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = cloneValue(entry);
    }
    return result as T;
  }

  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

function assertValidHttpUrl(value: string, label: string): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} must be a valid absolute http(s) URL`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label} must use http:// or https://`);
  }
}
