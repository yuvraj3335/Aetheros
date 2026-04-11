import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { sanitizePathSegment } from './shared.js';

export const DEFAULT_DELIVERY_SPILLOVER_PATH = './data/logging-spillover';
const SPILLOVER_LOCK_TIMEOUT_MS = 30_000;
const ACK_BATCH_DELETE_ATTEMPTS = 3;
const ACK_BATCH_RETRY_DELAY_MS = 25;

export interface ResolvedDeliverySpilloverConfig {
  enabled: boolean;
  path?: string;
  maxItems: number;
  maxBytes: number;
  purgeOnStartup: boolean;
}

export interface DeliverySpilloverScope {
  channel: 'default' | 'audit';
  transport: 'http' | 'otlp' | 'sinks';
  destinationId: string;
  sinkId?: string;
}

export interface DeliverySpilloverRuntimeState {
  enabled: boolean;
  path?: string;
  scope?: DeliverySpilloverScope;
  maxItems: number;
  maxBytes: number;
  purgeOnStartup: boolean;
  storedItems: number;
  storedBytes: number;
  remainingItems: number;
  remainingBytes: number;
  utilizationPct: number;
  replaying: boolean;
  recoveredItems: number;
  recoveredBytes: number;
  oldestStoredAt?: string;
  oldestStoredAgeMs?: number;
  newestStoredAt?: string;
  newestStoredAgeMs?: number;
  spooledEvents: number;
  replayedEvents: number;
  purgedEvents: number;
  rejectedEvents: number;
  lastSpillAt?: string;
  lastRecoveredAt?: string;
  lastReplayAt?: string;
  lastPurgeAt?: string;
  lastErrorAt?: string;
  lastError?: string;
}

export interface DeliverySpilloverPayload<TPayload> {
  data: TPayload;
  bytes: number;
}

interface PersistedSpilloverEnvelope<TPayload> {
  version: 1;
  storedAt: string;
  bytes: number;
  data: TPayload;
}

interface TrackedSpilloverFile {
  name: string;
  path: string;
  bytes: number;
  storedAt: string;
}

interface SpilloverLockWaiter {
  resolve: (release: () => void) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

export interface DeliverySpilloverBatchItem<TPayload> {
  handle: string;
  storedAt: string;
  bytes: number;
  data: TPayload;
}

export interface DeliverySpilloverBatch<TPayload> {
  items: DeliverySpilloverBatchItem<TPayload>[];
  totalBytes: number;
}

export interface DeliverySpilloverStoreResult {
  stored: number;
  rejected: number;
}

export interface DeliverySpilloverPurgeResult {
  purgedItems: number;
  purgedBytes: number;
}

export class DeliverySpilloverStore<TPayload> {
  private readonly directoryPath?: string;
  private readonly trackedFiles: TrackedSpilloverFile[] = [];
  private lockHeld = false;
  private readonly lockQueue: SpilloverLockWaiter[] = [];
  private sequence = 0;
  private storedItems = 0;
  private storedBytes = 0;
  private replaying = false;
  private recoveredItems = 0;
  private recoveredBytes = 0;
  private spooledEvents = 0;
  private replayedEvents = 0;
  private purgedEvents = 0;
  private rejectedEvents = 0;
  private lastSpillAt?: string;
  private lastRecoveredAt?: string;
  private lastReplayAt?: string;
  private lastPurgeAt?: string;
  private lastErrorAt?: string;
  private lastError?: string;

  constructor(
    private readonly config: ResolvedDeliverySpilloverConfig,
    private readonly scope: DeliverySpilloverScope,
  ) {
    this.directoryPath = config.enabled
      ? path.join(resolveSpilloverBasePath(config.path), ...buildScopePathSegments(scope))
      : undefined;

    this.initialize();
  }

  get hasItems(): boolean {
    return this.storedItems > 0;
  }

