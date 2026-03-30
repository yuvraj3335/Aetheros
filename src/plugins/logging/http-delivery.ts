import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import type { Agent } from 'undici';
import type {
  CompressionFormat,
  DeliveryConfig,
  DeliveryThresholdsConfig,
  DropRateThresholdConfig,
  HttpOutputConfig,
  HttpOutputFormat,
  HttpOutputProfile,
  OverflowPolicy,
  SeverityThresholdConfig,
} from './transports.js';
import { isDestinationTargeted, type DeliveryEnqueueOptions } from './delivery-targeting.js';
import {
  DEFAULT_DELIVERY_SPILLOVER_PATH,
  DeliverySpilloverStore,
  type DeliverySpilloverBatch,
  type DeliverySpilloverPayload,
  type DeliverySpilloverRuntimeState,
  type DeliverySpilloverScope,
} from './delivery-spillover.js';
import {
  cloneOutputRouting,
  intersectOutputRouting,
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
import {
  SUPPORTED_DELIVERY_ACTIONS,
  type DeliveryControlAction,
  type DeliveryControlOptions,
  type DeliveryControlResult,
  type DeliveryManagerControlResponse,
  type DeliveryManagerRuntimeState,
} from './delivery-controls.js';
import {
  buildLoggingVendorBatch,
  buildLoggingVendorPayload,
  listLoggingVendorProfileTypes,
  type LoggingVendorProfileEvent,
} from './vendor-profiles.js';
import {
  cloneValue,
  DEFAULT_PLUGCORE_SERVICE_VERSION,
  isPlainObject,
} from './shared.js';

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
  spillover: {
    enabled: boolean;
    path?: string;
    maxItems: number;
    maxBytes: number;
    purgeOnStartup: boolean;
  };
  thresholds: {
    queueDepthPct: {
      warning: number;
      critical: number;
    };
    spilloverDepthPct: {
      warning: number;
      critical: number;
    };
    consecutiveFailures: {
      warning: number;
      critical: number;
    };
    dropRatePct: {
      warning: number;
      critical: number;
      minEvents: number;
    };
    replayLagMs: {
      warning: number;
      critical: number;
    };
    degradedDestinations: {
      warning: number;
      critical: number;
    };
  };
}

