import { DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS } from '../config/schema.js';
import type { AdminHubHeartbeatPayload, HubInstanceSummary } from '../shared/api-types.js';
import {
  INTERNAL_TARGET_DESCRIPTION,
  parseValidatedTargetUrl,
  TargetUrlValidationError,
} from '../utils/target-url-validation.js';

type HubInstanceRecord = Omit<AdminHubHeartbeatPayload, 'configVersion'> & {
  configVersion: string | null;
  lastHeartbeatAt: string;
};

export interface HubRegistrationUrlValidationOptions {
  allowInternalAdminUrls?: boolean;
}

const HUB_ADMIN_URL_BASE_REQUIREMENT =
  'Hub adminUrl must be a valid absolute http:// or https:// URL pointing to the sidecar admin API.';

function buildHubRegistrationUrlMessage(error: TargetUrlValidationError): string {
  switch (error.code) {
    case 'credentials-not-allowed':
      return `${HUB_ADMIN_URL_BASE_REQUIREMENT} Inline username/password credentials are not allowed.`;
    case 'internal-target':
      return `${HUB_ADMIN_URL_BASE_REQUIREMENT} The host must not target ${INTERNAL_TARGET_DESCRIPTION}.`;
    case 'invalid-url':
    case 'unsupported-protocol':
    default:
      return HUB_ADMIN_URL_BASE_REQUIREMENT;
  }
}

function normalizeHeartbeatIntervalMs(value: number | undefined): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS;
}

export function validateHubRegistrationUrl(
  value: string,
  options: HubRegistrationUrlValidationOptions = {},
): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error(HUB_ADMIN_URL_BASE_REQUIREMENT);
  }

  try {
    parseValidatedTargetUrl(trimmed, {
      allowInternalTargets: options.allowInternalAdminUrls === true,
    });
  } catch (error) {
    if (error instanceof TargetUrlValidationError) {
      throw new Error(buildHubRegistrationUrlMessage(error), { cause: error });
    }

    throw error;
  }

  return trimmed;
}

function buildInstanceName(adminUrl: string, instanceId: string): string {
  try {
    const url = new URL(adminUrl);
    return url.host || url.hostname || instanceId;
  } catch {
    return instanceId;
  }
}

function buildExpiry(record: HubInstanceRecord): Date {
  return new Date(
    Date.parse(record.lastHeartbeatAt) + (record.heartbeatIntervalMs * 2),
  );
}

function isExpired(record: HubInstanceRecord, now: Date): boolean {
  return buildExpiry(record).getTime() <= now.getTime();
}

function toSummary(record: HubInstanceRecord): Omit<HubInstanceSummary, 'health'> {
  return {
    instanceId: record.instanceId,
    instanceName: buildInstanceName(record.adminUrl, record.instanceId),
    adminUrl: record.adminUrl,
    version: record.version,
    startedAt: record.startedAt,
    lastHeartbeatAt: record.lastHeartbeatAt,
    heartbeatIntervalMs: record.heartbeatIntervalMs,
    expiresAt: buildExpiry(record).toISOString(),
    configVersion: record.configVersion ?? null,
  };
}

export class HubInstanceRegistry {
  private readonly instances = new Map<string, HubInstanceRecord>();

  constructor(private readonly options: HubRegistrationUrlValidationOptions = {}) {}

  register(payload: AdminHubHeartbeatPayload, receivedAt = new Date()): Omit<HubInstanceSummary, 'health'> {
    const record: HubInstanceRecord = {
      ...payload,
      adminUrl: validateHubRegistrationUrl(payload.adminUrl, this.options),
      heartbeatIntervalMs: normalizeHeartbeatIntervalMs(payload.heartbeatIntervalMs),
      configVersion: payload.configVersion ?? null,
      lastHeartbeatAt: receivedAt.toISOString(),
    };

    this.instances.set(record.instanceId, record);
    return toSummary(record);
  }

  list(now = new Date()): Array<Omit<HubInstanceSummary, 'health'>> {
    this.prune(now);

    return [...this.instances.values()]
      .map((record) => toSummary(record))
      .sort((left, right) => (
        left.instanceName.localeCompare(right.instanceName)
        || left.adminUrl.localeCompare(right.adminUrl)
        || left.instanceId.localeCompare(right.instanceId)
      ));
  }

  get(instanceId: string, now = new Date()): Omit<HubInstanceSummary, 'health'> | null {
    this.prune(now);
    const record = this.instances.get(instanceId);
    return record ? toSummary(record) : null;
  }

  count(now = new Date()): number {
    this.prune(now);
    return this.instances.size;
  }

  updateConfigVersion(instanceId: string, configVersion: string | null): void {
    const record = this.instances.get(instanceId);
    if (!record) {
      return;
    }

    record.configVersion = configVersion;
  }

  private prune(now: Date): void {
    for (const [instanceId, record] of this.instances.entries()) {
      if (isExpired(record, now)) {
        this.instances.delete(instanceId);
      }
    }
  }
}
