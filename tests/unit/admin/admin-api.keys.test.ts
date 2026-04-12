import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAdminKeyStore } from '../../../src/admin/key-store.js';
import {
  createAdminApiHarness,
  expectApiErrorResponse,
  type AdminApiHarness,
} from './admin-api.helpers.js';

function bearerHeaders(token: string): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
  };
}

describe('Admin API key routes', () => {
  let harness: AdminApiHarness;
  let tempDir: string | null;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
    tempDir = null;
  });

  afterEach(async () => {
    vi.useRealTimers();
    await harness.cleanup();
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  async function restartWithBootstrapAdmin(): Promise<string> {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-keys-route-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    harness.config.admin.keys = { storePath };
    harness.config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          role: 'admin',
          value: 'top-secret-admin-key',
        },
      ],
    };
    await harness.restartAdmin();
    return storePath;
  }

  it('creates admin keys, returns plaintext once, and omits plaintext from listings', async () => {
    const storePath = await restartWithBootstrapAdmin();

    const createRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/admin/keys',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        name: 'ci-bot',
        role: 'viewer',
        scopes: ['manage:keys'],
        expiresAt: '2026-05-01T00:00:00.000Z',
      },
    });

    expect(createRes.statusCode).toBe(201);
    const created = createRes.json() as {
      key: {
        id: string;
        name: string;
        role: string;
        scopes: string[];
        expiresAt: string | null;
      };
      plaintextKey: string;
    };
    expect(created).toMatchObject({
      key: {
        name: 'ci-bot',
        role: 'viewer',
        scopes: ['manage:keys'],
        expiresAt: '2026-05-01T00:00:00.000Z',
      },
    });
    expect(created.plaintextKey.length).toBeGreaterThanOrEqual(16);

    const listRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/keys',
      headers: bearerHeaders('top-secret-admin-key'),
    });

    expect(listRes.statusCode).toBe(200);
    expect(listRes.json()).toEqual({
      keys: expect.arrayContaining([
        expect.objectContaining({
          id: created.key.id,
          name: 'ci-bot',
          role: 'viewer',
          scopes: ['manage:keys'],
        }),
        expect.objectContaining({
          name: 'ops-primary',
          scopes: ['*'],
        }),
      ]),
    });
    expect(JSON.stringify(listRes.json())).not.toContain(created.plaintextKey);
    expect(JSON.stringify(listRes.json())).not.toContain('keyHash');
    expect(fs.readFileSync(storePath, 'utf8')).not.toContain(created.plaintextKey);
  });

  it('allows manage:keys-scoped viewer credentials on /admin/keys and rejects viewers without the scope', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-keys-scope-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    const keyStore = createAdminKeyStore({ storePath });
    const manageKey = keyStore.createKey({
      name: 'viewer-manage',
      role: 'viewer',
      scopes: ['manage:keys'],
    });
    const viewerOnlyKey = keyStore.createKey({
      name: 'viewer-read-only',
      role: 'viewer',
      scopes: [],
    });

    delete harness.config.admin.auth;
    harness.config.admin.keys = { storePath };
    await harness.restartAdmin({ keyStore });

    const allowedRead = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/keys',
      headers: bearerHeaders(manageKey.plaintextKey),
    });
    expect(allowedRead.statusCode).toBe(200);

    const allowedCreate = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/admin/keys',
      headers: bearerHeaders(manageKey.plaintextKey),
      payload: {
        name: 'viewer-created',
        role: 'viewer',
      },
    });
    expect(allowedCreate.statusCode).toBe(201);

    const forbidden = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/keys',
      headers: bearerHeaders(viewerOnlyKey.plaintextKey),
    });
    expect(forbidden.statusCode).toBe(403);
    expectApiErrorResponse(forbidden.json(), {
      code: 'forbidden',
      message: 'Admin API requires a manage:keys-scoped or admin credential for this operation',
    });
  });

  it('revokes managed keys immediately so they can no longer authenticate', async () => {
    await restartWithBootstrapAdmin();

    const createRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/admin/keys',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        name: 'self-managed-viewer',
        role: 'viewer',
        scopes: ['manage:keys'],
      },
    });
    const created = createRes.json() as {
      key: { id: string };
      plaintextKey: string;
    };

    const authenticated = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/keys',
      headers: bearerHeaders(created.plaintextKey),
    });
    expect(authenticated.statusCode).toBe(200);

    const revokeRes = await harness.admin.fastify.inject({
      method: 'DELETE',
      url: `/admin/keys/${created.key.id}`,
      headers: bearerHeaders(created.plaintextKey),
    });
    expect(revokeRes.statusCode).toBe(200);
    expect(revokeRes.json()).toEqual({
      ok: true,
      key: expect.objectContaining({
        id: created.key.id,
        revokedAt: expect.any(String),
      }),
    });

    const rejected = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/admin/keys',
      headers: bearerHeaders(created.plaintextKey),
    });
    expect(rejected.statusCode).toBe(401);
    expect(rejected.headers['www-authenticate']).toBeUndefined();
    expectApiErrorResponse(rejected.json(), {
      code: 'unauthorized',
      message: 'Admin API authentication required via API key',
    });
  });

  it('rotates managed keys, keeps the old secret valid through the grace period, and requires manage:keys scope', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-keys-rotate-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    let currentTimeMs = Date.parse('2026-04-11T12:00:00.000Z');
    const keyStore = createAdminKeyStore({
      storePath,
      now: () => new Date(currentTimeMs),
    });
    const dateNowSpy = vi.spyOn(Date, 'now').mockImplementation(() => currentTimeMs);

    try {
      harness.config.admin.keys = {
        storePath,
        rotationGracePeriodMs: 60_000,
      };
      harness.config.admin.auth = {
        apiKeys: [
          {
            name: 'ops-primary',
            role: 'admin',
            value: 'top-secret-admin-key',
          },
        ],
      };
      await harness.restartAdmin({ keyStore });

      const createRes = await harness.admin.fastify.inject({
        method: 'POST',
        url: '/admin/keys',
        headers: bearerHeaders('top-secret-admin-key'),
        payload: {
          name: 'deploy-bot',
          role: 'viewer',
          scopes: ['manage:keys'],
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = createRes.json() as {
        key: { id: string };
        plaintextKey: string;
      };

      const rotateRes = await harness.admin.fastify.inject({
        method: 'POST',
        url: `/admin/keys/${created.key.id}/rotate`,
        headers: bearerHeaders(created.plaintextKey),
      });
      expect(rotateRes.statusCode).toBe(201);
      const rotated = rotateRes.json() as {
        key: { id: string; name: string };
        plaintextKey: string;
      };
      expect(rotated.key.id).not.toBe(created.key.id);
      expect(rotated.key.name).toBe('deploy-bot');

      const duringGraceOldKey = await harness.admin.fastify.inject({
        method: 'GET',
        url: '/admin/keys',
        headers: bearerHeaders(created.plaintextKey),
      });
      expect(duringGraceOldKey.statusCode).toBe(200);

      const duringGraceNewKey = await harness.admin.fastify.inject({
        method: 'GET',
        url: '/admin/keys',
        headers: bearerHeaders(rotated.plaintextKey),
      });
      expect(duringGraceNewKey.statusCode).toBe(200);

      expect((duringGraceNewKey.json() as { keys: Array<{ id: string; name: string; expiresAt: string | null }> }).keys)
        .toEqual(expect.arrayContaining([
          expect.objectContaining({
            id: created.key.id,
            name: 'deploy-bot',
            expiresAt: '2026-04-11T12:01:00.000Z',
          }),
          expect.objectContaining({
            id: rotated.key.id,
            name: 'deploy-bot',
            expiresAt: null,
          }),
        ]));

      currentTimeMs = Date.parse('2026-04-11T12:01:01.000Z');

      const expiredOldKey = await harness.admin.fastify.inject({
        method: 'GET',
        url: '/admin/keys',
        headers: bearerHeaders(created.plaintextKey),
      });
      expect(expiredOldKey.statusCode).toBe(401);
      expect(expiredOldKey.headers['www-authenticate']).toBe('API-Key error="expired"');

      const survivingNewKey = await harness.admin.fastify.inject({
        method: 'GET',
        url: '/admin/keys',
        headers: bearerHeaders(rotated.plaintextKey),
      });
      expect(survivingNewKey.statusCode).toBe(200);

      const viewerOnlyKey = harness.admin.keyStore.createKey({
        name: 'viewer-no-manage',
        role: 'viewer',
        scopes: [],
      });

      const forbiddenRotate = await harness.admin.fastify.inject({
        method: 'POST',
        url: `/admin/keys/${rotated.key.id}/rotate`,
        headers: bearerHeaders(viewerOnlyKey.plaintextKey),
      });
      expect(forbiddenRotate.statusCode).toBe(403);
      expectApiErrorResponse(forbiddenRotate.json(), {
        code: 'forbidden',
        message: 'Admin API requires a manage:keys-scoped or admin credential for this operation',
      });
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it('rejects API-driven rotation for bootstrap-managed keys', async () => {
    await restartWithBootstrapAdmin();

    const bootstrapKey = harness.admin.keyStore.listKeys().find((record) => record.name === 'ops-primary');
    expect(bootstrapKey).toBeDefined();

    const rotateRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: `/admin/keys/${bootstrapKey!.id}/rotate`,
      headers: bearerHeaders('top-secret-admin-key'),
    });

    expect(rotateRes.statusCode).toBe(409);
    expectApiErrorResponse(rotateRes.json(), {
      code: 'conflict',
      message: 'Admin API key "ops-primary" is managed by admin.auth.apiKeys and must be rotated in config',
    });
  });
});