export interface ResolvedHttpOutputConfig {
  id: string;
  enabled: boolean;
  ruleOnly?: boolean;
  profile: HttpOutputProfile;
  template?: string;
  defaultsApplied: boolean;
  routing: ResolvedOutputRouting;
  url: string;
  format: HttpOutputFormat;
  headers: Record<string, string>;
  auth?: TransportAuthRuntimeState;
  tls?: TransportTlsRuntimeState;
  secretPosture?: SecretPostureRuntimeState;
  profileConfig: Record<string, unknown>;
  timeoutMs: number;
  compression: CompressionFormat;
  dispatcher?: Agent;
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
  routing: ResolvedOutputRouting;
  auth?: TransportAuthRuntimeState;
  tls?: TransportTlsRuntimeState;
  secretPosture?: SecretPostureRuntimeState;
  template?: string;
  defaultsApplied: boolean;
  resolvedConfig: {
    format: HttpOutputFormat;
    compression: CompressionFormat;
    timeoutMs: number;
    headers: Record<string, string>;
    profileConfig: Record<string, unknown>;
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

export interface HttpDeliverySerializeContext<TEvent> {
  output: ResolvedHttpOutputConfig;
  event: TEvent;
}

export interface HttpDeliveryShouldEnqueueContext<TEvent> {
  output: ResolvedHttpOutputConfig;
  event: TEvent;
  routing: ResolvedOutputRouting;
}

export interface HttpDeliverySerializeBatchContext<TEvent> {
  output: ResolvedHttpOutputConfig;
  entries: QueueEntry<TEvent>[];
}

export interface HttpDeliveryManagerOptions<TEvent> {
  serializeEvent?: (context: HttpDeliverySerializeContext<TEvent>) => Record<string, unknown>;
  serializeBatch?: (context: HttpDeliverySerializeBatchContext<TEvent>) => {
    body: string | Buffer;
    contentType: string;
  };
  createDiagnosticEvent?: (output: ResolvedHttpOutputConfig) => TEvent;
  shouldEnqueue?: (context: HttpDeliveryShouldEnqueueContext<TEvent>) => boolean;
  scope?: Omit<DeliverySpilloverScope, 'destinationId'>;
}

const DEFAULT_RETRY_STATUS_CODES = [408, 429, 500, 502, 503, 504];
const CLOSE_TIMEOUT_MS = 2000;
const DATADOG_ALLOWED_SITES = new Set([
  'datadoghq.com',
  'us3.datadoghq.com',
  'us5.datadoghq.com',
  'datadoghq.eu',
  'ap1.datadoghq.com',
  'ap2.datadoghq.com',
  'ddog-gov.com',
]);

function clampPositiveInteger(value: number | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }

  return Math.max(1, Math.floor(value));
}

function resolveSpilloverPath(value: string | undefined): string {
  return value?.trim().length
    ? value
    : DEFAULT_DELIVERY_SPILLOVER_PATH;
}

function clampNonNegativeNumber(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.max(0, value);
}

function normalizeSeverityThreshold(
  config: SeverityThresholdConfig | undefined,
  defaults: { warning: number; critical: number },
  limits?: { max?: number },
): { warning: number; critical: number } {
  const max = limits?.max;
  const warning = clampNonNegativeNumber(config?.warning, defaults.warning);
  const critical = clampNonNegativeNumber(config?.critical, defaults.critical);
  const normalizedWarning = max === undefined ? warning : Math.min(max, warning);
  const normalizedCritical = max === undefined ? critical : Math.min(max, critical);

  return normalizedCritical >= normalizedWarning
    ? { warning: normalizedWarning, critical: normalizedCritical }
    : { warning: normalizedWarning, critical: normalizedWarning };
}

function normalizeDropRateThreshold(
  config: DropRateThresholdConfig | undefined,
): { warning: number; critical: number; minEvents: number } {
  const severity = normalizeSeverityThreshold(config, { warning: 1, critical: 5 }, { max: 100 });
  return {
    ...severity,
    minEvents: clampPositiveInteger(config?.minEvents, 100),
  };
}

function normalizeDeliveryThresholds(
  config: DeliveryThresholdsConfig | undefined,
): ResolvedDeliveryConfig['thresholds'] {
  return {
    queueDepthPct: normalizeSeverityThreshold(config?.queueDepthPct, { warning: 50, critical: 90 }, { max: 100 }),
    spilloverDepthPct: normalizeSeverityThreshold(config?.spilloverDepthPct, { warning: 1, critical: 10 }, { max: 100 }),
    consecutiveFailures: normalizeSeverityThreshold(config?.consecutiveFailures, { warning: 3, critical: 5 }),
    dropRatePct: normalizeDropRateThreshold(config?.dropRatePct),
    replayLagMs: normalizeSeverityThreshold(config?.replayLagMs, { warning: 300_000, critical: 1_800_000 }),
    degradedDestinations: normalizeSeverityThreshold(config?.degradedDestinations, { warning: 1, critical: 2 }),
  };
}

export function normalizeDeliveryConfig(config: DeliveryConfig | undefined): ResolvedDeliveryConfig {
  return {
    queue: {
      maxItems: clampPositiveInteger(config?.queue?.maxItems, 5000),
      maxBytes: clampPositiveInteger(config?.queue?.maxBytes, 20_000_000),
      overflow: config?.queue?.overflow ?? 'drop-oldest',
      blockTimeoutMs: config?.queue?.blockTimeoutMs ?? 250,
    },
    batch: {
      maxItems: clampPositiveInteger(config?.batch?.maxItems, 200),
      maxBytes: clampPositiveInteger(config?.batch?.maxBytes, 1_000_000),
      flushIntervalMs: config?.batch?.flushIntervalMs ?? 1000,
    },
    retry: {
      maxAttempts: clampPositiveInteger(config?.retry?.maxAttempts, 5),
      initialDelayMs: config?.retry?.initialDelayMs ?? 500,
      maxDelayMs: config?.retry?.maxDelayMs ?? 10_000,
      statusCodes: config?.retry?.statusCodes ?? DEFAULT_RETRY_STATUS_CODES,
    },
    spillover: {
      enabled: config?.spillover?.enabled === true,
      path: config?.spillover?.enabled === true || typeof config?.spillover?.path === 'string'
        ? resolveSpilloverPath(config?.spillover?.path)
        : undefined,
      maxItems: clampPositiveInteger(config?.spillover?.maxItems, 100_000),
      maxBytes: clampPositiveInteger(config?.spillover?.maxBytes, 500_000_000),
      purgeOnStartup: config?.spillover?.purgeOnStartup === true,
    },
    thresholds: normalizeDeliveryThresholds(config?.thresholds),
  };
}

export function resolveHttpOutputs(configs: HttpOutputConfig[] | undefined): ResolvedHttpOutputConfig[] {
  if (!Array.isArray(configs) || configs.length === 0) {
    return [];
  }

  return configs.map((config, index) => resolveHttpOutput(config, index));
}

class HttpDeliverySink<TEvent> {
  private queue: QueueEntry<TEvent>[] = [];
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

