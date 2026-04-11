import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyRequest } from 'fastify';
import type { Logger } from 'pino';
import type { AdminConfig } from '../config/schema.js';

export interface AdminAuditEntryPayload {
  timestamp: string;
  actor: string;
  action: string;
  before: unknown;
  after: unknown;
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
    before?: unknown;
    after?: unknown;
    sourceIp: string;
    requestId?: string;
    operationId?: string;
    route?: string;
    method?: string;
  }): Promise<void>;
}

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
  const maxSizeBytes = Number.isInteger(options.adminConfig?.audit?.maxSizeBytes)
    ? options.adminConfig.audit!.maxSizeBytes as number
    : undefined;
  const logger = createAdminMutationAuditLogger(options.logger);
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

function buildAdminAuditEntryPayload(input: {
  actor?: string | null;
  action: string;
  before?: unknown;
  after?: unknown;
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

function cloneAdminAuditValue(value: unknown): unknown {
  if (value === undefined) {
    return null;
  }

  return structuredClone(value);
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
