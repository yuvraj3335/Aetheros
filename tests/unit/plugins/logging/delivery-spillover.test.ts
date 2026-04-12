import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { DeliverySpilloverStore } from '../../../../src/plugins/logging/delivery-spillover.js';

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-spillover-store-'));
}

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const next = tempDirs.pop();
    if (next) {
      fs.rmSync(next, { recursive: true, force: true });
    }
  }
});

describe('delivery spillover store', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('tracks retention, scope, and backlog age metadata', async () => {
    const spilloverPath = createTempDir();
    tempDirs.push(spilloverPath);

    const store = new DeliverySpilloverStore(
      {
        enabled: true,
        path: spilloverPath,
        maxItems: 3,
        maxBytes: 50_000,
        purgeOnStartup: false,
      },
      {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      },
    );

    await store.storeMany([{ data: { id: 1 }, bytes: 24 }], 'test');
    await delay(5);
    await store.storeMany([{ data: { id: 2 }, bytes: 24 }], 'test');

    const runtime = store.getRuntimeState();
    expect(runtime).toEqual(expect.objectContaining({
      enabled: true,
      scope: expect.objectContaining({
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      }),
      purgeOnStartup: false,
      storedItems: 2,
      remainingItems: 1,
    }));
    expect(runtime.path).toContain(path.join('default', 'http', 'remote-main'));
    expect(runtime.oldestStoredAt).toEqual(expect.any(String));
    expect(runtime.newestStoredAt).toEqual(expect.any(String));
    expect(runtime.oldestStoredAgeMs).toBeGreaterThanOrEqual(0);
    expect(runtime.newestStoredAgeMs).toBeGreaterThanOrEqual(0);
    expect(Date.parse(runtime.newestStoredAt!)).toBeGreaterThanOrEqual(Date.parse(runtime.oldestStoredAt!));
    expect(runtime.remainingBytes).toBeGreaterThan(0);
  });

  it('recovers persisted spillover files and records recovery metadata on restart', async () => {
    const spilloverPath = createTempDir();
    tempDirs.push(spilloverPath);

    const config = {
      enabled: true,
      path: spilloverPath,
      maxItems: 5,
      maxBytes: 50_000,
      purgeOnStartup: false,
    } as const;
    const scope = {
      channel: 'audit',
      transport: 'otlp',
      destinationId: 'audit-main',
    } as const;

    const firstStore = new DeliverySpilloverStore(config, scope);
    await firstStore.storeMany([{ data: { id: 'persisted' }, bytes: 32 }], 'restart-test');

    const recoveredStore = new DeliverySpilloverStore(config, scope);
    const runtime = recoveredStore.getRuntimeState();

    expect(runtime).toEqual(expect.objectContaining({
      storedItems: 1,
      recoveredItems: 1,
      recoveredBytes: expect.any(Number),
      lastRecoveredAt: expect.any(String),
      oldestStoredAt: expect.any(String),
      newestStoredAt: expect.any(String),
      scope: expect.objectContaining({
        channel: 'audit',
        transport: 'otlp',
        destinationId: 'audit-main',
      }),
    }));
  });

  it('times out queued spillover lock waiters after 30 seconds instead of hanging forever', async () => {
    vi.useFakeTimers();

    const spilloverPath = createTempDir();
    tempDirs.push(spilloverPath);

    const store = new DeliverySpilloverStore(
      {
        enabled: true,
        path: spilloverPath,
        maxItems: 5,
        maxBytes: 50_000,
        purgeOnStartup: false,
      },
      {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      },
    );

    const acquireLock = Reflect.get(store, 'acquireLock');
    if (typeof acquireLock !== 'function') {
      throw new Error('Expected DeliverySpilloverStore.acquireLock to be available for the test');
    }

    const release = await acquireLock.call(store);
    const pendingLock = acquireLock.call(store).catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(30_000);

    await expect(pendingLock).resolves.toBeInstanceOf(Error);
    await expect(pendingLock).resolves.toMatchObject({
      message: 'Timed out waiting 30000ms for the spillover lock',
    });
    release();
  });

  it('retries acknowledged spillover deletes before clearing the tracked backlog', async () => {
    const spilloverPath = createTempDir();
    tempDirs.push(spilloverPath);

    const store = new DeliverySpilloverStore(
      {
        enabled: true,
        path: spilloverPath,
        maxItems: 5,
        maxBytes: 50_000,
        purgeOnStartup: false,
      },
      {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      },
    );

    await store.storeMany([{ data: { id: 'acked' }, bytes: 32 }], 'ack-retry');
    const batch = await store.loadBatch(10, 50_000);
    expect(batch.items).toHaveLength(1);

    const originalRm = fs.promises.rm.bind(fs.promises);
    let attempts = 0;
    const rmSpy = vi.spyOn(fs.promises, 'rm').mockImplementation(async (target, options) => {
      attempts += 1;
      if (attempts < 3) {
        throw new Error('EBUSY: spillover file still settling');
      }

      return await originalRm(target, options);
    });

    await store.ackBatch(batch);

    expect(rmSpy).toHaveBeenCalledTimes(3);
    expect(store.getRuntimeState()).toEqual(expect.objectContaining({
      storedItems: 0,
      storedBytes: 0,
    }));
  });

  it('keeps acknowledged spillover files tracked when disk deletion never succeeds', async () => {
    const spilloverPath = createTempDir();
    tempDirs.push(spilloverPath);

    const store = new DeliverySpilloverStore(
      {
        enabled: true,
        path: spilloverPath,
        maxItems: 5,
        maxBytes: 50_000,
        purgeOnStartup: false,
      },
      {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      },
    );

    await store.storeMany([{ data: { id: 'acked' }, bytes: 32 }], 'ack-failure');
    const batch = await store.loadBatch(10, 50_000);
    expect(batch.items).toHaveLength(1);

    const rmSpy = vi.spyOn(fs.promises, 'rm').mockRejectedValue(new Error('EPERM: cannot remove spillover file'));

    await expect(store.ackBatch(batch)).resolves.toBe(false);

    expect(rmSpy).toHaveBeenCalledTimes(3);
    expect(store.getRuntimeState()).toEqual(expect.objectContaining({
      storedItems: 1,
      storedBytes: expect.any(Number),
      lastError: expect.stringContaining('Failed to remove acknowledged spillover file'),
    }));

    const reloaded = await store.loadBatch(10, 50_000);
    expect(reloaded.items).toHaveLength(1);
  });

  it('only clears spillover files that purge actually removed', async () => {
    const spilloverPath = createTempDir();
    tempDirs.push(spilloverPath);

    const store = new DeliverySpilloverStore(
      {
        enabled: true,
        path: spilloverPath,
        maxItems: 5,
        maxBytes: 50_000,
        purgeOnStartup: false,
      },
      {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      },
    );

    await store.storeMany([
      { data: { id: 'first' }, bytes: 32 },
      { data: { id: 'second' }, bytes: 32 },
    ], 'purge-partial');

    const batch = await store.loadBatch(10, 50_000);
    expect(batch.items).toHaveLength(2);
    const runtimeBeforePurge = store.getRuntimeState();

    const failingPath = batch.items[0]!.handle;
    const originalRm = fs.promises.rm.bind(fs.promises);
    const rmSpy = vi.spyOn(fs.promises, 'rm').mockImplementation(async (target, options) => {
      if (String(target) === failingPath) {
        throw new Error('EBUSY: spillover file is locked');
      }

      return await originalRm(target, options);
    });

    const purgeResult = await store.purge();
    const runtimeAfterPurge = store.getRuntimeState();

    expect(purgeResult).toEqual({
      purgedItems: 1,
      purgedBytes: runtimeBeforePurge.storedBytes - runtimeAfterPurge.storedBytes,
    });

    expect(rmSpy).toHaveBeenCalledTimes(2);
    expect(runtimeAfterPurge).toEqual(expect.objectContaining({
      storedItems: 1,
      storedBytes: expect.any(Number),
    }));
  });
});