    if (this.spillover.hasItems && !this.paused && this.isReadyForDelivery()) {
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
        headers: sanitizeHeaderRecord(this.output.headers) ?? {},
        profileConfig: cloneValue(this.output.profileConfig),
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

  async flush(): Promise<DeliveryControlResult<HttpOutputRuntimeState>> {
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

  async replay(): Promise<DeliveryControlResult<HttpOutputRuntimeState>> {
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
      if (!this.closed && (this.queue.length > 0 || this.spillover.hasItems)) {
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

  private async sendBatchWithRetry(batch: BatchPayload<TEvent>, replaying = false): Promise<boolean> {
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
    this.lastError = message;
    this.lastErrorAt = new Date().toISOString();
    this.lastFailureTs = Date.now();
  }
}

export class HttpDeliveryManager<TEvent = Record<string, unknown>> {
  private readonly sinks: HttpDeliverySink<TEvent>[];
  private readonly dispatchers: Array<ResolvedHttpOutputConfig['dispatcher']>;

  constructor(
    outputConfigs: HttpOutputConfig[] | undefined,
    deliveryConfig: DeliveryConfig | undefined,
    options: HttpDeliveryManagerOptions<TEvent> = {},
  ) {
    const resolvedOutputs = resolveHttpOutputs(outputConfigs).filter((output) => output.enabled);
    const resolvedDelivery = normalizeDeliveryConfig(deliveryConfig);
    this.dispatchers = resolvedOutputs.map((output) => output.dispatcher);
    this.sinks = resolvedOutputs.map((output) => new HttpDeliverySink(output, resolvedDelivery, options));
  }

  get isConfigured(): boolean {
    return this.sinks.length > 0;
  }

  async enqueue(event: TEvent, targeting?: DeliveryEnqueueOptions): Promise<void> {
    if (this.sinks.length === 0) {
      return;
    }

    await Promise.all(this.sinks.map((sink) => sink.enqueue(event, targeting)));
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

  getRuntimeState(): DeliveryManagerRuntimeState<HttpOutputRuntimeState> {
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

  private selectSinks(destinationId?: string): HttpDeliverySink<TEvent>[] {
    if (!destinationId) {
      return this.sinks.filter((sink) => !sink.isRuleOnly());
    }

    return this.sinks.filter((sink) => sink.matchesDestinationId(destinationId));
  }
}

function resolveHttpOutput(config: HttpOutputConfig, index: number): ResolvedHttpOutputConfig {
  const profile = config.profile ?? 'generic';
  const enabled = config.enabled !== false;
  const profiles = listLoggingVendorProfileTypes();

  if (!profiles.builtIn.includes(profile) && !profiles.custom.includes(profile)) {
    throw new Error(`logging.outputs.http[${index}] references unknown vendor profile "${profile}"`);
  }

  if (profile === 'datadog') {
    return resolveDatadogOutput(config, index, enabled);
  }

  if (profile === 'splunk-hec') {
    return resolveSplunkHecOutput(config, index, enabled);
  }

  if (profile === 'elastic') {
    return resolveElasticOutput(config, index, enabled);
  }

  if (profile === 'loki') {
    return resolveLokiOutput(config, index, enabled);
  }

  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] requires "url" for the ${profile} profile`);
  }

  return resolveGenericHttpOutput(config, index, enabled, profile);
}

function resolveDatadogOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  const authConfig = resolveDatadogAuthConfig(config);
  if (!authConfig) {
    throw new Error(
      `logging.outputs.http[${index}] datadog profile requires auth or datadog.apiKey/datadog.apiKeyEnv`,
    );
  }

  const url = config.url ?? `https://http-intake.logs.${
    resolveDatadogSite(config.datadog?.site, `logging.outputs.http[${index}].datadog.site`)
  }/api/v2/logs`;
  const format = config.format ?? 'json-array';
  if (format !== 'json-array') {
    throw new Error(`logging.outputs.http[${index}] datadog profile only supports format "json-array"`);
  }

  const profileConfig = {
    source: config.datadog?.source ?? 'plugcore',
    service: config.datadog?.service,
    host: config.datadog?.host,
    tags: [...(config.datadog?.tags ?? [])],
    ...toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
  };

  return {
    ...resolveBaseHttpOutput(config, index, enabled, 'datadog', url, format, authConfig),
    id: config.id ?? `datadog-${index + 1}`,
    profile: 'datadog',
    datadog: {
      source: typeof profileConfig.source === 'string' ? profileConfig.source : 'plugcore',
      service: typeof profileConfig.service === 'string' ? profileConfig.service : undefined,
      host: typeof profileConfig.host === 'string' ? profileConfig.host : undefined,
      tags: Array.isArray(profileConfig.tags)
        ? profileConfig.tags.filter((tag): tag is string => typeof tag === 'string')
        : [],
    },
    profileConfig,
  };
}

function resolveSplunkHecOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] splunk-hec profile requires "url"`);
  }

  const format = config.format ?? 'ndjson';
  if (format !== 'ndjson') {
    throw new Error(`logging.outputs.http[${index}] splunk-hec profile only supports format "ndjson"`);
  }

  if (!config.auth && !hasAuthorizationHeader(config.headers)) {
    throw new Error(
      `logging.outputs.http[${index}] splunk-hec profile requires auth or an authorization header`,
    );
  }

  return {
    ...resolveBaseHttpOutput(config, index, enabled, 'splunk-hec', config.url, format, config.auth),
    id: config.id ?? `splunk-hec-${index + 1}`,
    profile: 'splunk-hec',
    profileConfig: {
      source: 'plugcore',
      sourcetype: '_json',
      ...toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
    },
  };
}

function resolveElasticOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] elastic profile requires "url"`);
  }

  const format = config.format ?? 'ndjson';
  if (format !== 'ndjson') {
    throw new Error(`logging.outputs.http[${index}] elastic profile only supports format "ndjson"`);
  }

  return {
    ...resolveBaseHttpOutput(config, index, enabled, 'elastic', config.url, format, config.auth),
    id: config.id ?? `elastic-${index + 1}`,
    profile: 'elastic',
    profileConfig: normalizeElasticProfileConfig(
      toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
      `logging.outputs.http[${index}].profileConfig`,
    ),
  };
}

function resolveLokiOutput(config: HttpOutputConfig, index: number, enabled: boolean): ResolvedHttpOutputConfig {
  if (!config.url) {
    throw new Error(`logging.outputs.http[${index}] loki profile requires "url"`);
  }

  const format = config.format ?? 'json';
  if (format !== 'json') {
    throw new Error(`logging.outputs.http[${index}] loki profile only supports format "json"`);
  }

  const profileConfig = normalizeLokiProfileConfig(
    toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
    `logging.outputs.http[${index}].profileConfig`,
  );
  const headers = profileConfig.tenantId && !hasHeader(config.headers, 'x-scope-orgid')
    ? {
      ...(config.headers ?? {}),
      'x-scope-orgid': profileConfig.tenantId,
    }
    : config.headers;

  return {
    ...resolveBaseHttpOutput(
      {
        ...config,
        headers,
      },
      index,
      enabled,
      'loki',
      config.url,
      format,
      config.auth,
    ),
    id: config.id ?? `loki-${index + 1}`,
    profile: 'loki',
    profileConfig,
  };
}

function resolveGenericHttpOutput(
  config: HttpOutputConfig,
  index: number,
  enabled: boolean,
  profile: HttpOutputProfile,
): ResolvedHttpOutputConfig {
  const format = config.format ?? 'json-array';
  if (format === 'json') {
    throw new Error(`logging.outputs.http[${index}].format "json" is reserved for partner profiles with custom batch serialization`);
  }

  return {
    ...resolveBaseHttpOutput(
      config,
      index,
      enabled,
      profile,
      config.url!,
      format,
      config.auth,
    ),
    id: config.id ?? `http-${index + 1}`,
    profile,
    profileConfig: toProfileConfig(config.profileConfig, `logging.outputs.http[${index}].profileConfig`),
  };
}

function resolveBaseHttpOutput(
  config: HttpOutputConfig,
  index: number,
  enabled: boolean,
  profile: HttpOutputProfile,
  url: string,
  format: HttpOutputFormat,
  authConfig: HttpOutputConfig['auth'],
): Omit<ResolvedHttpOutputConfig, 'id' | 'profile' | 'profileConfig' | 'datadog'> {
  assertValidHttpUrl(url, `logging.outputs.http[${index}].url`);
  assertValidHttpFormat(format, `logging.outputs.http[${index}].format`);
  assertValidCompression(config.compression, `logging.outputs.http[${index}].compression`);
  assertValidTimeout(config.timeoutMs, `logging.outputs.http[${index}].timeoutMs`);

  const authRequired = profile === 'datadog'
    || (profile === 'splunk-hec' && !hasAuthorizationHeader(config.headers));
  const resolvedTransport = prepareTransportAuthHeaders(
    config.headers,
    authConfig,
    `logging.outputs.http[${index}]`,
    { required: authRequired },
  );
  const resolvedTls = prepareTransportTls(url, config.tls, `logging.outputs.http[${index}]`);
  const secretPosture = combineSecretComponentPostures(
    resolvedTransport.posture,
    resolvedTls?.posture,
  );

  return {
    enabled,
    ruleOnly: config.__ruleOnly === true,
    template: config.__resolvedFrom?.template ?? config.template,
    defaultsApplied: config.__resolvedFrom?.defaultsApplied === true,
    routing: normalizeOutputRouting(config.routing),
    url,
    format,
    headers: resolvedTransport.headers,
    auth: resolvedTransport.auth,
    tls: resolvedTls?.summary,
    secretPosture,
    timeoutMs: config.timeoutMs ?? 5000,
    compression: config.compression ?? 'none',
    dispatcher: resolvedTls?.dispatcher,
  };
}

function resolveDatadogAuthConfig(config: HttpOutputConfig): HttpOutputConfig['auth'] | undefined {
  if (config.auth) {
    if (config.datadog?.apiKey || config.datadog?.apiKeyEnv) {
      throw new Error('logging.outputs.http datadog auth cannot combine auth with datadog.apiKey/datadog.apiKeyEnv');
    }

    return config.auth;
  }

  return {
    type: 'header',
    header: 'dd-api-key',
    value: config.datadog?.apiKey,
    valueEnv: config.datadog?.apiKeyEnv,
  };
}

function resolveDatadogSite(value: string | undefined, label: string): string {
  const site = value?.trim().toLowerCase() ?? 'datadoghq.com';
  if (DATADOG_ALLOWED_SITES.has(site)) {
    return site;
  }

  throw new Error(`${label} must be one of: ${[...DATADOG_ALLOWED_SITES].join(', ')}`);
}

function hasAuthorizationHeader(headers: Record<string, string> | undefined): boolean {
  return hasHeader(headers, 'authorization');
}

function hasHeader(headers: Record<string, string> | undefined, name: string): boolean {
  if (!headers) {
    return false;
  }

  return Object.keys(headers).some((header) => header.toLowerCase() === name.toLowerCase());
}

function assertValidHttpFormat(value: string | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (value !== 'json' && value !== 'json-array' && value !== 'ndjson') {
    throw new Error(`${label} must be "json", "json-array", or "ndjson"`);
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

function normalizeElasticProfileConfig(
  value: Record<string, unknown>,
  label: string,
): {
  action: 'create' | 'index';
  index: string;
  pipeline?: string;
  dataStream?: {
    type: string;
    dataset: string;
    namespace: string;
  };
} {
  const action = value.action;
  if (action !== undefined && action !== 'create' && action !== 'index') {
    throw new Error(`${label}.action must be "create" or "index" when provided`);
  }

  const pipeline = value.pipeline;
  if (pipeline !== undefined && (typeof pipeline !== 'string' || pipeline.trim().length === 0)) {
    throw new Error(`${label}.pipeline must be a non-empty string when provided`);
  }

  const index = value.index;
  if (index !== undefined && (typeof index !== 'string' || index.trim().length === 0)) {
    throw new Error(`${label}.index must be a non-empty string when provided`);
  }

  const dataStream = value.dataStream;
  if (dataStream !== undefined && !isPlainObject(dataStream)) {
    throw new Error(`${label}.dataStream must be an object when provided`);
  }

  if (dataStream && index) {
    throw new Error(`${label} cannot set both "index" and "dataStream"`);
  }

  const normalizedDataStream = dataStream ? normalizeElasticDataStreamConfig(dataStream, `${label}.dataStream`) : undefined;

  return {
    action: action === 'index' ? 'index' : 'create',
    index: typeof index === 'string'
      ? index.trim()
      : normalizedDataStream
        ? `${normalizedDataStream.type}-${normalizedDataStream.dataset}-${normalizedDataStream.namespace}`
        : 'plugcore-logs',
    pipeline: typeof pipeline === 'string' ? pipeline.trim() : undefined,
    dataStream: normalizedDataStream,
  };
}

function normalizeElasticDataStreamConfig(
  value: Record<string, unknown>,
  label: string,
): {
  type: string;
  dataset: string;
  namespace: string;
} {
  const dataset = value.dataset;
  if (typeof dataset !== 'string' || dataset.trim().length === 0) {
    throw new Error(`${label}.dataset must be a non-empty string`);
  }

  const type = value.type;
  if (type !== undefined && (typeof type !== 'string' || type.trim().length === 0)) {
    throw new Error(`${label}.type must be a non-empty string when provided`);
  }

  const namespace = value.namespace;
  if (namespace !== undefined && (typeof namespace !== 'string' || namespace.trim().length === 0)) {
    throw new Error(`${label}.namespace must be a non-empty string when provided`);
  }

  return {
    type: typeof type === 'string' ? type.trim() : 'logs',
    dataset: dataset.trim(),
    namespace: typeof namespace === 'string' ? namespace.trim() : 'default',
  };
}

function normalizeLokiProfileConfig(
  value: Record<string, unknown>,
  label: string,
): {
  tenantId?: string;
  lineFormat: 'json' | 'message';
  includeDefaultLabels: boolean;
  labels?: Record<string, string | number | boolean>;
  labelFields?: Record<string, string>;
} {
  const tenantId = value.tenantId;
  if (tenantId !== undefined && (typeof tenantId !== 'string' || tenantId.trim().length === 0)) {
    throw new Error(`${label}.tenantId must be a non-empty string when provided`);
  }

  const lineFormat = value.lineFormat;
  if (lineFormat !== undefined && lineFormat !== 'json' && lineFormat !== 'message') {
    throw new Error(`${label}.lineFormat must be "json" or "message" when provided`);
  }

  const includeDefaultLabels = value.includeDefaultLabels;
  if (includeDefaultLabels !== undefined && typeof includeDefaultLabels !== 'boolean') {
    throw new Error(`${label}.includeDefaultLabels must be a boolean when provided`);
  }

  const labels = value.labels;
  if (labels !== undefined && !isPlainObject(labels)) {
    throw new Error(`${label}.labels must be an object of scalar values when provided`);
  }
  if (labels && !Object.values(labels).every((entry) => (
    typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean'
  ))) {
    throw new Error(`${label}.labels must be an object of scalar values when provided`);
  }

  const labelFields = value.labelFields;
  if (labelFields !== undefined && !isPlainObject(labelFields)) {
    throw new Error(`${label}.labelFields must be an object of source-field mappings when provided`);
  }

  if (labelFields) {
    for (const [sourceField, labelName] of Object.entries(labelFields)) {
      if (sourceField.trim().length === 0) {
        throw new Error(`${label}.labelFields cannot contain an empty source field`);
      }

      if (typeof labelName !== 'string' || labelName.trim().length === 0) {
        throw new Error(`${label}.labelFields.${sourceField} must be a non-empty label name`);
      }

      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(labelName.trim())) {
        throw new Error(`${label}.labelFields.${sourceField} must be a valid Loki label name`);
      }
    }
  }

  return {
    tenantId: typeof tenantId === 'string' ? tenantId.trim() : undefined,
    lineFormat: lineFormat === 'message' ? 'message' : 'json',
    includeDefaultLabels: includeDefaultLabels !== false,
    labels: labels ? Object.fromEntries(
      Object.entries(labels).map(([key, entry]) => [key, entry as string | number | boolean]),
    ) : undefined,
    labelFields: labelFields
      ? Object.fromEntries(Object.entries(labelFields).map(([sourceField, labelName]) => [sourceField.trim(), String(labelName).trim()]))
      : undefined,
  };
}

function toProfileConfig(value: Record<string, unknown> | undefined, label: string): Record<string, unknown> {
  if (value === undefined) {
    return {};
  }

  if (!isPlainObject(value)) {
    throw new Error(`${label} must be an object when provided`);
  }

  return { ...value };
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
    msg: 'PlugCore delivery diagnostic',
    eventType: 'plugcore.delivery.test',
    outcome: 'success',
    timestamp: new Date().toISOString(),
    requestId: `delivery-test-${output.id}`,
    correlationId: `delivery-test-${output.id}`,
    serviceName: 'plugcore',
    serviceVersion: DEFAULT_PLUGCORE_SERVICE_VERSION,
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

  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not include username/password credentials in the URL`);
  }
}
