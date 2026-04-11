import { DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS } from '../config/schema.js';
import type { AdminHubHeartbeatPayload, HubInstanceSummary } from '../shared/api-types.js';

type HubInstanceRecord = Omit<AdminHubHeartbeatPayload, 'configVersion'> & {
  configVersion: string | null;
  lastHeartbeatAt: string;
};

function normalizeHeartbeatIntervalMs(value: number | undefined): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS;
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

  register(payload: AdminHubHeartbeatPayload, receivedAt = new Date()): Omit<HubInstanceSummary, 'health'> {
    const record: HubInstanceRecord = {
      ...payload,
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
