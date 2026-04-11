import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import type { Agent } from 'undici';
import { isDestinationTargeted, type DeliveryEnqueueOptions } from './delivery-targeting.js';
import {
  DeliverySpilloverStore,
  type DeliverySpilloverBatch,
  type DeliverySpilloverPayload,
} from './delivery-spillover.js';
import {
  cloneOutputRouting,
  intersectOutputRouting,
} from './routing.js';
import {
  sanitizeHeaderRecord,
} from './transport-auth.js';
import {
  cloneSecretPosture,
} from './secret-posture.js';
import {
  buildLoggingVendorBatch,
  buildLoggingVendorPayload,
  type LoggingVendorProfileEvent,
} from './vendor-profiles.js';
import { readResponseBody } from './delivery-utils.js';
import {
  cloneValue,
  DEFAULT_AETHEROS_SERVICE_VERSION,
} from './shared.js';
import type {
  DeliveryControlAction,
  DeliveryControlResult,
} from './delivery-controls.js';
import type {
  HttpDeliveryManagerOptions,
  HttpOutputRuntimeState,
  ResolvedDeliveryConfig,
  ResolvedHttpOutputConfig,
} from './http-delivery.js';

interface QueueEntry<TEvent> {
  event: TEvent;
  payload: Record<string, unknown>;
  encoded: string;
  bytes: number;
  enqueuedAt: number;
}

interface PersistedHttpQueueEntry {
  payload: Record<string, unknown>;
  encoded: string;
  bytes: number;
  enqueuedAt: number;
}

interface BatchPayload<TEvent> {
  entries: QueueEntry<TEvent>[];
  body: string | Buffer;
  headers: Record<string, string>;
}

type FlushResult = 'delivered' | 'failed' | 'stopped';

const DEFAULT_CLOSE_TIMEOUT_MS = 2_000;

export class HttpDeliverySink<TEvent> {
  private queue: QueueEntry<TEvent>[] = [];
  private queuedBytes = 0;
  private flushTimer: NodeJS.Timeout | null = null;
  private flushPromise: Promise<boolean> | null = null;
  private flushGeneration = 0;
  private closed = false;
  private retrying = false;
  private paused = false;
  private circuitBreakerOpen = false;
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
  private readonly spillover: DeliverySpilloverStore<PersistedHttpQueueEntry>;

  constructor(
    private readonly output: ResolvedHttpOutputConfig,
    private readonly delivery: ResolvedDeliveryConfig,
    private readonly options: HttpDeliveryManagerOptions<TEvent>,
  ) {
    this.spillover = new DeliverySpilloverStore<PersistedHttpQueueEntry>(
      delivery.spillover,
      {
        channel: options.scope?.channel ?? 'default',
        transport: options.scope?.transport ?? 'http',
        sinkId: options.scope?.sinkId,
        destinationId: output.id,
      },
    );

    if (this.spillover.hasItems && this.canDrainAutomatically()) {
      this.scheduleFlush();
    }

    if (!this.isReadyForDelivery() && this.output.secretPosture) {
      this.lastError = this.output.secretPosture.summary;
      this.lastErrorAt = new Date().toISOString();
      this.lastFailureTs = Date.now();
    }
  }

