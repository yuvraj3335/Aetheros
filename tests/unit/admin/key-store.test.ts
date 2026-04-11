import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createAdminKeyStore,
  hashAdminApiKey,
  isBootstrapAdminKeyId,
} from '../../../src/admin/key-store.js';
import { AdminServer } from '../../../src/admin/server.js';
import type { AetherosConfig } from '../../../src/config/schema.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';
import { createMockPlugin } from './admin-api.helpers.js';

function createBaseConfig(storePath?: string): AetherosConfig {
  return {
    server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: {
      port: 9090,
      enabled: true,
      ...(storePath ? { keys: { storePath } } : {}),
    },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [],
  };
}

describe('admin key store', () => {
  it('persists bootstrap keys to disk and reloads them without storing plaintext secrets', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-key-store-'));
    const storePath = path.join(tempDir, 'admin-keys.json');

    try {
      const store = createAdminKeyStore({ storePath });
      const [record] = store.syncBootstrapKeys([
        {
          name: 'ops-primary',
          secret: 'super-secret-admin-key',
          role: 'admin',
        },
      ]);

      expect(record).toMatchObject({
        name: 'ops-primary',
        role: 'admin',
        scopes: ['*'],
        lastUsedAt: null,
      });
      expect(record.keyHash).toBe(hashAdminApiKey('super-secret-admin-key'));

      const persisted = fs.readFileSync(storePath, 'utf8');
      expect(persisted).toContain('"version": 1');
      expect(persisted).not.toContain('super-secret-admin-key');

      const reloaded = createAdminKeyStore({ storePath });
      expect(reloaded.listKeys()).toEqual([record]);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('updates existing bootstrap key records in place instead of duplicating them', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-key-store-upsert-'));
    const storePath = path.join(tempDir, 'admin-keys.json');

    try {
      const store = createAdminKeyStore({
        storePath,
        now: () => new Date('2026-04-11T00:00:00.000Z'),
      });

      const [first] = store.syncBootstrapKeys([
        {
          name: 'ops-primary',
          secret: 'first-secret-value',
          role: 'admin',
        },
      ]);
      const [updated] = store.syncBootstrapKeys([
        {
          name: 'ops-primary',
          secret: 'rotated-secret-value',
          role: 'viewer',
        },
      ]);

      expect(updated.id).toBe(first.id);
      expect(updated.createdAt).toBe(first.createdAt);
      expect(updated.role).toBe('viewer');
      expect(updated.keyHash).toBe(hashAdminApiKey('rotated-secret-value'));
      expect(store.listKeys()).toHaveLength(1);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('creates managed keys without persisting plaintext secrets and keeps revocation across reloads', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-key-store-managed-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    const timestamps = [
      new Date('2026-04-11T00:00:00.000Z'),
      new Date('2026-04-11T00:05:00.000Z'),
    ];

    try {
      const store = createAdminKeyStore({
        storePath,
        now: () => timestamps.shift() ?? new Date('2026-04-11T00:05:00.000Z'),
      });

      const created = store.createKey({
        name: 'ci-bot',
        role: 'viewer',
        scopes: ['manage:keys'],
        expiresAt: '2026-05-01T00:00:00.000Z',
      });
      expect(created.record).toMatchObject({
        name: 'ci-bot',
        role: 'viewer',
        scopes: ['manage:keys'],
        lastUsedAt: null,
        expiresAt: '2026-05-01T00:00:00.000Z',
      });
      expect(created.plaintextKey.length).toBeGreaterThanOrEqual(16);

      const persistedAfterCreate = fs.readFileSync(storePath, 'utf8');
      expect(persistedAfterCreate).not.toContain(created.plaintextKey);
      expect(persistedAfterCreate).toContain(created.record.keyHash);

      const revoked = store.revokeKey(created.record.id);
      expect(revoked).toMatchObject({
        id: created.record.id,
        revokedAt: '2026-04-11T00:05:00.000Z',
      });

      const reloaded = createAdminKeyStore({ storePath });
      expect(reloaded.listKeys()).toEqual([
        expect.objectContaining({
          id: created.record.id,
          name: 'ci-bot',
          revokedAt: '2026-04-11T00:05:00.000Z',
        }),
      ]);
      expect(fs.readFileSync(storePath, 'utf8')).not.toContain(created.plaintextKey);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('updates lastUsedAt and persists the change across reloads', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-key-store-last-used-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    const timestamps = [
      new Date('2026-04-11T00:00:00.000Z'),
      new Date('2026-04-11T00:05:00.000Z'),
    ];

    try {
      const store = createAdminKeyStore({
        storePath,
        now: () => timestamps.shift() ?? new Date('2026-04-11T00:05:00.000Z'),
      });

      const created = store.createKey({
        name: 'usage-tracker',
        role: 'viewer',
        scopes: ['write:*'],
      });
      const updated = store.markKeyUsed(created.record.id);

      expect(updated).toMatchObject({
        id: created.record.id,
        lastUsedAt: '2026-04-11T00:05:00.000Z',
      });

      const reloaded = createAdminKeyStore({ storePath });
      expect(reloaded.getKey(created.record.id)).toMatchObject({
        id: created.record.id,
        lastUsedAt: '2026-04-11T00:05:00.000Z',
      });
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('rotates managed keys by expiring the old record and persisting a new replacement record', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-key-store-rotate-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    const rotationTime = new Date('2026-04-11T12:00:00.000Z');

    try {
      const store = createAdminKeyStore({
        storePath,
        now: () => rotationTime,
      });

      const created = store.createKey({
        name: 'deploy-bot',
        role: 'viewer',
        scopes: ['manage:keys'],
      });
      const rotated = store.rotateKey(created.record.id, {
        gracePeriodMs: 60_000,
      });

      expect(rotated).toMatchObject({
        record: {
          name: 'deploy-bot',
          role: 'viewer',
          scopes: ['manage:keys'],
          createdAt: '2026-04-11T12:00:00.000Z',
          lastUsedAt: null,
        },
        rotatedRecord: {
          id: created.record.id,
          expiresAt: '2026-04-11T12:01:00.000Z',
        },
      });
      expect(rotated?.record.id).not.toBe(created.record.id);
      expect(fs.readFileSync(storePath, 'utf8')).not.toContain(rotated?.plaintextKey ?? '');

      const reloaded = createAdminKeyStore({ storePath });
      expect(reloaded.listKeys()).toHaveLength(2);
      expect(reloaded.listKeys()).toEqual(expect.arrayContaining([
        expect.objectContaining({
          id: created.record.id,
          expiresAt: '2026-04-11T12:01:00.000Z',
        }),
        expect.objectContaining({
          id: rotated?.record.id,
          name: 'deploy-bot',
        }),
      ]));
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('auto-registers configured admin auth keys when the admin server boots', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-key-bootstrap-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging'));
    await registry.updateConfig('logging', { preset: 'service' });

    const config = createBaseConfig(storePath);
    config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          role: 'viewer',
          value: 'super-secret-admin-key',
        },
      ],
    };

    const admin = new AdminServer({
      registry,
      config,
      rulesGetter: () => [],
    });

    try {
      expect(admin.keyStore.listKeys()).toEqual([
        expect.objectContaining({
          name: 'ops-primary',
          role: 'viewer',
          scopes: ['*'],
          lastUsedAt: null,
        }),
      ]);
      expect(admin.keyStore.listKeys()[0]?.expiresAt).toBeUndefined();
      expect(fs.readFileSync(storePath, 'utf8')).toContain('"name": "ops-primary"');
    } finally {
      await admin.stop().catch(() => undefined);
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('tags bootstrap-managed records with a stable bootstrap id prefix', () => {
    const store = createAdminKeyStore();
    const [record] = store.syncBootstrapKeys([
      {
        name: 'ops-primary',
        secret: 'super-secret-admin-key',
        role: 'admin',
      },
    ]);

    expect(isBootstrapAdminKeyId(record.id)).toBe(true);
  });
});
