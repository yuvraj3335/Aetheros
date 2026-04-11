import type { AuditEntriesQuery, AuditEntriesResponse } from '../../shared/api-types.js';
import {
  queryAdminAuditEntries,
} from '../audit-log.js';
import type { AuditServiceContext } from '../context.js';
import { AdminServiceError } from './errors.js';

const DEFAULT_AUDIT_QUERY_LIMIT = 100;
const MAX_AUDIT_QUERY_LIMIT = 1000;

interface ResolvedAuditEntriesQuery {
  actor?: string;
  action?: string;
  since?: string;
  until?: string;
  limit: number;
}

export interface AuditService {
  getEntries(query: AuditEntriesQuery): Promise<AuditEntriesResponse>;
}

export function createAuditService(ctx: AuditServiceContext): AuditService {
  return {
    async getEntries(query): Promise<AuditEntriesResponse> {
      const auditConfig = resolveAuditReaderConfig(ctx);
      const resolvedQuery = resolveAuditEntriesQuery(query);
      const result = await queryAdminAuditEntries({
        ...auditConfig,
        ...resolvedQuery,
      });

      return {
        entries: result.entries,
        page: {
          limit: resolvedQuery.limit,
          returned: result.entries.length,
          totalMatched: result.totalMatched,
          hasMore: result.hasMore,
          nextUntil: result.nextUntil,
        },
      };
    },
  };
}

export function resolveAuditEntriesQuery(query: AuditEntriesQuery): ResolvedAuditEntriesQuery {
  const actor = normalizeOptionalQueryValue(query.actor);
  const action = normalizeOptionalQueryValue(query.action);
  const limit = resolveAuditQueryLimit(query.limit);
  const since = resolveAuditTimestampQuery(query.since, 'since');
  const until = resolveAuditTimestampQuery(query.until, 'until');

  if (since && until && Date.parse(since) >= Date.parse(until)) {
    throw new AdminServiceError(400, 'Query parameter "since" must be earlier than "until"');
  }

  return {
    ...(actor ? { actor } : {}),
    ...(action ? { action } : {}),
    ...(since ? { since } : {}),
    ...(until ? { until } : {}),
    limit,
  };
}

function normalizeOptionalQueryValue(value: string | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function resolveAuditQueryLimit(value: string | undefined): number {
  if (value === undefined || value === '') {
    return DEFAULT_AUDIT_QUERY_LIMIT;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new AdminServiceError(400, 'Query parameter "limit" must be an integer');
  }

  if (parsed < 1) {
    throw new AdminServiceError(400, 'Query parameter "limit" must be at least 1');
  }

  return Math.min(parsed, MAX_AUDIT_QUERY_LIMIT);
}

function resolveAuditReaderConfig(ctx: AuditServiceContext): {
  secret: string;
  filePath: string;
} {
  const secret = typeof ctx.adminConfig?.auditHmacSecret === 'string'
    ? ctx.adminConfig.auditHmacSecret.trim()
    : '';
  if (!secret) {
    throw new AdminServiceError(404, 'Admin audit log is not enabled');
  }

  const filePath = typeof ctx.adminConfig?.audit?.filePath === 'string'
    ? ctx.adminConfig.audit.filePath.trim()
    : '';
  if (!filePath) {
    throw new AdminServiceError(503, 'Admin audit log requires admin.audit.filePath to serve audit history');
  }

  return {
    secret,
    filePath,
  };
}

function resolveAuditTimestampQuery(
  value: string | undefined,
  name: 'since' | 'until',
): string | undefined {
  const normalized = normalizeOptionalQueryValue(value);
  if (!normalized) {
    return undefined;
  }

  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) {
    throw new AdminServiceError(400, `Query parameter "${name}" must be a valid ISO 8601 timestamp`);
  }

  return new Date(parsed).toISOString();
}