  getRuntimeState(): DeliverySpilloverRuntimeState {
    const oldestTracked = this.trackedFiles[0];
    const newestTracked = this.trackedFiles[this.trackedFiles.length - 1];
    return {
      enabled: this.config.enabled,
      path: this.directoryPath,
      scope: this.config.enabled ? { ...this.scope } : undefined,
      maxItems: this.config.maxItems,
      maxBytes: this.config.maxBytes,
      purgeOnStartup: this.config.purgeOnStartup,
      storedItems: this.storedItems,
      storedBytes: this.storedBytes,
      remainingItems: Math.max(0, this.config.maxItems - this.storedItems),
      remainingBytes: Math.max(0, this.config.maxBytes - this.storedBytes),
      utilizationPct: computeUtilizationPct(this.storedItems, this.storedBytes, this.config),
      replaying: this.replaying,
      recoveredItems: this.recoveredItems,
      recoveredBytes: this.recoveredBytes,
      oldestStoredAt: oldestTracked?.storedAt,
      oldestStoredAgeMs: readStoredAgeMs(oldestTracked?.storedAt),
      newestStoredAt: newestTracked?.storedAt,
      newestStoredAgeMs: readStoredAgeMs(newestTracked?.storedAt),
      spooledEvents: this.spooledEvents,
      replayedEvents: this.replayedEvents,
      purgedEvents: this.purgedEvents,
      rejectedEvents: this.rejectedEvents,
      lastSpillAt: this.lastSpillAt,
      lastRecoveredAt: this.lastRecoveredAt,
      lastReplayAt: this.lastReplayAt,
      lastPurgeAt: this.lastPurgeAt,
      lastErrorAt: this.lastErrorAt,
      lastError: this.lastError,
    };
  }

  async storeMany(
    payloads: DeliverySpilloverPayload<TPayload>[],
    reason: string,
  ): Promise<DeliverySpilloverStoreResult> {
    if (!this.config.enabled || !this.directoryPath || payloads.length === 0) {
      return { stored: 0, rejected: payloads.length };
    }

    try {
      return await this.withLock(async () => {
        let rejected = 0;

        for (const payload of payloads) {
          const envelope: PersistedSpilloverEnvelope<TPayload> = {
            version: 1,
            storedAt: new Date().toISOString(),
            bytes: Math.max(0, Math.floor(payload.bytes)),
            data: payload.data,
          };
          const serialized = JSON.stringify(envelope);
          const fileBytes = Buffer.byteLength(serialized);

          if (!this.hasCapacityFor(fileBytes)) {
            rejected += 1;
            this.rejectedEvents += 1;
            this.recordError(`Spillover capacity exceeded while handling ${reason}`);
            continue;
          }

          const fileName = this.buildFileName();
          const filePath = path.join(this.directoryPath!, fileName);

          try {
            await fs.promises.writeFile(filePath, serialized, 'utf8');
            this.trackedFiles.push({
              name: fileName,
              path: filePath,
              bytes: fileBytes,
              storedAt: envelope.storedAt,
            });
            this.trackedFiles.sort((left, right) => left.name.localeCompare(right.name));
            this.storedItems += 1;
            this.storedBytes += fileBytes;
            this.spooledEvents += 1;
            this.lastSpillAt = envelope.storedAt;
            this.lastError = undefined;
          } catch (error) {
            rejected += 1;
            this.rejectedEvents += 1;
            this.recordError(error instanceof Error ? error.message : String(error));
          }
        }

        return {
          stored: payloads.length - rejected,
          rejected,
        };
      });
    } catch (error) {
      this.rejectedEvents += payloads.length;
      this.recordError(error instanceof Error ? error.message : String(error));
      return { stored: 0, rejected: payloads.length };
    }
  }

  async loadBatch(
    maxItems: number,
    maxBytes: number,
  ): Promise<DeliverySpilloverBatch<TPayload>> {
    if (!this.config.enabled || !this.directoryPath || this.storedItems === 0) {
      return { items: [], totalBytes: 0 };
    }

    try {
      return await this.withLock(async () => {
        const items: DeliverySpilloverBatchItem<TPayload>[] = [];
        let totalBytes = 0;

        for (const file of [...this.trackedFiles]) {
          const parsed = await this.readTrackedFile(file);
          if (!parsed) {
            continue;
          }

          const nextBytes = totalBytes + parsed.bytes;
          if (items.length > 0 && (items.length >= maxItems || nextBytes > maxBytes)) {
            break;
          }

          items.push(parsed);
          totalBytes = nextBytes;

          if (items.length >= maxItems) {
            break;
          }
        }

        return { items, totalBytes };
      });
    } catch (error) {
      this.recordError(error instanceof Error ? error.message : String(error));
      return { items: [], totalBytes: 0 };
    }
  }

  async ackBatch(batch: DeliverySpilloverBatch<TPayload>): Promise<boolean> {
    if (!this.config.enabled || batch.items.length === 0) {
      return true;
    }

    return await this.withLock(async () => {
      let allDeleted = true;

      for (const item of batch.items) {
        const file = this.trackedFiles.find((candidate) => candidate.path === item.handle);
        const deleted = await this.deleteAckedFile(item.handle);
        if (deleted && file) {
          this.removeTrackedFile(file.path, false);
        }
        if (!deleted) {
          allDeleted = false;
          this.recordError(`Failed to remove acknowledged spillover file ${path.basename(item.handle)} after ${ACK_BATCH_DELETE_ATTEMPTS} attempts`);
        }
      }

      return allDeleted;
    });
  }

