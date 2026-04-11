import type { AdminAuthRole } from '../../config/schema.js';
import type {
  AdminKeyCreateRequest,
  AdminKeyCreateResponse,
  AdminKeyRevokeResponse,
  AdminKeysListResponse,
  AdminKeyResponse,
} from '../../shared/api-types.js';
import type { KeysServiceContext } from '../context.js';
import { AdminServiceError } from './errors.js';

export interface KeysService {
  listKeys(): AdminKeysListResponse;
  createKey(request: AdminKeyCreateRequest): AdminKeyCreateResponse;
  revokeKey(id: string): AdminKeyRevokeResponse;
}

export function createKeysService(ctx: KeysServiceContext): KeysService {
  return {
    listKeys(): AdminKeysListResponse {
      return {
        keys: ctx.keyStore.listKeys().map(toAdminKeyResponse),
      };
    },

    createKey(request: AdminKeyCreateRequest): AdminKeyCreateResponse {
      const parsedRequest = resolveCreateKeyRequest(request);
      const existingKey = ctx.keyStore.listKeys().find((record) => record.name === parsedRequest.name);
      if (existingKey) {
        throw new AdminServiceError(400, `Admin API key name "${parsedRequest.name}" already exists`);
      }

      const created = ctx.keyStore.createKey(parsedRequest);
      return {
        key: toAdminKeyResponse(created.record),
        plaintextKey: created.plaintextKey,
      };
    },

    revokeKey(id: string): AdminKeyRevokeResponse {
      const revoked = ctx.keyStore.revokeKey(id);
      if (!revoked) {
        throw new AdminServiceError(404, `Admin API key "${id}" not found`);
      }

      return {
        ok: true,
        key: toAdminKeyResponse(revoked),
      };
    },
  };
}

function resolveCreateKeyRequest(request: AdminKeyCreateRequest): {
  name: string;
  role: AdminAuthRole;
  scopes: string[];
  expiresAt?: string;
} {
  const name = typeof request.name === 'string' ? request.name.trim() : '';
  if (!name) {
    throw new AdminServiceError(400, 'Body must include a non-empty "name"');
  }

  const role = resolveAdminKeyRole(request.role);
  const scopes = resolveAdminKeyScopes(request.scopes);
  const expiresAt = resolveOptionalIsoTimestamp(request.expiresAt, 'expiresAt');

  return {
    name,
    role,
    scopes,
    ...(expiresAt ? { expiresAt } : {}),
  };
}

function resolveAdminKeyRole(value: string | undefined): AdminAuthRole {
  if (value === undefined || value === 'admin' || value === 'viewer') {
    return value ?? 'admin';
  }

  throw new AdminServiceError(400, 'Body field "role" must be "admin" or "viewer"');
}

function resolveAdminKeyScopes(value: readonly string[] | undefined): string[] {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new AdminServiceError(400, 'Body field "scopes" must be an array of non-empty strings');
  }

  const scopes = value
    .filter((scope): scope is string => typeof scope === 'string')
    .map((scope) => scope.trim())
    .filter((scope) => scope.length > 0);

  if (scopes.length !== value.length) {
    throw new AdminServiceError(400, 'Body field "scopes" must contain only non-empty strings');
  }

  return Array.from(new Set(scopes));
}

function resolveOptionalIsoTimestamp(value: string | undefined, field: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AdminServiceError(400, `Body field "${field}" must be a valid ISO 8601 timestamp`);
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AdminServiceError(400, `Body field "${field}" must be a valid ISO 8601 timestamp`);
  }

  return parsed.toISOString();
}

function toAdminKeyResponse(record: {
  id: string;
  name: string;
  role: AdminAuthRole;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt?: string;
  revokedAt?: string;
}): AdminKeyResponse {
  return {
    id: record.id,
    name: record.name,
    role: record.role,
    scopes: [...record.scopes],
    createdAt: record.createdAt,
    lastUsedAt: record.lastUsedAt,
    expiresAt: record.expiresAt ?? null,
    revokedAt: record.revokedAt ?? null,
  };
}
