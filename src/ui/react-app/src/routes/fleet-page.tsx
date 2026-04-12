import { useQuery } from '@tanstack/react-query';
import { type JSX } from 'react';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Card,
  EmptyState,
  KeyValueList,
  MetricCard,
  MetricGrid,
  Notice,
  PageHeader,
} from '../components/ui.js';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.js';
import { ApiError, hubInstancesQueryOptions, readApiErrorMessage } from '../lib/api.js';
import { formatNumber, formatRelativeTime, formatTime, formatUptimeMs } from '../lib/format.js';
import {
  KEY_VALUE_STACK_CLASS,
  MONO_TEXT_CLASS,
  SUPPORT_RAIL_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
  TIMESTAMP_TEXT_CLASS,
} from '../lib/ui-classnames.js';
import type { HubInstanceHealthSummary, HubInstanceSummary } from '../types/api.js';

function getRequestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return readApiErrorMessage(error.body) ?? error.message;
  }

  return error instanceof Error ? error.message : fallback;
}

function parseAdminHost(adminUrl: string): string | null {
  try {
    return new URL(adminUrl).host;
  } catch {
    return null;
  }
}

function getInstanceDisplayName(instance: HubInstanceSummary): string {
  const explicitName = instance.instanceName.trim();
  if (explicitName) {
    return explicitName;
  }

  return parseAdminHost(instance.adminUrl) ?? instance.instanceId;
}

function getInstanceUptimeMs(instance: HubInstanceSummary): number | null {
  if (instance.health.uptime != null) {
    return instance.health.uptime;
  }

  const startedAtMs = Date.parse(instance.startedAt);
  if (Number.isNaN(startedAtMs)) {
    return null;
  }

  return Math.max(0, Date.now() - startedAtMs);
}

function getConfigVersionLabel(instance: HubInstanceSummary): string {
  const configVersion = instance.configVersion?.trim();
  return configVersion ? configVersion : 'Not reported';
}

function getHealthTone(health: HubInstanceHealthSummary): 'success' | 'warning' | 'error' {
  if (!health.ok) {
    return 'error';
  }

  return health.upstreamReachable === false ? 'warning' : 'success';
}

function describeHealthStatus(health: HubInstanceHealthSummary): string {
  if (!health.ok) {
    return 'Unavailable';
  }

  if (health.upstreamReachable === false) {
    return 'Upstream unreachable';
  }

  return 'Healthy';
}

function renderUptimeCell(instance: HubInstanceSummary): JSX.Element {
  const uptimeMs = getInstanceUptimeMs(instance);

  return (
    <div className={KEY_VALUE_STACK_CLASS}>
      <span className={TABLE_PRIMARY_CLASS}>{formatUptimeMs(uptimeMs)}</span>
      <span className={TABLE_SUBTLE_CLASS}>Started {formatRelativeTime(instance.startedAt)}</span>
    </div>
  );
}

function renderHealthCell(instance: HubInstanceSummary): JSX.Element {
  const health = instance.health;

  return (
    <div className={KEY_VALUE_STACK_CLASS}>
      <Badge tone={getHealthTone(health)}>{describeHealthStatus(health)}</Badge>
      <span className={TABLE_SUBTLE_CLASS}>
        {health.ok
          ? `Checked ${formatRelativeTime(health.checkedAt)}`
          : health.error?.trim() || 'The hub could not reach this admin endpoint.'}
      </span>
    </div>
  );
}

