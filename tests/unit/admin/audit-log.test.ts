import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminConfig } from '../../../src/config/schema.js';
import {
  computeAdminAuditEntryHmac,
  createAdminAuditLog,
  verifyAdminAuditEntryHmac,
} from '../../../src/admin/audit-log.js';

const tempDirs: string[] = [];

afterEach(() => {
  for (const tempDir of tempDirs.splice(0)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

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
});