  async enqueue(event: TEvent, targeting?: DeliveryEnqueueOptions): Promise<void> {
    if (this.closed || !this.output.enabled) {
      return;
    }

    if (!isDestinationTargeted(targeting, this.output.id, this.output.ruleOnly === true)) {
      return;
    }

    const routing = targeting?.routingByDestinationId?.[this.output.id]
      ? intersectOutputRouting(this.output.routing, targeting.routingByDestinationId[this.output.id]!)
      : this.output.routing;

    if (this.options.shouldEnqueue && !this.options.shouldEnqueue({ output: this.output, event, routing })) {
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
      if (this.canDrainAutomatically()) {
        this.scheduleFlush();
      }
      return;
    }

    this.queue.push(entry);
    this.queuedBytes += entry.bytes;
    this.acceptedEvents += 1;

    if (!this.canDrainAutomatically()) {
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
        format: this.output.format,
        compression: this.output.compression,
        timeoutMs: this.output.timeoutMs,
        headers: sanitizeHeaderRecord(this.output.headers, [this.output.auth?.header ?? '']) ?? {},
        profileConfig: cloneValue(this.output.profileConfig),
      },
      health: this.resolveHealth(),
      paused: this.paused,
      circuitBreakerOpen: this.circuitBreakerOpen,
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

  async close(options: { flushTimeoutMs?: number } = {}): Promise<void> {
    this.closed = true;
    this.clearFlushTimer();

    if ((this.paused || this.circuitBreakerOpen || !this.isReadyForDelivery()) && !this.flushPromise && this.queue.length > 0) {
      await this.persistOrDrop(this.drainQueue(), 'delivery shutdown while paused');
      return;
    }

    if (this.queue.length === 0 && !this.flushPromise) {
      return;
    }

    const flushPromise = this.requestFlush();
    if (!flushPromise) {
      return;
    }

    const timedOut = await Promise.race([
      flushPromise.then(() => false),
      delay(options.flushTimeoutMs ?? DEFAULT_CLOSE_TIMEOUT_MS, true),
    ]);

    if (timedOut && this.queue.length > 0) {
      await this.persistOrDrop(this.drainQueue(), 'delivery shutdown flush timed out');
    }
  }

  matchesDestinationId(destinationId: string): boolean {
    return this.output.id === destinationId;
  }

  pause(): DeliveryControlResult<HttpOutputRuntimeState> {
    const changed = !this.paused;
    this.paused = true;
    this.retrying = false;
    this.invalidateFlushGeneration();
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
    const changed = this.paused || this.circuitBreakerOpen;
    const resetCircuitBreaker = this.circuitBreakerOpen;
    this.paused = false;
    this.circuitBreakerOpen = false;

    if (this.isReadyForDelivery() && (this.queue.length > 0 || this.spillover.hasItems)) {
      this.requestFlush();
    }

    return this.buildControlResult(
      'resume',
      true,
      changed,
      changed
        ? resetCircuitBreaker
          ? 'Destination resumed, the delivery circuit breaker was reset, and queued events are eligible to drain'
          : 'Destination resumed and any queued events are eligible to drain'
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

    if (this.circuitBreakerOpen) {
      return this.buildControlResult(
        'flush',
        false,
        false,
        'Delivery circuit breaker is open; resume the destination before forcing a flush',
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

    const flushPromise = this.requestFlush();
    const flushed = flushPromise ? await flushPromise : true;

    return this.buildControlResult(
      'flush',
      flushed,
      flushed,
      flushed
        ? 'Flush completed for the selected destination'
        : 'Flush stopped before the selected destination drained',
    );
  }

  async replay(): Promise<DeliveryControlResult<HttpOutputRuntimeState>> {
    if (this.paused) {
      return this.buildControlResult(
        'replay',
        false,
        false,
        'Destination is paused; resume it before replaying spillover',
      );
    }

    if (this.circuitBreakerOpen) {
      return this.buildControlResult(
        'replay',
        false,
        false,
        'Delivery circuit breaker is open; resume the destination before replaying spillover',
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

    const flushPromise = this.requestFlush();
    const replayed = flushPromise ? await flushPromise : true;

    return this.buildControlResult(
      'replay',
      replayed,
      replayed,
      replayed
        ? 'Replay completed for the selected destination'
        : 'Replay stopped before the selected destination drained',
    );
  }

  async purge(): Promise<DeliveryControlResult<HttpOutputRuntimeState>> {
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

  async test(): Promise<DeliveryControlResult<HttpOutputRuntimeState>> {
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
        this.serializeEvent(this.options.createDiagnosticEvent
          ? this.options.createDiagnosticEvent(this.output)
          : createHttpDiagnosticEvent(this.output) as TEvent),
      ]);
      const response = await this.sendBatch(diagnostic);
      if (!response.ok) {
        const body = await readResponseBody(response);
        const message = this.sanitizeErrorMessage(`Diagnostic failed with HTTP ${response.status}${body ? `: ${body}` : ''}`);
        this.lastTestStatus = 'failure';
        this.lastTestError = message;
        return this.buildControlResult('test', false, false, message);
      }

      this.lastTestStatus = 'success';
      this.lastTestError = undefined;
      return this.buildControlResult('test', true, false, 'Diagnostic request succeeded');
    } catch (error) {
      const message = this.sanitizeErrorMessage(error instanceof Error ? error.message : String(error));
      this.lastTestStatus = 'failure';
      this.lastTestError = message;
      return this.buildControlResult('test', false, false, `Diagnostic failed: ${message}`);
    }
  }

  private resolveHealth(): 'healthy' | 'retrying' | 'degraded' | 'paused' {
    if (this.paused) {
      return 'paused';
    }

    if (!this.isReadyForDelivery() || this.circuitBreakerOpen) {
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

  private serializeEvent(event: TEvent): QueueEntry<TEvent> {
    const payload = this.options.serializeEvent
      ? this.options.serializeEvent({ output: this.output, event })
      : defaultSerializeHttpEvent(this.output, event as Record<string, unknown>);
    const encoded = JSON.stringify(payload);

    return {
      event,
      payload,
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

  private async reserveCapacity(entry: QueueEntry<TEvent>): Promise<'queued' | 'spilled' | 'rejected'> {
    while (this.isQueueFull(entry.bytes)) {
      switch (this.delivery.queue.overflow) {
        case 'drop-oldest':
          await this.evictOldestUntilFits(entry.bytes);
          if (!this.isQueueFull(entry.bytes)) {
            return 'queued';
          }
          return await this.persistEntryDirectly(
            entry,
            'delivery queue overflow: unable to fit newest entry after spilling oldest entries',
          );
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
    const flushPromise = this.requestFlush();

    if (!this.isQueueFull(nextBytes)) {
      return;
    }

    const timeoutMs = this.delivery.queue.blockTimeoutMs;
    if (timeoutMs <= 0) {
      return;
    }

    if (!flushPromise) {
      await delay(timeoutMs);
      return;
    }

    await Promise.race([
      flushPromise.catch(() => undefined),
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

  private canDrainAutomatically(): boolean {
    return !this.paused && !this.circuitBreakerOpen && this.isReadyForDelivery();
  }

  private scheduleFlush(): void {
    if (
      this.flushTimer
      || this.closed
      || !this.canDrainAutomatically()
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

  private requestFlush(): Promise<boolean> | null {
    if (
      this.flushPromise
      || !this.canDrainAutomatically()
      || (this.queue.length === 0 && !this.spillover.hasItems)
    ) {
      return this.flushPromise;
    }

    this.clearFlushTimer();
    const generation = this.flushGeneration;
    const flushLoopPromise = this.flushLoop(generation);
    const trackedFlush = flushLoopPromise.finally(() => {
      if (this.flushPromise !== trackedFlush) {
        return;
      }

      this.flushPromise = null;
      if (!this.closed && (this.queue.length > 0 || this.spillover.hasItems)) {
        this.scheduleFlush();
      }
    });
    this.flushPromise = trackedFlush;

    return trackedFlush;
  }

  private async flushLoop(generation: number): Promise<boolean> {
    while (this.queue.length > 0 || this.spillover.hasItems) {
      if (!this.canContinueFlush(generation)) {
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

      const flushResult = await this.sendBatchWithRetry(batch, replayBatch !== null, generation);
      if (replayBatch) {
        if (flushResult === 'delivered') {
          const acknowledged = await this.spillover.ackBatch(replayBatch.spilloverBatch);
          if (!acknowledged) {
            this.spillover.endReplay(0);
            return false;
          }
          this.spillover.endReplay(replayBatch.entries.length);
        } else {
          this.spillover.endReplay(0);
        }
      } else if (flushResult === 'stopped') {
        await this.restoreInterruptedBatch(batch.entries, 'delivery flush stopped before the queue drained');
      }

      if (flushResult !== 'delivered') {
        return false;
      }
    }

    return true;
  }

  private takeQueueBatch(): BatchPayload<TEvent> {
    const entries: QueueEntry<TEvent>[] = [];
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
    entries: QueueEntry<TEvent>[];
    spilloverBatch: DeliverySpilloverBatch<PersistedHttpQueueEntry>;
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
        event: undefined as TEvent,
        payload: cloneValue(item.data.payload),
        encoded: item.data.encoded,
        bytes: item.data.bytes,
        enqueuedAt: item.data.enqueuedAt,
      })),
      spilloverBatch,
    };
  }

  private buildBatchPayload(entries: QueueEntry<TEvent>[]): BatchPayload<TEvent> {
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...this.output.headers,
    };

    const serializedBatch = this.options.serializeBatch
      ? this.options.serializeBatch({ output: this.output, entries })
      : defaultSerializeHttpBatch(this.output, entries);

    headers['content-type'] = serializedBatch.contentType;

    let body: string | Buffer = serializedBatch.body;
    if (this.output.compression === 'gzip') {
      const serialized = typeof body === 'string' ? body : body.toString('utf-8');
      body = gzipSync(serialized);
      headers['content-encoding'] = 'gzip';
      headers['content-length'] = String(body.length);
    } else {
      headers['content-length'] = String(typeof body === 'string'
        ? Buffer.byteLength(body)
        : body.length);
    }

    return { entries, body, headers };
  }

  private isReadyForDelivery(): boolean {
    return this.output.secretPosture?.ready !== false;
  }

  private async sendBatchWithRetry(
    batch: BatchPayload<TEvent>,
    replaying = false,
    generation = this.flushGeneration,
  ): Promise<FlushResult> {
    for (let attempt = 1; attempt <= this.delivery.retry.maxAttempts; attempt += 1) {
      if (!this.canContinueFlush(generation)) {
        return 'stopped';
      }

      this.lastAttemptAt = new Date().toISOString();

      try {
        const response = await this.sendBatch(batch);
        if (response.ok) {
          this.retrying = false;
          this.circuitBreakerOpen = false;
          this.consecutiveFailures = 0;
          this.sentEvents += batch.entries.length;
          this.lastSuccessAt = new Date().toISOString();
          this.lastSuccessTs = Date.now();
          this.lastError = undefined;
          return 'delivered';
        }

        const body = await readResponseBody(response);
        const message = this.sanitizeErrorMessage(`HTTP ${response.status}${body ? `: ${body}` : ''}`);
        if (!this.delivery.retry.statusCodes.includes(response.status) || attempt === this.delivery.retry.maxAttempts) {
          this.markFailure(message);
          this.failedBatches += 1;
          if (!replaying) {
            await this.persistOrDrop(batch.entries, message);
          }
          return 'failed';
        }

        this.markRetry(message);
        await this.waitForRetry(attempt);
      } catch (error) {
        if (!this.canContinueFlush(generation)) {
          return 'stopped';
        }

        const message = this.sanitizeErrorMessage(error instanceof Error ? error.message : String(error));
        if (attempt === this.delivery.retry.maxAttempts) {
          this.markFailure(message);
          this.failedBatches += 1;
          if (!replaying) {
            await this.persistOrDrop(batch.entries, message);
          }
          return 'failed';
        }

        this.markRetry(message);
        await this.waitForRetry(attempt);
      }
    }

    return 'failed';
  }

  private sanitizeErrorMessage(message: string): string {
    return this.output.sanitizeErrorMessage
      ? this.output.sanitizeErrorMessage(message)
      : message;
  }

  private async sendBatch(batch: BatchPayload<TEvent>): Promise<Response> {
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
    entry: QueueEntry<TEvent>,
    reason: string,
  ): Promise<'spilled' | 'rejected'> {
    const persisted = await this.spillover.storeMany([this.toSpilloverPayload(entry)], reason);
    return persisted.stored > 0 ? 'spilled' : 'rejected';
  }

  private async persistOrDrop(entries: QueueEntry<TEvent>[], reason: string): Promise<void> {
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

  private toSpilloverPayload(entry: QueueEntry<TEvent>): DeliverySpilloverPayload<PersistedHttpQueueEntry> {
    return {
      bytes: entry.bytes,
      data: {
        payload: cloneValue(entry.payload),
        encoded: entry.encoded,
        bytes: entry.bytes,
        enqueuedAt: entry.enqueuedAt,
      },
    };
  }

  private drainQueue(): QueueEntry<TEvent>[] {
    const entries = this.queue.splice(0);
    this.queuedBytes = 0;
    return entries;
  }

  private async restoreInterruptedBatch(entries: QueueEntry<TEvent>[], reason: string): Promise<void> {
    if (entries.length === 0) {
      return;
    }

    const additionalBytes = entries.reduce((total, entry) => total + entry.bytes, 0);
    if (
      (this.queue.length + entries.length) <= this.delivery.queue.maxItems
      && (this.queuedBytes + additionalBytes) <= this.delivery.queue.maxBytes
    ) {
      this.queue.unshift(...entries);
      this.queuedBytes += additionalBytes;
      return;
    }

    await this.persistOrDrop(entries, reason);
  }

  private dropEntries(entries: QueueEntry<TEvent>[], reason: string): void {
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
    if (this.consecutiveFailures >= this.delivery.retry.maxFailures) {
      this.circuitBreakerOpen = true;
      this.clearFlushTimer();
      this.lastError = `Delivery circuit breaker opened after ${this.consecutiveFailures} consecutive failures: ${message}`;
    } else {
      this.lastError = message;
    }
    this.lastErrorAt = new Date().toISOString();
    this.lastFailureTs = Date.now();
  }

  private invalidateFlushGeneration(): void {
    this.flushGeneration += 1;
  }

  private canContinueFlush(generation: number): boolean {
    return generation === this.flushGeneration && !this.paused && !this.circuitBreakerOpen && this.isReadyForDelivery();
  }
}

function defaultSerializeHttpBatch<TEvent>(
  output: ResolvedHttpOutputConfig,
  entries: QueueEntry<TEvent>[],
): {
  body: string;
  contentType: string;
} {
  return buildLoggingVendorBatch(output.profile, {
    sinkId: output.id,
    payloads: entries.map((entry) => cloneValue(entry.payload)),
    config: { ...output.profileConfig },
    format: output.format,
  });
}

function defaultSerializeHttpEvent(
  output: ResolvedHttpOutputConfig,
  event: Record<string, unknown> | LoggingVendorProfileEvent,
): Record<string, unknown> {
  return buildLoggingVendorPayload(output.profile, {
    sinkId: output.id,
    event: isLoggingVendorProfileEvent(event) ? event : { shaped: event },
    config: { ...output.profileConfig },
  });
}

function isLoggingVendorProfileEvent(value: Record<string, unknown> | LoggingVendorProfileEvent): value is LoggingVendorProfileEvent {
  return 'shaped' in value && typeof value.shaped === 'object' && value.shaped !== null;
}

function createHttpDiagnosticEvent(output: ResolvedHttpOutputConfig): Record<string, unknown> {
  return {
    msg: 'Aetheros delivery diagnostic',
    eventType: 'aetheros.delivery.test',
    outcome: 'success',
    timestamp: new Date().toISOString(),
    requestId: `delivery-test-${output.id}`,
    correlationId: `delivery-test-${output.id}`,
    serviceName: 'aetheros',
    serviceVersion: DEFAULT_AETHEROS_SERVICE_VERSION,
    environment: process.env.NODE_ENV ?? 'development',
    hostname: 'aetheros',
    diagnostic: {
      destinationId: output.id,
      profile: output.profile,
      kind: 'http-delivery',
    },
  };
}
