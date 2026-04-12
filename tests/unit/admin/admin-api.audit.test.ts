import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { signAdminAuditEntry } from '../../../src/admin/audit-log.js';
import {
  createAdminApiHarness,
  expectApiErrorResponse,
  type AdminApiHarness,
} from './admin-api.helpers.js';

function writeAuditEntries(
  filePath: string,
  secret: string,
  payloads: Array<{
    timestamp: string;
    actor: string;
    action: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    sourceIp: string;
  }>,
): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(
    filePath,
    payloads.map((payload) => JSON.stringify(signAdminAuditEntry(payload, secret))).join('\n'),
    'utf8',
  );
}

describe('Admin API audit routes', () => {
  let harness: AdminApiHarness;
  let tempDir: string | null;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
    tempDir = null;
  });

  afterEach(async () => {
    await harness.cleanup();
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('GET /audit returns filtered paginated audit history', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-route-'));
    const auditFilePath = path.join(tempDir, 'admin-audit.log');
    harness.config.admin.auditHmacSecret = 'audit-secret';
    harness.config.admin.audit = {
      filePath: auditFilePath,
      maxSizeBytes: 4096,
    };
    await harness.restartAdmin();

    writeAuditEntries(auditFilePath, 'audit-secret', [
      {
        timestamp: '2026-04-11T10:12:00.000Z',
        actor: 'ops-primary',
        action: 'updateConfig',
        before: { proxy: { timeout: 30000 } },
        after: { proxy: { timeout: 5000 } },
        sourceIp: '203.0.113.10',
      },
      {
        timestamp: '2026-04-11T10:10:00.000Z',
        actor: 'ops-primary',
        action: 'muteMetricAlert:queue-depth',
        before: { muted: false },
        after: { muted: true },
        sourceIp: '203.0.113.11',
      },
      {
        timestamp: '2026-04-11T10:05:00.000Z',
        actor: 'ops-primary',
        action: 'muteMetricAlert:drop-rate',
        before: { muted: false },
        after: { muted: true },
        sourceIp: '203.0.113.12',
      },
      {
        timestamp: '2026-04-11T09:55:00.000Z',
        actor: 'ops-secondary',
        action: 'muteMetricAlert:queue-depth',
        before: { muted: false },
        after: { muted: true },
        sourceIp: '203.0.113.13',
      },
    ]);

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/audit?actor=ops-primary&action=muteMetricAlert&since=2026-04-11T10:00:00.000Z&until=2026-04-11T10:11:00.000Z&limit=1',
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      entries: [
        expect.objectContaining({
          timestamp: '2026-04-11T10:10:00.000Z',
          actor: 'ops-primary',
          action: 'muteMetricAlert:queue-depth',
          sourceIp: '203.0.113.11',
        }),
      ],
      page: {
        limit: 1,
        returned: 1,
        totalMatched: 2,
        hasMore: true,
        nextUntil: '2026-04-11T10:10:00.000Z',
      },
    });
  });

  it('GET /audit rejects invalid ISO 8601 timestamps', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-route-error-'));
    harness.config.admin.auditHmacSecret = 'audit-secret';
    harness.config.admin.audit = {
      filePath: path.join(tempDir, 'admin-audit.log'),
    };
    await harness.restartAdmin();

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/audit?since=not-a-timestamp',
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: 'Query parameter "since" must be a valid ISO 8601 timestamp',
    });
  });
});
