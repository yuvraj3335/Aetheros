import { createHmac } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import dgram from 'node:dgram';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { FastifyRequest } from 'fastify';
import type { Logger } from 'pino';
import type {
  AdminAuditSiemConfig,
  AdminAuditSiemFacility,
  AdminConfig,
} from '../config/schema.js';

export interface AdminAuditEntryPayload {
  timestamp: string;
  actor: string;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  sourceIp: string;
}

export interface AdminAuditEntry extends AdminAuditEntryPayload {
  hmac: string;
}

export interface AdminMutationAuditContext {
  actor: string;
  sourceIp: string;
  requestId: string;
  operationId?: string;
  route?: string;
  method: string;
}

export interface AdminAuditLog {
  readonly enabled: boolean;
  recordMutation(input: {
    actor?: string | null;
    action: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    sourceIp: string;
    requestId?: string;
    operationId?: string;
    route?: string;
    method?: string;
  }): Promise<void>;
}

export interface QueryAdminAuditEntriesOptions {
  secret: string;
  filePath: string;
  actor?: string;
  action?: string;
  since?: string;
  until?: string;
  limit: number;
}

export interface QueryAdminAuditEntriesResult {
  entries: AdminAuditEntry[];
  totalMatched: number;
  hasMore: boolean;
  nextUntil: string | null;
}

interface QueuedAdminAuditSiemEntry {
  entry: AdminAuditEntry;
  requestId?: string;
  operationId?: string;
  route?: string;
  method?: string;
}

interface AdminAuditSiemDelivery {
  enqueue(item: QueuedAdminAuditSiemEntry): void;
}

type ResolvedAdminAuditSiemConfig =
  | {
    type: 'webhook';
    url: string;
    authHeader?: string;
  }
  | {
    type: 'syslog';
    url: string;
    protocol: 'udp:' | 'tcp:';
    host: string;
    port: number;
    facility: number;
  };

const ADMIN_AUDIT_SIEM_DEFAULT_SYSLOG_PORT = 514;
const ADMIN_AUDIT_SIEM_TIMEOUT_MS = 5_000;
const ADMIN_AUDIT_SIEM_LOGGER_MESSAGE = 'Failed to forward admin audit entries to SIEM';
const ADMIN_AUDIT_SYSLOG_APP_NAME = 'aetheros';
const ADMIN_AUDIT_SYSLOG_MSG_ID = 'admin-audit';
const ADMIN_AUDIT_SYSLOG_SEVERITY_INFO = 6;
const ADMIN_AUDIT_SYSLOG_FACILITY_CODES: Record<AdminAuditSiemFacility, number> = {
  kern: 0,
  user: 1,
  mail: 2,
  daemon: 3,
  auth: 4,
  syslog: 5,
  lpr: 6,
  news: 7,
  uucp: 8,
  cron: 9,
  authpriv: 10,
  ftp: 11,
  ntp: 12,
  security: 13,
  console: 14,
  'solaris-cron': 15,
  local0: 16,
  local1: 17,
  local2: 18,
  local3: 19,
  local4: 20,
  local5: 21,
  local6: 22,
  local7: 23,
};

const NOOP_ADMIN_AUDIT_LOG: AdminAuditLog = {
  enabled: false,
  async recordMutation(): Promise<void> {
    // Audit logging is disabled when no HMAC secret is configured.
  },
};