export function FleetPage(): JSX.Element {
  const fleetQuery = useQuery(hubInstancesQueryOptions());
  const instances = [...(fleetQuery.data?.instances ?? [])].sort((left, right) => (
    getInstanceDisplayName(left).localeCompare(getInstanceDisplayName(right))
  ));
  const fleetUnavailable = fleetQuery.failureCount > 0 && !fleetQuery.data;
  const fleetLoading = !fleetUnavailable && fleetQuery.isPending && !fleetQuery.data;
  const healthyCount = instances.filter((instance) => (
    instance.health.ok && instance.health.upstreamReachable !== false
  )).length;
  const unavailableCount = instances.filter((instance) => !instance.health.ok).length;
  const trackedConfigCount = instances.filter((instance) => getConfigVersionLabel(instance) !== 'Not reported').length;
  const errorMessage = fleetUnavailable
    ? getRequestErrorMessage(fleetQuery.error, 'Aetheros could not load the registered fleet instances.')
    : null;

  return (
    <DiscoveryPageTemplate
      header={(
        <PageHeader
          title="Fleet overview"
          subtitle="Review registered Aetheros instances, their latest config revision, and the hub's live health probes."
        />
      )}
      notices={(
        <>
          {fleetLoading ? <Notice tone="info">Loading registered fleet instances from the hub.</Notice> : null}
          {fleetUnavailable ? <Notice tone="danger">{errorMessage}</Notice> : null}
        </>
      )}
      lead={(
        <MetricGrid>
          <MetricCard
            label="Registered"
            value={fleetLoading ? 'Loading...' : formatNumber(instances.length)}
            detail="Instances remain listed while fresh heartbeats continue to arrive at the hub."
          />
          <MetricCard
            label="Healthy"
            value={fleetLoading ? 'Loading...' : formatNumber(healthyCount)}
            detail="Latest live health probe succeeded and did not report upstream reachability issues."
            tone="success"
          />
          <MetricCard
            label="Unavailable"
            value={fleetLoading ? 'Loading...' : formatNumber(unavailableCount)}
            detail="The hub could not complete the latest live admin health check for these instances."
            tone="warning"
          />
          <MetricCard
            label="Config tracked"
            value={fleetLoading ? 'Loading...' : formatNumber(trackedConfigCount)}
            detail="Instances that reported a current config revision alongside their fleet heartbeat."
          />
        </MetricGrid>
      )}
      main={(
        <Card
          title="Registered instances"
          subtitle="Each row combines the latest hub heartbeat with a best-effort live health probe."
        >
          {fleetLoading ? (
            <EmptyState
              tone="loading"
              title="Loading fleet overview"
              message="The hub is gathering the latest registered instances and live health snapshots."
            />
          ) : fleetUnavailable ? (
            <EmptyState
              tone="error"
              title="Fleet overview unavailable"
              message={errorMessage ?? 'Aetheros could not load the registered fleet instances.'}
            />
          ) : instances.length === 0 ? (
            <EmptyState
              title="No instances registered"
              message="This hub has not received any recent sidecar heartbeats yet."
            />
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Instance</TableHead>
                    <TableHead scope="col">Admin URL</TableHead>
                    <TableHead scope="col">Health</TableHead>
                    <TableHead scope="col">Config version</TableHead>
                    <TableHead scope="col">Uptime</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {instances.map((instance) => (
                    <TableRow key={instance.instanceId}>
                      <TableCell>
                        <div className={KEY_VALUE_STACK_CLASS}>
                          <span className={TABLE_PRIMARY_CLASS}>{getInstanceDisplayName(instance)}</span>
                          <span className={TABLE_SUBTLE_CLASS}>
                            {instance.instanceId}
                            {' · '}
                            v{instance.version}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className={KEY_VALUE_STACK_CLASS}>
                          <code className={MONO_TEXT_CLASS}>{instance.adminUrl}</code>
                          <span className={TIMESTAMP_TEXT_CLASS}>
                            Heartbeat {formatRelativeTime(instance.lastHeartbeatAt)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>{renderHealthCell(instance)}</TableCell>
                      <TableCell>
                        <div className={KEY_VALUE_STACK_CLASS}>
                          <span className={TABLE_PRIMARY_CLASS}>{getConfigVersionLabel(instance)}</span>
                          <span className={TABLE_SUBTLE_CLASS}>Started {formatTime(instance.startedAt)}</span>
                        </div>
                      </TableCell>
                      <TableCell>{renderUptimeCell(instance)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>
      )}
      rail={(
        <div className={SUPPORT_RAIL_CLASS}>
          <KeyValueList
            entries={[
              { label: 'Source', value: '/hub/instances' },
              { label: 'Refresh', value: 'Every 15 seconds' },
              { label: 'Health', value: 'Best-effort live probe per instance' },
              { label: 'Config version', value: 'Latest revision reported by heartbeat' },
            ]}
          />
        </div>
      )}
    />
  );
}
