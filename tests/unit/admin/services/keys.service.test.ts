import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAdminKeyStore } from '../../../../src/admin/key-store.js';
import { createKeysService } from '../../../../src/admin/services/keys.js';

describe('keys service', () => {
  it('creates, lists, and revokes managed admin API keys', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-keys-service-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    const timestamps = [
      new Date('2026-04-11T10:00:00.000Z'),
      new Date('2026-04-11T10:05:00.000Z'),
    ];

    try {
      const keyStore = createAdminKeyStore({
        storePath,
        now: () => timestamps.shift() ?? new Date('2026-04-11T10:05:00.000Z'),
      });
      const service = createKeysService({ keyStore });

      const created = service.createKey({
        name: 'ops-viewer',
        role: 'viewer',
        scopes: ['manage:keys'],
        expiresAt: '2026-05-01T00:00:00.000Z',
      });

      expect(created).toMatchObject({
        key: {
          name: 'ops-viewer',
          role: 'viewer',
          scopes: ['manage:keys'],
          createdAt: '2026-04-11T10:00:00.000Z',
          lastUsedAt: null,
          expiresAt: '2026-05-01T00:00:00.000Z',
          revokedAt: null,
        },
      });
      expect(created.plaintextKey.length).toBeGreaterThanOrEqual(16);

      expect(service.listKeys()).toEqual({
        keys: [
          expect.objectContaining({
            id: created.key.id,
            name: 'ops-viewer',
            role: 'viewer',
          }),
        ],
      });

      const revoked = service.revokeKey(created.key.id);
      expect(revoked).toEqual({
        ok: true,
        key: expect.objectContaining({
          id: created.key.id,
          revokedAt: '2026-04-11T10:05:00.000Z',
        }),
      });
      expect(fs.readFileSync(storePath, 'utf8')).not.toContain(created.plaintextKey);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('rotates managed keys with the configured grace period and rejects bootstrap-managed keys', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-keys-service-rotate-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    const rotationTime = new Date('2026-04-11T10:10:00.000Z');

    try {
      const keyStore = createAdminKeyStore({
        storePath,
        now: () => rotationTime,
      });
      const service = createKeysService({
        keyStore,
        rotationGracePeriodMs: 30_000,
      });

      const created = service.createKey({
        name: 'deploy-bot',
        role: 'viewer',
        scopes: ['manage:keys'],
      });
      const rotated = service.rotateKey(created.key.id);

      expect(rotated).toMatchObject({
        key: {
          name: 'deploy-bot',
          role: 'viewer',
          scopes: ['manage:keys'],
          createdAt: '2026-04-11T10:10:00.000Z',
        },
      });
      expect(keyStore.getKey(created.key.id)).toMatchObject({
        expiresAt: '2026-04-11T10:10:30.000Z',
      });

      keyStore.syncBootstrapKeys([
        {
          name: 'ops-primary',
          secret: 'bootstrap-secret-value',
          role: 'admin',
        },
      ]);

      const [bootstrapKey] = keyStore.listKeys().filter((record) => record.id.startsWith('bootstrap:'));
      expect(() => service.rotateKey(bootstrapKey!.id)).toThrow(
        'Admin API key "ops-primary" is managed by admin.auth.apiKeys and must be rotated in config',
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('rejects duplicate key names', () => {
    const keyStore = createAdminKeyStore();
    const service = createKeysService({ keyStore });

    service.createKey({
      name: 'ops-primary',
      role: 'admin',
      scopes: [],
    });

    expect(() => service.createKey({
      name: 'ops-primary',
      role: 'viewer',
      scopes: [],
    })).toThrow('Admin API key name "ops-primary" already exists');
  });
});