export function createAdminAuditLog(options: {
  adminConfig?: AdminConfig;
  logger?: Logger;
}): AdminAuditLog {
  const secret = typeof options.adminConfig?.auditHmacSecret === 'string'
    ? options.adminConfig.auditHmacSecret.trim()
    : '';
  if (!secret) {
    return NOOP_ADMIN_AUDIT_LOG;
  }

  const filePath = typeof options.adminConfig?.audit?.filePath === 'string'
    ? options.adminConfig.audit.filePath.trim()
    : '';
  const auditConfig = options.adminConfig?.audit;
  const configuredMaxSizeBytes = auditConfig?.maxSizeBytes;
  const maxSizeBytes = Number.isInteger(configuredMaxSizeBytes)
    ? configuredMaxSizeBytes
    : undefined;
  const logger = createAdminMutationAuditLogger(options.logger);
  const siemDelivery = createAdminAuditSiemDelivery(auditConfig?.siem, logger);
  let writeChain = Promise.resolve();
  let rotationSequence = 0;

  function enqueueWrite(task: () => Promise<void>): Promise<void> {
    const next = writeChain.then(task, task);
    writeChain = next.catch(() => undefined);
    return next;
  }

  return {
    enabled: true,
    async recordMutation(input): Promise<void> {
      const payload = buildAdminAuditEntryPayload(input);
      const entry = signAdminAuditEntry(payload, secret);
      const line = `${JSON.stringify(entry)}\n`;
      siemDelivery?.enqueue({
        entry,
        requestId: input.requestId,
        operationId: input.operationId,
        route: input.route,
        method: input.method,
      });

      await enqueueWrite(async () => {
        try {
          if (filePath) {
            await appendAuditLineToFile(filePath, line, maxSizeBytes, () => {
              rotationSequence += 1;
              return `${filePath}.${buildRotationSuffix(rotationSequence)}`;
            });
            return;
          }

          await writeAuditLineToStdout(line);
        } catch (error) {
          logger?.error({
            err: error,
            action: entry.action,
            requestId: input.requestId ?? null,
            operationId: input.operationId ?? null,
            route: input.route ?? null,
            method: input.method ?? null,
          }, 'Failed to append admin mutation audit log');
        }
      });
    },
  };
}

function createAdminAuditSiemDelivery(
  config: AdminAuditSiemConfig | undefined,
  logger: Pick<Logger, 'error'> | undefined,
): AdminAuditSiemDelivery | undefined {
  if (!config) {
    return undefined;
  }

  let resolvedConfig: ResolvedAdminAuditSiemConfig;
  try {
    resolvedConfig = resolveAdminAuditSiemConfig(config);
  } catch (error) {
    logger?.error({
      err: error,
      siemType: config.type ?? null,
      url: typeof config.url === 'string' ? config.url : null,
    }, 'Admin audit SIEM forwarding disabled because the configuration is invalid');
    return undefined;
  }

  const pending: QueuedAdminAuditSiemEntry[] = [];
  let flushPromise: Promise<void> | null = null;

  const flushQueue = async (): Promise<void> => {
    while (pending.length > 0) {
      if (resolvedConfig.type === 'webhook') {
        const batch = pending.splice(0, pending.length);
        try {
          await sendAdminAuditWebhookBatch(resolvedConfig, batch.map((item) => item.entry));
        } catch (error) {
          logger?.error({
            err: error,
            siemType: resolvedConfig.type,
            url: resolvedConfig.url,
            batchSize: batch.length,
            requestId: batch[0]?.requestId ?? null,
            operationId: batch[0]?.operationId ?? null,
            route: batch[0]?.route ?? null,
            method: batch[0]?.method ?? null,
          }, ADMIN_AUDIT_SIEM_LOGGER_MESSAGE);
        }
        continue;
      }

      const item = pending.shift();
      if (!item) {
        continue;
      }

      try {
        await sendAdminAuditSyslogEntry(resolvedConfig, item.entry);
      } catch (error) {
        logger?.error({
          err: error,
          siemType: resolvedConfig.type,
          url: resolvedConfig.url,
          action: item.entry.action,
          requestId: item.requestId ?? null,
          operationId: item.operationId ?? null,
          route: item.route ?? null,
          method: item.method ?? null,
        }, ADMIN_AUDIT_SIEM_LOGGER_MESSAGE);
      }
    }
  };

  const scheduleFlush = (): void => {
    if (flushPromise) {
      return;
    }

    flushPromise = Promise.resolve()
      .then(flushQueue)
      .finally(() => {
        flushPromise = null;
        if (pending.length > 0) {
          scheduleFlush();
        }
      });
  };

  return {
    enqueue(item): void {
      pending.push(item);
      scheduleFlush();
    },
  };
}

