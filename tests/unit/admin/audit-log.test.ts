import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdminConfig } from '../../../src/config/schema.js';
import {
  computeAdminAuditEntryHmac,
  createAdminAuditLog,
  queryAdminAuditEntries,
  signAdminAuditEntry,
  verifyAdminAuditEntryHmac,
} from '../../../src/admin/audit-log.js';

const tempDirs: string[] = [];
const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()?.();
  }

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

function registerCleanup(cleanup: () => Promise<void>): void {
  cleanups.push(cleanup);
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 1_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      throw new Error('Timed out waiting for async condition');
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function listenHttpServer(server: http.Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  registerCleanup(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  return (server.address() as AddressInfo).port;
}

async function listenTcpServer(server: net.Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  registerCleanup(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  return (server.address() as AddressInfo).port;
}

async function bindUdpSocket(socket: dgram.Socket): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    socket.once('error', reject);
    socket.bind(0, '127.0.0.1', () => {
      socket.removeListener('error', reject);
      resolve();
    });
  });
  registerCleanup(async () => {
    await new Promise<void>((resolve) => socket.close(() => resolve()));
  });
  return (socket.address() as AddressInfo).port;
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

  it('forwards webhook SIEM deliveries as JSONL batches with optional auth headers', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-webhook-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'admin-audit.log');
    const requests: Array<{ authorization: string | undefined; body: string }> = [];
    const server = http.createServer((request, response) => {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk) => {
        body += chunk;
      });
      request.on('end', () => {
        requests.push({
          authorization: typeof request.headers.authorization === 'string'
            ? request.headers.authorization
            : undefined,
          body,
        });
        response.writeHead(202).end();
      });
    });
    const port = await listenHttpServer(server);
    const auditLog = createAdminAuditLog({
      adminConfig: {
        port: 9090,
        enabled: true,
        auditHmacSecret: 'audit-secret',
        audit: {
          filePath,
          siem: {
            type: 'webhook',
            url: `http://127.0.0.1:${port}/ingest`,
            authHeader: 'Bearer webhook-token',
          },
        },
      },
    });

    await Promise.all([
      auditLog.recordMutation({
        actor: 'ops-primary',
        action: 'updateConfig',
        before: { proxy: { timeout: 30000 } },
        after: { proxy: { timeout: 5000 } },
        sourceIp: '203.0.113.40',
      }),
      auditLog.recordMutation({
        actor: 'ops-secondary',
        action: 'createRule',
        before: null,
        after: { id: 'rule-1' },
        sourceIp: '203.0.113.41',
      }),
    ]);

    await waitFor(() => requests.length === 1);

    expect(requests[0].authorization).toBe('Bearer webhook-token');
    const forwardedEntries = requests[0].body
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as ReturnType<typeof signAdminAuditEntry>);
    expect(forwardedEntries.map((entry) => entry.action)).toEqual([
      'updateConfig',
      'createRule',
    ]);
    expect(forwardedEntries.every((entry) => verifyAdminAuditEntryHmac(entry, 'audit-secret'))).toBe(true);
  });

  it('logs webhook SIEM delivery failures without blocking the mutation write path', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-webhook-failure-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'admin-audit.log');
    const adminLogger = {
      error: vi.fn(),
      child: vi.fn(),
    };
    adminLogger.child.mockReturnValue(adminLogger);
    let signalRequestStarted: (() => void) | undefined;
    const requestStarted = new Promise<void>((resolve) => {
      signalRequestStarted = resolve;
    });
    let releaseResponse: (() => void) | null = null;
    const server = http.createServer(async (_request, response) => {
      signalRequestStarted?.();
      await new Promise<void>((release) => {
        releaseResponse = release;
      });
      response.writeHead(503).end('siem unavailable');
    });
    const port = await listenHttpServer(server);
    const auditLog = createAdminAuditLog({
      adminConfig: {
        port: 9090,
        enabled: true,
        auditHmacSecret: 'audit-secret',
        audit: {
          filePath,
          siem: {
            type: 'webhook',
            url: `http://127.0.0.1:${port}/ingest`,
          },
        },
      },
      logger: adminLogger as never,
    });

    await expect(Promise.race([
      auditLog.recordMutation({
        actor: 'ops-primary',
        action: 'updateConfig',
        before: { proxy: { timeout: 30000 } },
        after: { proxy: { timeout: 5000 } },
        sourceIp: '203.0.113.50',
        requestId: 'req-1',
        method: 'PUT',
        route: '/config',
      }).then(() => 'resolved'),
      new Promise((resolve) => setTimeout(() => resolve('timed-out'), 200)),
    ])).resolves.toBe('resolved');

    await requestStarted;
    releaseResponse?.();
    await waitFor(() => adminLogger.error.mock.calls.length > 0);
    expect(adminLogger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        siemType: 'webhook',
        url: `http://127.0.0.1:${port}/ingest`,
        batchSize: 1,
        requestId: 'req-1',
      }),
      'Failed to forward admin audit entries to SIEM',
    );
  });

  it('forwards syslog SIEM deliveries over UDP using RFC 5424 messages', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-syslog-udp-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'admin-audit.log');
    const socket = dgram.createSocket('udp4');
    const receivedMessage = new Promise<string>((resolve) => {
      socket.once('message', (message) => resolve(message.toString('utf8')));
    });
    const port = await bindUdpSocket(socket);
    const auditLog = createAdminAuditLog({
      adminConfig: {
        port: 9090,
        enabled: true,
        auditHmacSecret: 'audit-secret',
        audit: {
          filePath,
          siem: {
            type: 'syslog',
            url: `udp://127.0.0.1:${port}`,
            facility: 'local4',
          },
        },
      },
    });

    await auditLog.recordMutation({
      actor: 'ops-primary',
      action: 'updateConfig',
      before: { proxy: { timeout: 30000 } },
      after: { proxy: { timeout: 5000 } },
      sourceIp: '203.0.113.60',
    });

    const message = await receivedMessage;
    expect(message).toMatch(/^<166>1 /);
    expect(message).toContain('"action":"updateConfig"');
    expect(message).toContain('"actor":"ops-primary"');
  });

  it('forwards syslog SIEM deliveries over TCP using octet-counted RFC 5424 frames', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-syslog-tcp-'));
    tempDirs.push(tempDir);
    const filePath = path.join(tempDir, 'admin-audit.log');
    let resolveFrame: ((frame: string) => void) | undefined;
    const receivedFrame = new Promise<string>((resolve) => {
      resolveFrame = resolve;
    });
    const server = net.createServer((socket) => {
      socket.once('data', (chunk) => {
        resolveFrame?.(chunk.toString('utf8'));
        socket.end();
      });
    });
    const port = await listenTcpServer(server);
    const auditLog = createAdminAuditLog({
      adminConfig: {
        port: 9090,
        enabled: true,
        auditHmacSecret: 'audit-secret',
        audit: {
          filePath,
          siem: {
            type: 'syslog',
            url: `tcp://127.0.0.1:${port}`,
            facility: 'local4',
          },
        },
      },
    });

    await auditLog.recordMutation({
      actor: 'ops-primary',
      action: 'createRule',
      before: null,
      after: { id: 'rule-1' },
      sourceIp: '203.0.113.61',
    });

    const frame = await receivedFrame;
    expect(frame).toMatch(/^\d+ <166>1 /);
    const [lengthToken, ...messageParts] = frame.split(' ');
    const message = messageParts.join(' ');
    expect(Number(lengthToken)).toBe(Buffer.byteLength(message, 'utf8'));
    expect(message).toContain('"action":"createRule"');
    expect(message).toContain('"actor":"ops-primary"');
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