  async purge(): Promise<DeliverySpilloverPurgeResult> {
    if (!this.config.enabled || !this.directoryPath) {
      return { purgedItems: 0, purgedBytes: 0 };
    }

    return this.withLock(async () => {
      const tracked = [...this.trackedFiles];
      let purgedItems = 0;
      let purgedBytes = 0;
      let hadFailures = false;

      for (const item of tracked) {
        try {
          await fs.promises.rm(item.path, { force: true });
          purgedItems += 1;
          purgedBytes += item.bytes;
          this.removeTrackedFile(item.path, true);
        } catch (error) {
          hadFailures = true;
          this.recordError(error instanceof Error ? error.message : String(error));
        }
      }

      if (!hadFailures && purgedItems > 0) {
        this.lastError = undefined;
      }

      return { purgedItems, purgedBytes };
    });
  }

  beginReplay(): void {
    if (!this.config.enabled) {
      return;
    }

    this.replaying = true;
  }

  endReplay(replayedEvents = 0): void {
    if (!this.config.enabled) {
      return;
    }

    this.replaying = false;
    if (replayedEvents > 0) {
      this.replayedEvents += replayedEvents;
      this.lastReplayAt = new Date().toISOString();
      this.lastError = undefined;
    }
  }

  private initialize(): void {
    if (!this.config.enabled || !this.directoryPath) {
      return;
    }

    fs.mkdirSync(this.directoryPath, { recursive: true });

    if (this.config.purgeOnStartup) {
      const purged = purgeDirectorySync(this.directoryPath);
      this.purgedEvents += purged.items;
      this.lastPurgeAt = purged.items > 0 ? new Date().toISOString() : this.lastPurgeAt;
      return;
    }

    const files = fs.readdirSync(this.directoryPath)
      .filter((entry) => entry.endsWith('.json'))
      .sort((left, right) => left.localeCompare(right));

    for (const fileName of files) {
      const filePath = path.join(this.directoryPath, fileName);
      try {
        const stats = fs.statSync(filePath);
        if (!stats.isFile()) {
          continue;
        }

        this.trackedFiles.push({
          name: fileName,
          path: filePath,
          bytes: stats.size,
          storedAt: resolveTrackedFileStoredAt(fileName, stats),
        });
        this.storedItems += 1;
        this.storedBytes += stats.size;
        this.recoveredItems += 1;
        this.recoveredBytes += stats.size;
      } catch (error) {
        this.recordError(error instanceof Error ? error.message : String(error));
      }
    }

    if (this.recoveredItems > 0) {
      this.lastRecoveredAt = new Date().toISOString();
    }
  }

  private async readTrackedFile(
    file: TrackedSpilloverFile,
  ): Promise<DeliverySpilloverBatchItem<TPayload> | null> {
    try {
      const serialized = await fs.promises.readFile(file.path, 'utf8');
      const parsed = JSON.parse(serialized) as PersistedSpilloverEnvelope<TPayload>;
      if (parsed.version !== 1 || typeof parsed.storedAt !== 'string') {
        throw new Error(`Invalid spillover envelope in ${path.basename(file.path)}`);
      }

      return {
        handle: file.path,
        storedAt: parsed.storedAt,
        bytes: typeof parsed.bytes === 'number' && Number.isFinite(parsed.bytes) && parsed.bytes >= 0
          ? parsed.bytes
          : 0,
        data: parsed.data,
      };
    } catch (error) {
      await fs.promises.rm(file.path, { force: true }).catch(() => undefined);
      this.removeTrackedFile(file.path, true);
      this.recordError(error instanceof Error ? error.message : String(error));
      return null;
    }
  }

  private hasCapacityFor(nextBytes: number): boolean {
    return (this.storedItems + 1) <= this.config.maxItems
      && (this.storedBytes + nextBytes) <= this.config.maxBytes;
  }

  private buildFileName(): string {
    const timestamp = Date.now().toString().padStart(13, '0');
    const sequence = (this.sequence += 1).toString().padStart(6, '0');
    return `${timestamp}-${sequence}-${process.pid}.json`;
  }