export function buildAdminMutationAuditContext(request: FastifyRequest): AdminMutationAuditContext {
  const adminAuth = request as FastifyRequest & {
    adminAuth?: {
      actor?: string | null;
    } | null;
  };

  return {
    actor: resolveAdminAuditActor(adminAuth.adminAuth?.actor),
    sourceIp: resolveAdminRequesterIp(request),
    requestId: request.id,
    operationId: getAdminOperationId(request),
    route: request.routeOptions.url,
    method: request.method,
  };
}

export function resolveAdminAuditAction(request: FastifyRequest, detail?: string): string {
  const baseAction = getAdminOperationId(request)
    ?? `${request.method} ${request.routeOptions.url ?? request.url.split('?')[0]}`;
  return detail ? `${baseAction}:${detail}` : baseAction;
}

function resolveAdminAuditSiemConfig(
  config: AdminAuditSiemConfig,
): ResolvedAdminAuditSiemConfig {
  const url = typeof config.url === 'string' ? config.url.trim() : '';
  if (!url) {
    throw new Error('admin.audit.siem.url must be a non-empty string');
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    throw new Error('admin.audit.siem.url must be a valid absolute URL', { cause: error });
  }

  if (parsed.username || parsed.password) {
    throw new Error('admin.audit.siem.url must not include username/password credentials');
  }

  if (!parsed.hostname) {
    throw new Error('admin.audit.siem.url must include a hostname');
  }

  if (config.type === 'webhook') {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('admin.audit.siem.url must use http:// or https:// when type is "webhook"');
    }

    const authHeader = typeof config.authHeader === 'string' ? config.authHeader.trim() : '';

    return {
      type: 'webhook',
      url,
      ...(authHeader ? { authHeader } : {}),
    };
  }

  if (config.type !== 'syslog') {
    throw new Error('admin.audit.siem.type must be "webhook" or "syslog"');
  }

  if (parsed.protocol !== 'udp:' && parsed.protocol !== 'tcp:') {
    throw new Error('admin.audit.siem.url must use udp:// or tcp:// when type is "syslog"');
  }

  if (parsed.pathname !== '' && parsed.pathname !== '/') {
    throw new Error('admin.audit.siem.url must not include a path when type is "syslog"');
  }

  if (parsed.search.length > 0 || parsed.hash.length > 0) {
    throw new Error('admin.audit.siem.url must not include query parameters or fragments when type is "syslog"');
  }

  const port = parsed.port ? Number.parseInt(parsed.port, 10) : ADMIN_AUDIT_SIEM_DEFAULT_SYSLOG_PORT;
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('admin.audit.siem.url must include a valid syslog port');
  }

  return {
    type: 'syslog',
    url,
    protocol: parsed.protocol,
    host: parsed.hostname,
    port,
    facility: resolveAdminAuditSyslogFacilityCode(config.facility),
  };
}

function resolveAdminAuditSyslogFacilityCode(
  facility: AdminAuditSiemFacility | undefined,
): number {
  return facility ? ADMIN_AUDIT_SYSLOG_FACILITY_CODES[facility] : ADMIN_AUDIT_SYSLOG_FACILITY_CODES.user;
}

