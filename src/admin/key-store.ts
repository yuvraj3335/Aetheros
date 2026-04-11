import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AdminAuthRole } from '../config/schema.js';

export interface AdminKeyRecord {
  id: string;
  name: string;
  keyHash: string;
  role: AdminAuthRole;
  scopes: string[];
  expiresAt?: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt?: string;
}

export interface AdminBootstrapKeyRegistration {
  name: string;
  secret: string;
  role: AdminAuthRole;
}

export interface AdminKeyStore {
  readonly storePath: string | null;
  listKeys(): AdminKeyRecord[];
  getKey(id: string): AdminKeyRecord | null;
  createKey(input: {
    name: string;
    role: AdminAuthRole;
    scopes: readonly string[];
    expiresAt?: string;
  }): {
    plaintextKey: string;
    record: AdminKeyRecord;
  };
  markKeyUsed(id: string): AdminKeyRecord | null;
  revokeKey(id: string): AdminKeyRecord | null;
  rotateKey(id: string, input: {
    gracePeriodMs: number;
  }): {
    plaintextKey: string;
    record: AdminKeyRecord;
    rotatedRecord: AdminKeyRecord;
  } | null;
  syncBootstrapKeys(keys: readonly AdminBootstrapKeyRegistration[]): AdminKeyRecord[];
}

interface PersistedAdminKeyStore {
  version: 1;
  keys: AdminKeyRecord[];
}

const ADMIN_KEY_STORE_VERSION = 1;
const BOOTSTRAP_KEY_ID_PREFIX = 'bootstrap:';