  private removeTrackedFile(filePath: string, purgeCounted: boolean): void {
    const index = this.trackedFiles.findIndex((item) => item.path === filePath);
    if (index === -1) {
      return;
    }

    const [removed] = this.trackedFiles.splice(index, 1);
    this.storedItems = Math.max(0, this.storedItems - 1);
    this.storedBytes = Math.max(0, this.storedBytes - removed.bytes);
    if (purgeCounted) {
      this.purgedEvents += 1;
      this.lastPurgeAt = new Date().toISOString();
    }
  }

  private recordError(message: string): void {
    this.lastError = message;
    this.lastErrorAt = new Date().toISOString();
  }

  private async deleteAckedFile(filePath: string): Promise<boolean> {
    let lastError: string | undefined;

    for (let attempt = 1; attempt <= ACK_BATCH_DELETE_ATTEMPTS; attempt += 1) {
      try {
        await fs.promises.rm(filePath, { force: true });
        return true;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        if (attempt < ACK_BATCH_DELETE_ATTEMPTS) {
          await delay(ACK_BATCH_RETRY_DELAY_MS);
        }
      }
    }

    if (lastError) {
      this.recordError(lastError);
    }
    return false;
  }

  private async withLock<T>(operation: () => Promise<T>): Promise<T> {
    const release = await this.acquireLock();

    try {
      return await operation();
    } finally {
      release();
    }
  }

  private acquireLock(): Promise<() => void> {
    if (!this.lockHeld) {
      this.lockHeld = true;
      return Promise.resolve(this.createReleaseLock());
    }

    return new Promise<() => void>((resolve, reject) => {
      const waiter: SpilloverLockWaiter = {
        resolve: (nextRelease) => {
          clearTimeout(waiter.timer);
          resolve(nextRelease);
        },
        reject: (error) => {
          clearTimeout(waiter.timer);
          reject(error);
        },
        timer: setTimeout(() => {
          const index = this.lockQueue.indexOf(waiter);
          if (index >= 0) {
            this.lockQueue.splice(index, 1);
          }
          reject(new Error(`Timed out waiting ${SPILLOVER_LOCK_TIMEOUT_MS}ms for the spillover lock`));
        }, SPILLOVER_LOCK_TIMEOUT_MS),
      };
      waiter.timer.unref();
      this.lockQueue.push(waiter);
    });
  }

  private createReleaseLock(): () => void {
    let released = false;

    return () => {
      if (released) {
        return;
      }
      released = true;

      const next = this.lockQueue.shift();
      if (next) {
        next.resolve(this.createReleaseLock());
        return;
      }

      this.lockHeld = false;
    };
  }
}

function resolveSpilloverBasePath(basePath: string | undefined): string {
  return path.resolve(basePath ?? DEFAULT_DELIVERY_SPILLOVER_PATH);
}

function buildScopePathSegments(scope: DeliverySpilloverScope): string[] {
  const transportSegment = sanitizePathSegment(scope.transport, 'transport');
  const channelSegment = sanitizePathSegment(scope.channel, 'channel');
  const destinationSegment = sanitizePathSegment(scope.destinationId, 'destination');
  const sinkSegment = scope.sinkId
    ? sanitizePathSegment(scope.sinkId, 'sink')
    : undefined;

  return sinkSegment
    ? [channelSegment, transportSegment, sinkSegment, destinationSegment]
    : [channelSegment, transportSegment, destinationSegment];
}

function purgeDirectorySync(directoryPath: string): { items: number; bytes: number } {
  const entries = fs.readdirSync(directoryPath);
  let items = 0;
  let bytes = 0;

  for (const entry of entries) {
    const filePath = path.join(directoryPath, entry);
    const stats = fs.statSync(filePath);
    bytes += stats.size;
    items += 1;
    fs.rmSync(filePath, { recursive: true, force: true });
  }

  return { items, bytes };
}

function computeUtilizationPct(
  storedItems: number,
  storedBytes: number,
  config: ResolvedDeliverySpilloverConfig,
): number {
  const byItems = config.maxItems > 0 ? storedItems / config.maxItems : 0;
  const byBytes = config.maxBytes > 0 ? storedBytes / config.maxBytes : 0;
  return Math.round(Math.min(1, Math.max(byItems, byBytes)) * 1000) / 10;
}

function resolveTrackedFileStoredAt(fileName: string, stats: fs.Stats): string {
  const timestampPrefix = fileName.split('-', 1)[0];
  const parsed = Number(timestampPrefix);
  if (Number.isFinite(parsed) && parsed > 0) {
    return new Date(parsed).toISOString();
  }

  return stats.mtime.toISOString();
}

function readStoredAgeMs(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }

  return Math.max(0, Date.now() - parsed);
}