async function sendAdminAuditWebhookBatch(
  config: Extract<ResolvedAdminAuditSiemConfig, { type: 'webhook' }>,
  entries: AdminAuditEntry[],
): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ADMIN_AUDIT_SIEM_TIMEOUT_MS);

  try {
    const response = await fetch(config.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-ndjson',
        ...(config.authHeader ? { authorization: config.authHeader } : {}),
      },
      body: `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n`,
      signal: controller.signal,
    });

    if (!response.ok) {
      const responseText = await readAdminAuditSiemResponseText(response);
      throw new Error(
        `Webhook SIEM responded with ${response.status}${responseText ? `: ${responseText}` : ''}`,
      );
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function readAdminAuditSiemResponseText(response: Response): Promise<string> {
  try {
    return truncateAdminAuditSiemValue(await response.text(), 256);
  } catch {
    return '';
  }
}

function truncateAdminAuditSiemValue(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}...`;
}

async function sendAdminAuditSyslogEntry(
  config: Extract<ResolvedAdminAuditSiemConfig, { type: 'syslog' }>,
  entry: AdminAuditEntry,
): Promise<void> {
  const message = buildAdminAuditSyslogMessage(config.facility, entry);
  if (config.protocol === 'udp:') {
    await sendAdminAuditSyslogUdpMessage(config.host, config.port, message);
    return;
  }

  await sendAdminAuditSyslogTcpMessage(config.host, config.port, message);
}

function buildAdminAuditSyslogMessage(facilityCode: number, entry: AdminAuditEntry): string {
  const priority = facilityCode * 8 + ADMIN_AUDIT_SYSLOG_SEVERITY_INFO;
  const timestamp = Number.isNaN(Date.parse(entry.timestamp))
    ? new Date().toISOString()
    : entry.timestamp;
  const host = sanitizeAdminAuditSyslogToken(os.hostname(), 255);
  const appName = sanitizeAdminAuditSyslogToken(ADMIN_AUDIT_SYSLOG_APP_NAME, 48);
  const processId = sanitizeAdminAuditSyslogToken(String(process.pid), 128);
  const messageId = sanitizeAdminAuditSyslogToken(ADMIN_AUDIT_SYSLOG_MSG_ID, 32);
  return `<${priority}>1 ${timestamp} ${host} ${appName} ${processId} ${messageId} - ${JSON.stringify(entry)}`;
}

function sanitizeAdminAuditSyslogToken(value: string, maxLength: number): string {
  const normalized = value
    .trim()
    .replace(/[^\x21-\x7e]/g, '-')
    .slice(0, maxLength);
  return normalized.length > 0 ? normalized : '-';
}

async function sendAdminAuditSyslogUdpMessage(
  host: string,
  port: number,
  message: string,
): Promise<void> {
  const address = await lookup(host);
  const socket = dgram.createSocket(address.family === 6 ? 'udp6' : 'udp4');

  await new Promise<void>((resolve, reject) => {
    socket.send(Buffer.from(message, 'utf8'), port, address.address, (error) => {
      socket.close();
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function sendAdminAuditSyslogTcpMessage(
  host: string,
  port: number,
  message: string,
): Promise<void> {
  const frame = `${Buffer.byteLength(message, 'utf8')} ${message}`;

  await new Promise<void>((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let settled = false;

    const cleanup = (): void => {
      socket.removeAllListeners('connect');
      socket.removeAllListeners('error');
      socket.removeAllListeners('timeout');
    };

    const resolveOnce = (): void => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      resolve();
    };

    const rejectOnce = (error: Error): void => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      socket.destroy();
      reject(error);
    };

    socket.setTimeout(ADMIN_AUDIT_SIEM_TIMEOUT_MS);
    socket.once('timeout', () => rejectOnce(new Error('Syslog TCP delivery timed out')));
    socket.once('error', rejectOnce);
    socket.once('connect', () => {
      socket.end(frame, 'utf8', resolveOnce);
    });
  });
}

export function signAdminAuditEntry(
  payload: AdminAuditEntryPayload,
  secret: string,
): AdminAuditEntry {
  return {
    ...payload,
    hmac: computeAdminAuditEntryHmac(payload, secret),
  };
}

export function computeAdminAuditEntryHmac(
  payload: AdminAuditEntryPayload,
  secret: string,
): string {
  return createHmac('sha256', secret)
    .update(JSON.stringify(payload))
    .digest('hex');
}

export function verifyAdminAuditEntryHmac(entry: AdminAuditEntry, secret: string): boolean {
  const { hmac, ...payload } = entry;
  return computeAdminAuditEntryHmac(payload, secret) === hmac;
}

export async function queryAdminAuditEntries(
  options: QueryAdminAuditEntriesOptions,
): Promise<QueryAdminAuditEntriesResult> {
  const sinceMs = typeof options.since === 'string' ? Date.parse(options.since) : undefined;
  const untilMs = typeof options.until === 'string' ? Date.parse(options.until) : undefined;
  const files = await listAdminAuditFiles(options.filePath);
  const matches: Array<{
    entry: AdminAuditEntry;
    timestampMs: number;
    order: number;
  }> = [];
  let order = 0;

  for (const filePath of files) {
    let content: string;
    try {
      content = await fs.readFile(filePath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        continue;
      }

      throw error;
    }

    const lines = content.split('\n');
    for (const line of lines) {
      const normalizedLine = line.trim();
      if (normalizedLine.length === 0) {
        continue;
      }

      const entry = parseAdminAuditEntry(normalizedLine);
      if (!entry || !verifyAdminAuditEntryHmac(entry, options.secret)) {
        continue;
      }

      const timestampMs = Date.parse(entry.timestamp);
      if (Number.isNaN(timestampMs)) {
        continue;
      }

      if (options.actor && entry.actor !== options.actor) {
        continue;
      }

      if (options.action && !matchesAuditActionFilter(entry.action, options.action)) {
        continue;
      }

      if (sinceMs !== undefined && timestampMs < sinceMs) {
        continue;
      }

      if (untilMs !== undefined && timestampMs >= untilMs) {
        continue;
      }

      matches.push({
        entry,
        timestampMs,
        order,
      });
      order += 1;
    }
  }

  matches.sort((left, right) => (
    right.timestampMs - left.timestampMs
    || right.order - left.order
  ));

  const entries = matches.slice(0, options.limit).map((match) => match.entry);
  return {
    entries,
    totalMatched: matches.length,
    hasMore: matches.length > entries.length,
    nextUntil: matches.length > entries.length && entries.length > 0
      ? entries[entries.length - 1].timestamp
      : null,
  };
}

function buildAdminAuditEntryPayload(input: {
  actor?: string | null;
  action: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  sourceIp: string;
}): AdminAuditEntryPayload {
  return {
    timestamp: new Date().toISOString(),
    actor: resolveAdminAuditActor(input.actor),
    action: resolveAdminAuditActionLabel(input.action),
    before: cloneAdminAuditValue(input.before),
    after: cloneAdminAuditValue(input.after),
    sourceIp: resolveAdminAuditSourceIp(input.sourceIp),
  };
}

function cloneAdminAuditValue(value: unknown): Record<string, unknown> | null {
  if (value === undefined) {
    return null;
  }

  return normalizeAdminAuditSnapshot(structuredClone(value)) ?? null;
}

function resolveAdminAuditActor(actor: string | null | undefined): string {
  if (typeof actor !== 'string') {
    return 'anonymous';
  }

  const normalized = actor.trim();
  return normalized.length > 0 ? normalized : 'anonymous';
}

function resolveAdminAuditSourceIp(sourceIp: string): string {
  const normalized = sourceIp.trim();
  return normalized.length > 0 ? normalized : 'unknown';
}

function resolveAdminAuditActionLabel(action: string): string {
  const normalized = action.trim();
  return normalized.length > 0 ? normalized : 'unknown';
}

export function parseAdminAuditEntry(value: string | Record<string, unknown>): AdminAuditEntry | null {
  const parsed = typeof value === 'string'
    ? parseAdminAuditEntryJson(value)
    : value;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const entry = parsed as Record<string, unknown>;
  const timestamp = typeof entry.timestamp === 'string' ? entry.timestamp.trim() : '';
  const actor = typeof entry.actor === 'string' ? entry.actor.trim() : '';
  const action = typeof entry.action === 'string' ? entry.action.trim() : '';
  const sourceIp = typeof entry.sourceIp === 'string' ? entry.sourceIp.trim() : '';
  const hmac = typeof entry.hmac === 'string' ? entry.hmac.trim() : '';
  if (!timestamp || !actor || !action || !sourceIp || !hmac) {
    return null;
  }

  if (!Object.hasOwn(entry, 'before') || !Object.hasOwn(entry, 'after')) {
    return null;
  }

  const before = normalizeAdminAuditSnapshot(entry.before);
  const after = normalizeAdminAuditSnapshot(entry.after);
  if (before === undefined || after === undefined) {
    return null;
  }

  return {
    timestamp,
    actor,
    action,
    before,
    after,
    sourceIp,
    hmac,
  };
}

function resolveAdminRequesterIp(request: FastifyRequest): string {
  const fastifyIp = typeof request.ip === 'string' ? request.ip.trim() : '';
  if (fastifyIp) {
    return fastifyIp;
  }

  const socketIp = typeof request.raw.socket.remoteAddress === 'string'
    ? request.raw.socket.remoteAddress.trim()
    : '';
  return socketIp || 'unknown';
}

function getAdminOperationId(request: FastifyRequest): string | undefined {
  const schema = request.routeOptions.schema as Record<string, unknown> | undefined;
  return typeof schema?.operationId === 'string' ? schema.operationId : undefined;
}

async function appendAuditLineToFile(
  filePath: string,
  line: string,
  maxSizeBytes: number | undefined,
  buildRotatedFilePath: () => string,
): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const lineSize = Buffer.byteLength(line);

  if (maxSizeBytes !== undefined) {
    const currentSize = await getAuditFileSize(filePath);
    if (currentSize > 0 && currentSize + lineSize > maxSizeBytes) {
      await fs.rename(filePath, buildRotatedFilePath());
    }
  }

  await fs.appendFile(filePath, line, 'utf8');
}

async function getAuditFileSize(filePath: string): Promise<number> {
  try {
    const stats = await fs.stat(filePath);
    return stats.size;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return 0;
    }

    throw error;
  }
}

async function writeAuditLineToStdout(line: string): Promise<void> {
  if (process.stdout.write(line)) {
    return;
  }

  await once(process.stdout, 'drain');
}

function buildRotationSuffix(sequence: number): string {
  return `${new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')}-${sequence}`;
}

async function listAdminAuditFiles(filePath: string): Promise<string[]> {
  const directory = path.dirname(filePath);
  const fileName = path.basename(filePath);
  let names: string[];
  try {
    names = await fs.readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [filePath];
    }

    throw error;
  }

  const filesWithStats = await Promise.all(
    names
      .filter((name) => name === fileName || name.startsWith(`${fileName}.`))
      .map(async (name) => {
        const resolvedPath = path.join(directory, name);
        try {
          const stats = await fs.stat(resolvedPath);
          return {
            filePath: resolvedPath,
            mtimeMs: stats.mtimeMs,
            isCurrent: name === fileName,
          };
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return null;
          }

          throw error;
        }
      }),
  );

  const existingFiles = filesWithStats
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((left, right) => (
      left.mtimeMs - right.mtimeMs
      || Number(left.isCurrent) - Number(right.isCurrent)
      || left.filePath.localeCompare(right.filePath)
    ))
    .map((entry) => entry.filePath);

  if (!existingFiles.includes(filePath)) {
    existingFiles.push(filePath);
  }

  return existingFiles;
}

function matchesAuditActionFilter(action: string, filter: string): boolean {
  return action === filter || action.startsWith(`${filter}:`);
}

function parseAdminAuditEntryJson(value: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function normalizeAdminAuditSnapshot(
  value: unknown,
): Record<string, unknown> | null | undefined {
  if (value === null) {
    return null;
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return undefined;
}

function createAdminMutationAuditLogger(
  logger: Logger | undefined,
): Pick<Logger, 'error'> | undefined {
  if (!logger) {
    return undefined;
  }

  return typeof logger.child === 'function'
    ? logger.child({ audit: true, auditScope: 'admin-mutations' })
    : logger;
}