export function createAdminKeyStore(options: {
  storePath?: string;
  now?: () => Date;
} = {}): AdminKeyStore {
  const storePath = normalizeStorePath(options.storePath);
  const now = options.now ?? (() => new Date());
  const records = storePath ? loadAdminKeyStoreFromDisk(storePath) : [];

  function persist(): void {
    if (!storePath) {
      return;
    }

    const payload: PersistedAdminKeyStore = {
      version: ADMIN_KEY_STORE_VERSION,
      keys: records.map(cloneAdminKeyRecord),
    };
    const serialized = `${JSON.stringify(payload, null, 2)}\n`;
    const directory = path.dirname(storePath);
    const tempFilePath = `${storePath}.tmp`;

    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(tempFilePath, serialized, 'utf8');
    fs.renameSync(tempFilePath, storePath);
  }

  function upsertRecord(nextRecord: AdminKeyRecord): void {
    const existingIndex = records.findIndex((record) => record.id === nextRecord.id);
    if (existingIndex === -1) {
      records.push(nextRecord);
      return;
    }

    records[existingIndex] = nextRecord;
  }

  return {
    storePath,
    listKeys(): AdminKeyRecord[] {
      return records.map(cloneAdminKeyRecord);
    },
    getKey(id: string): AdminKeyRecord | null {
      const record = records.find((candidate) => candidate.id === id);
      return record ? cloneAdminKeyRecord(record) : null;
    },
    createKey(input): {
      plaintextKey: string;
      record: AdminKeyRecord;
    } {
      const plaintextKey = generateAdminApiKeySecret();
      const record: AdminKeyRecord = {
        id: randomUUID(),
        name: input.name.trim(),
        keyHash: hashAdminApiKey(plaintextKey),
        role: input.role,
        scopes: normalizeCreateKeyScopes(input.scopes),
        createdAt: now().toISOString(),
        lastUsedAt: null,
        ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
      };

      records.push(record);
      persist();

      return {
        plaintextKey,
        record: cloneAdminKeyRecord(record),
      };
    },
    markKeyUsed(id: string): AdminKeyRecord | null {
      const existingRecord = records.find((candidate) => candidate.id === id);
      if (!existingRecord) {
        return null;
      }

      existingRecord.lastUsedAt = now().toISOString();
      persist();

      return cloneAdminKeyRecord(existingRecord);
    },
    revokeKey(id: string): AdminKeyRecord | null {
      const existingRecord = records.find((candidate) => candidate.id === id);
      if (!existingRecord) {
        return null;
      }

      if (!existingRecord.revokedAt) {
        existingRecord.revokedAt = now().toISOString();
        persist();
      }

      return cloneAdminKeyRecord(existingRecord);
    },
    rotateKey(id, input) {
      const existingRecord = records.find((candidate) => candidate.id === id);
      if (!existingRecord) {
        return null;
      }

      const rotationTime = now();
      const gracePeriodMs = Number.isInteger(input.gracePeriodMs) && input.gracePeriodMs >= 0
        ? input.gracePeriodMs
        : 0;
      const plaintextKey = generateAdminApiKeySecret();

      existingRecord.expiresAt = new Date(rotationTime.getTime() + gracePeriodMs).toISOString();

      const replacementRecord: AdminKeyRecord = {
        id: randomUUID(),
        name: existingRecord.name,
        keyHash: hashAdminApiKey(plaintextKey),
        role: existingRecord.role,
        scopes: [...existingRecord.scopes],
        createdAt: rotationTime.toISOString(),
        lastUsedAt: null,
      };

      records.push(replacementRecord);
      persist();

      return {
        plaintextKey,
        record: cloneAdminKeyRecord(replacementRecord),
        rotatedRecord: cloneAdminKeyRecord(existingRecord),
      };
    },
    syncBootstrapKeys(keys: readonly AdminBootstrapKeyRegistration[]): AdminKeyRecord[] {
      let changed = false;
      const syncedRecords: AdminKeyRecord[] = [];
      const nextBootstrapIds = new Set(keys.map((key) => buildBootstrapKeyId(key.name)));

      for (const key of keys) {
        const bootstrapId = buildBootstrapKeyId(key.name);
        const existingRecord = records.find((record) => record.id === bootstrapId);
        const nextKeyHash = hashAdminApiKey(key.secret);
        const nextRecord: AdminKeyRecord = {
          id: bootstrapId,
          name: key.name,
          keyHash: nextKeyHash,
          role: key.role,
          scopes: ['*'],
          createdAt: existingRecord?.createdAt ?? now().toISOString(),
          lastUsedAt: existingRecord?.lastUsedAt ?? null,
          ...(existingRecord?.revokedAt && existingRecord.keyHash === nextKeyHash
            ? { revokedAt: existingRecord.revokedAt }
            : {}),
        };

        if (!existingRecord || !adminKeyRecordEquals(existingRecord, nextRecord)) {
          changed = true;
          upsertRecord(nextRecord);
        }

        syncedRecords.push(cloneAdminKeyRecord(nextRecord));
      }

      for (let index = records.length - 1; index >= 0; index -= 1) {
        const record = records[index];
        if (record && record.id.startsWith('bootstrap:') && !nextBootstrapIds.has(record.id)) {
          records.splice(index, 1);
          changed = true;
        }
      }

      if (changed) {
        persist();
      }

      return syncedRecords;
    },
  };
}

