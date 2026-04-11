import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminConfig } from '../../../src/config/schema.js';
import {
  computeAdminAuditEntryHmac,
  createAdminAuditLog,
  queryAdminAuditEntries,
  signAdminAuditEntry,
  verifyAdminAuditEntryHmac,
} from '../../../src/admin/audit-log.js';

const tempDirs: string[] = [];

afterEach(() => {
  for (const tempDir of tempDirs.splice(0)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

function writeSignedAuditEntries(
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
  extraLines: string[] = [],
): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const lines = payloads.map((payload) => JSON.stringify(signAdminAuditEntry(payload, secret)));
  fs.writeFileSync(filePath, [...lines, ...extraLines].join('\n'));
}

describe('admin audit log', () => {
  it('writes HMAC-signed JSONL entries to the configured audit file', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'admin-audit.log');
    const adminConfig: AdminConfig = {
      port: 9090,
      enabled: true,
      auditHmacSecret: 'audit-secret',
      audit: {
        filePath,
      },
    };

    const auditLog = createAdminAuditLog({ adminConfig });

    await auditLog.recordMutation({
      actor: 'ops-primary',
      action: 'updateConfig',
      before: { proxy: { timeout: 30000 } },
      after: { proxy: { timeout: 5000 } },
      sourceIp: '203.0.113.10',
    });

    const lines = fs.readFileSync(filePath, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);

    const entry = JSON.parse(lines[0]) as {
      timestamp: string;
      actor: string;
      action: string;
      before: unknown;
      after: unknown;
      sourceIp: string;
      hmac: string;
    };

    expect(entry).toMatchObject({
      actor: 'ops-primary',
      action: 'updateConfig',
      before: { proxy: { timeout: 30000 } },
      after: { proxy: { timeout: 5000 } },
      sourceIp: '203.0.113.10',
    });
    expect(typeof entry.timestamp).toBe('string');
    expect(entry.hmac).toBe(computeAdminAuditEntryHmac({
      timestamp: entry.timestamp,
      actor: entry.actor,
      action: entry.action,
      before: entry.before,
      after: entry.after,
      sourceIp: entry.sourceIp,
    }, 'audit-secret'));
    expect(verifyAdminAuditEntryHmac(entry, 'audit-secret')).toBe(true);
  });

  it('rotates the audit file before appending a new entry when maxSizeBytes is exceeded', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-rotate-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'admin-audit.log');
    const auditLog = createAdminAuditLog({
      adminConfig: {
        port: 9090,
        enabled: true,
        auditHmacSecret: 'audit-secret',
        audit: {
          filePath,
          maxSizeBytes: 1,
        },
      },
    });

    await auditLog.recordMutation({
      actor: 'ops-primary',
      action: 'first-entry',
      before: null,
      after: { ok: true },
      sourceIp: '203.0.113.10',
    });
    await auditLog.recordMutation({
      actor: 'ops-primary',
      action: 'second-entry',
      before: { ok: true },
      after: { ok: true, rotated: true },
      sourceIp: '203.0.113.10',
    });

    const files = fs.readdirSync(tempDir)
      .filter((file) => file.startsWith('admin-audit.log'))
      .sort();
    expect(files).toHaveLength(2);

    const currentEntry = JSON.parse(fs.readFileSync(filePath, 'utf8').trim()) as { action: string };
    const rotatedFile = files.find((file) => file !== path.basename(filePath));
    expect(rotatedFile).toBeDefined();
    const rotatedEntry = JSON.parse(
      fs.readFileSync(path.join(tempDir, rotatedFile as string), 'utf8').trim(),
    ) as { action: string };

    expect(rotatedEntry.action).toBe('first-entry');
    expect(currentEntry.action).toBe('second-entry');
  });

  it('queries audit entries newest-first across rotated files and skips malformed or tampered lines', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-query-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'admin-audit.log');
    const rotatedFilePath = `${filePath}.2026-04-11T09-59-00-000Z-1`;

    writeSignedAuditEntries(rotatedFilePath, 'audit-secret', [
      {
        timestamp: '2026-04-11T09:58:00.000Z',
        actor: 'ops-primary',
        action: 'createRule',
        before: null,
        after: { id: 'rule-1' },
        sourceIp: '203.0.113.10',
      },
      {
        timestamp: '2026-04-11T10:05:00.000Z',
        actor: 'ops-secondary',
        action: 'muteMetricAlert:queue-depth',
        before: { muted: false },
        after: { muted: true },
        sourceIp: '203.0.113.11',
      },
    ], [
      'not-json',
      JSON.stringify(signAdminAuditEntry({
        timestamp: '2026-04-11T10:06:00.000Z',
        actor: 'ops-secondary',
        action: 'tampered-entry',
        before: null,
        after: { muted: true },
        sourceIp: '203.0.113.12',
      }, 'wrong-secret')),
    ]);
    writeSignedAuditEntries(filePath, 'audit-secret', [
      {
        timestamp: '2026-04-11T10:10:00.000Z',
        actor: 'ops-primary',
        action: 'updateConfig',
        before: { proxy: { timeout: 30000 } },
        after: { proxy: { timeout: 5000 } },
        sourceIp: '203.0.113.20',
      },
    ]);

    const result = await queryAdminAuditEntries({
      secret: 'audit-secret',
      filePath,
      limit: 2,
    });

    expect(result.entries.map((entry) => entry.action)).toEqual([
      'updateConfig',
      'muteMetricAlert:queue-depth',
    ]);
    expect(result.totalMatched).toBe(3);
    expect(result.hasMore).toBe(true);
    expect(result.nextUntil).toBe('2026-04-11T10:05:00.000Z');
  });

  it('filters audit queries by actor, action prefix, and ISO 8601 time windows', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-query-filter-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'admin-audit.log');

    writeSignedAuditEntries(filePath, 'audit-secret', [
      {
        timestamp: '2026-04-11T10:00:00.000Z',
        actor: 'ops-primary',
        action: 'muteMetricAlert:queue-depth',
        before: { muted: false },
        after: { muted: true },
        sourceIp: '203.0.113.30',
      },
      {
        timestamp: '2026-04-11T10:05:00.000Z',
        actor: 'ops-secondary',
        action: 'muteMetricAlert:drop-rate',
        before: { muted: false },
        after: { muted: true },
        sourceIp: '203.0.113.31',
      },
      {
        timestamp: '2026-04-11T10:08:00.000Z',
        actor: 'ops-primary',
        action: 'updateConfig',
        before: { proxy: { timeout: 30000 } },
        after: { proxy: { timeout: 4500 } },
        sourceIp: '203.0.113.32',
      },
    ]);

    const result = await queryAdminAuditEntries({
      secret: 'audit-secret',
      filePath,
      actor: 'ops-primary',
      action: 'muteMetricAlert',
      since: '2026-04-11T09:59:00.000Z',
      until: '2026-04-11T10:01:00.000Z',
      limit: 10,
    });

    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({
      actor: 'ops-primary',
      action: 'muteMetricAlert:queue-depth',
    });
    expect(result.totalMatched).toBe(1);
    expect(result.hasMore).toBe(false);
    expect(result.nextUntil).toBeNull();
  });
});