export function hashAdminApiKey(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

function generateAdminApiKeySecret(): string {
  return randomBytes(32).toString('base64url');
}

function buildBootstrapKeyId(name: string): string {
  const digest = createHash('sha256').update(name).digest('hex');
  return `${BOOTSTRAP_KEY_ID_PREFIX}${digest.slice(0, 24)}`;
}

export function isBootstrapAdminKeyId(id: string): boolean {
  return id.startsWith(BOOTSTRAP_KEY_ID_PREFIX);
}

function normalizeStorePath(storePath: string | undefined): string | null {
  if (typeof storePath !== 'string') {
    return null;
  }

  const trimmed = storePath.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function loadAdminKeyStoreFromDisk(storePath: string): AdminKeyRecord[] {
  if (!fs.existsSync(storePath)) {
    return [];
  }

  const content = fs.readFileSync(storePath, 'utf8').trim();
  if (!content) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse admin key store "${storePath}": ${message}`, { cause: error });
  }

  if (!isPlainObject(parsed) || parsed.version !== ADMIN_KEY_STORE_VERSION || !Array.isArray(parsed.keys)) {
    throw new Error(`Admin key store "${storePath}" must contain { "version": 1, "keys": [...] }`);
  }

  return parsed.keys.map((value, index) => normalizePersistedAdminKeyRecord(value, index, storePath));
}

function normalizePersistedAdminKeyRecord(
  value: unknown,
  index: number,
  storePath: string,
): AdminKeyRecord {
  if (!isPlainObject(value)) {
    throw new Error(`Admin key store "${storePath}" entry #${index + 1} must be an object`);
  }

  const id = readRequiredString(value.id, storePath, index, 'id');
  const name = readRequiredString(value.name, storePath, index, 'name');
  const keyHash = readRequiredString(value.keyHash, storePath, index, 'keyHash');
  const role = value.role === 'admin' || value.role === 'viewer'
    ? value.role
    : invalidAdminKeyStoreEntry(storePath, index, 'role must be "admin" or "viewer"');
  const createdAt = readRequiredString(value.createdAt, storePath, index, 'createdAt');
  const lastUsedAt = value.lastUsedAt === null
    ? null
    : readRequiredString(value.lastUsedAt, storePath, index, 'lastUsedAt');
  const scopes = normalizeScopes(value.scopes, storePath, index);
  const expiresAt = value.expiresAt === undefined
    ? undefined
    : readRequiredString(value.expiresAt, storePath, index, 'expiresAt');
  const revokedAt = value.revokedAt === undefined
    ? undefined
    : readRequiredString(value.revokedAt, storePath, index, 'revokedAt');

  return {
    id,
    name,
    keyHash,
    role,
    scopes,
    ...(expiresAt ? { expiresAt } : {}),
    createdAt,
    lastUsedAt,
    ...(revokedAt ? { revokedAt } : {}),
  };
}

function normalizeScopes(
  value: unknown,
  storePath: string,
  index: number,
): string[] {
  if (!Array.isArray(value)) {
    invalidAdminKeyStoreEntry(storePath, index, 'scopes must be an array');
  }

  const scopes = value
    .filter((scope): scope is string => typeof scope === 'string')
    .map((scope) => scope.trim())
    .filter((scope) => scope.length > 0);

  if (scopes.length === 0 || scopes.length !== value.length) {
    invalidAdminKeyStoreEntry(storePath, index, 'scopes must contain only non-empty strings');
  }

  return Array.from(new Set(scopes));
}

function normalizeCreateKeyScopes(value: readonly string[]): string[] {
  const scopes = value
    .map((scope) => scope.trim())
    .filter((scope) => scope.length > 0);

  if (scopes.length === 0 && value.length > 0) {
    throw new Error('Admin API key scopes must contain only non-empty strings');
  }

  return Array.from(new Set(scopes));
}

function readRequiredString(
  value: unknown,
  storePath: string,
  index: number,
  field: string,
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    invalidAdminKeyStoreEntry(storePath, index, `${field} must be a non-empty string`);
  }

  return value.trim();
}

function invalidAdminKeyStoreEntry(storePath: string, index: number, message: string): never {
  throw new Error(`Admin key store "${storePath}" entry #${index + 1} ${message}`);
}

function adminKeyRecordEquals(left: AdminKeyRecord, right: AdminKeyRecord): boolean {
  return left.id === right.id
    && left.name === right.name
    && left.keyHash === right.keyHash
    && left.role === right.role
    && left.createdAt === right.createdAt
    && left.lastUsedAt === right.lastUsedAt
    && left.expiresAt === right.expiresAt
    && left.revokedAt === right.revokedAt
    && left.scopes.length === right.scopes.length
    && left.scopes.every((scope, index) => scope === right.scopes[index]);
}

function cloneAdminKeyRecord(record: AdminKeyRecord): AdminKeyRecord {
  return {
    ...record,
    scopes: [...record.scopes],
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
