import { useState } from 'react';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { runRuntimeAction } from '../lib/api.js';
import { formatBytes, formatNumber } from '../lib/format.js';
import { useToast } from '../lib/toast-context.js';
import { Badge, Button, Card, DataTable, EmptyState, PageHeader, SpillBadge } from '../components/ui.js';

type SpilloverOperations = NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime']['spilloverOperations'];

interface SpilloverDestinationRow {
  id?: string;
  destinationId?: string;
  channel?: string;
  transport?: string;
  sinkId?: string;
  spilloverEnabled?: boolean;
  spilloverItems?: number;
  spilloverBytes?: number;
  status?: string;
  actions?: {
    canReplay?: boolean;
    canPurge?: boolean;
  };
}

function collectSpilloverDestinations(operations: SpilloverOperations | undefined): SpilloverDestinationRow[] {
  if (!operations) {
    return [];
  }

  const compatibilityDestinations = (operations as { destinations?: SpilloverDestinationRow[] }).destinations;
  if (Array.isArray(compatibilityDestinations)) {
    return compatibilityDestinations;
  }

  return Object.values(operations.channels ?? {}).flatMap((channel) => (
    Object.values(channel.transports ?? {}).flatMap((transport) => transport.destinations ?? [])
  ));
}

interface SpilloverActionTarget {
  channel: 'default' | 'audit';
  transport?: 'http' | 'otlp';
  sinkId?: string;
  destinationId?: string;
}

type ActionResponse = Awaited<ReturnType<typeof runRuntimeAction>>;

function getActionError(response: ActionResponse, fallback: string): string {
  return response.body && 'error' in response.body
    ? response.body.error
    : fallback;
}

function buildDestinationActionTarget(row: SpilloverDestinationRow): SpilloverActionTarget | null {
  const destinationId = row.destinationId ?? row.id;
  if ((row.channel !== 'default' && row.channel !== 'audit') || !destinationId) {
    return null;
  }

  if (row.transport === 'http' || row.transport === 'otlp') {
    return {
      channel: row.channel,
      transport: row.transport,
      destinationId,
    };
  }

  if (row.transport === 'sinks' && row.sinkId) {
    return {
      channel: row.channel,
      sinkId: row.sinkId,
      destinationId,
    };
  }

  return null;
}

function collectManagerTargets(
  destinations: SpilloverDestinationRow[],
  action: 'replay' | 'purge',
): SpilloverActionTarget[] {
  const targets = new Map<string, SpilloverActionTarget>();

  destinations.forEach((row) => {
    if (!row.spilloverEnabled) {
      return;
    }
    if (action === 'replay' && row.actions?.canReplay === false) {
      return;
    }
    if (action === 'purge' && row.actions?.canPurge === false) {
      return;
    }
    if (row.channel !== 'default' && row.channel !== 'audit') {
      return;
    }

    if (row.transport === 'http' || row.transport === 'otlp') {
      targets.set(`${row.channel}:${row.transport}`, {
        channel: row.channel,
        transport: row.transport,
      });
      return;
    }

    if (row.transport === 'sinks' && row.sinkId) {
      targets.set(`${row.channel}:sink:${row.sinkId}`, {
        channel: row.channel,
        sinkId: row.sinkId,
      });
    }
  });

  return Array.from(targets.values());
}

export function SpilloverPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const { pushToast } = useToast();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const operations = pluginQuery.data?.runtime?.spilloverOperations;
  const destinations = collectSpilloverDestinations(operations);
  const runtimeUnavailable = pluginQuery.failureCount > 0 && !operations;
  const runtimeLoading = !runtimeUnavailable && pluginQuery.isLoading && !operations;
  const replayTargets = collectManagerTargets(destinations, 'replay');
  const purgeTargets = collectManagerTargets(destinations, 'purge');

  const handleAction = async (
    action: 'replay' | 'purge',
    targets: SpilloverActionTarget[],
    scopeLabel: string,
    options?: {
      confirmAll?: boolean;
      confirmPurge?: boolean;
    },
  ) => {
    if (targets.length === 0) {
      pushToast(`No spillover targets are available to ${action}.`, 'warning');
      return;
    }

    setPendingAction(action);
    try {
      const responses = await Promise.all(
        targets.map((target) => runRuntimeAction(action, {
          ...target,
          ...(options?.confirmAll ? { confirmAll: true } : {}),
          ...(options?.confirmPurge ? { confirmPurge: true } : {}),
        })),
      );
      const failures = responses.filter((response) => !response.ok);

      if (failures.length === 0) {
        pushToast(`Completed ${action} for ${scopeLabel}.`, 'success');
        await pluginQuery.refetch();
        return;
      }

      if (failures.length === responses.length) {
        pushToast(getActionError(failures[0], `Action failed: ${action}`), 'danger');
        return;
      }

      pushToast(
        `Completed ${action} for ${responses.length - failures.length} of ${responses.length} spillover targets. ${getActionError(failures[0], `Action failed: ${action}`)}`,
        'warning',
      );
      await pluginQuery.refetch();
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className="page-layout">
      <PageHeader
        eyebrow="Recovery"
        title="Spillover Ops"
        description={(
          <p>
            Durable spillover keeps PlugCore fail-open during downstream trouble. Inspect backlog posture and
            run replay or purge controls before touching the disk spool.
          </p>
        )}
      />

      {!operations ? (
        <>
          <EmptyState
            title={runtimeLoading ? 'Loading spillover runtime.' : 'Spillover operations unavailable.'}
            message={runtimeLoading
              ? 'Gathering backlog, replay, and purge posture for each spillover-aware destination.'
              : 'PlugCore could not load spillover operations. Check the admin API and retry.'}
          />
          {runtimeUnavailable ? (
            <div className="button-row">
              <Button onClick={() => void pluginQuery.refetch()}>Retry loading spillover</Button>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <Card title="Spillover summary" subtitle="Aggregate posture across all spillover-aware destinations.">
            <div className="list-row">
              <div className="list-row-tags">
                <SpillBadge status={operations.summary.status} />
                <Badge tone="info">{formatNumber(operations.summary.backloggedDestinations)} backlogged</Badge>
              </div>
            </div>
            <div className="metric-grid">
              <div className="metric-card">
                <p className="metric-label">Tracked destinations</p>
                <p className="metric-value">{formatNumber(operations.summary.totalDestinations)}</p>
              </div>
              <div className="metric-card">
                <p className="metric-label">Stores enabled</p>
                <p className="metric-value">{formatNumber(operations.summary.spilloverEnabledDestinations)}</p>
              </div>
              <div className="metric-card">
                <p className="metric-label">Backlogged destinations</p>
                <p className="metric-value">{formatNumber(operations.summary.backloggedDestinations)}</p>
              </div>
            </div>
          </Card>

          <Card
            title="Destination posture"
            subtitle="Replay and purge controls use the same runtime action surface as the CLI."
            actions={(
              <div className="button-row">
                <Button
                  disabled={pendingAction !== null || replayTargets.length === 0}
                  onClick={() => void handleAction('replay', replayTargets, 'all spillover-enabled managers')}
                >
                  Replay all
                </Button>
                <Button
                  tone="danger"
                  disabled={pendingAction !== null || purgeTargets.length === 0}
                  onClick={() => void handleAction('purge', purgeTargets, 'all spillover-enabled managers', { confirmAll: true, confirmPurge: true })}
                >
                  Purge all
                </Button>
              </div>
            )}
          >
            <DataTable
              columns={[
                { key: 'destination', label: 'Destination', render: (row) => row.destinationId ?? row.id ?? '-' },
                { key: 'channel', label: 'Channel', render: (row) => row.channel ? <Badge tone="info">{row.channel}</Badge> : '-' },
                { key: 'transport', label: 'Transport', render: (row) => row.transport ? <Badge tone="default">{row.transport}</Badge> : '-' },
                { key: 'items', label: 'Spill items', render: (row) => formatNumber(row.spilloverItems ?? 0) },
                { key: 'bytes', label: 'Spill bytes', render: (row) => formatBytes(row.spilloverBytes ?? 0) },
                { key: 'status', label: 'Status', render: (row) => <SpillBadge status={row.status} /> },
                {
                  key: 'actions',
                  label: 'Actions',
                  render: (row) => {
                    const target = buildDestinationActionTarget(row);
                    const canReplay = pendingAction !== null || !target || !row.spilloverEnabled || row.actions?.canReplay === false;
                    const canPurge = pendingAction !== null || !target || !row.spilloverEnabled || row.actions?.canPurge === false;

                    return (
                      <div className="button-row">
                        <Button
                          disabled={canReplay}
                          onClick={() => target && void handleAction('replay', [target], row.destinationId ?? row.id ?? 'selected destination')}
                        >
                          Replay
                        </Button>
                        <Button
                          tone="danger"
                          disabled={canPurge}
                          onClick={() => target && void handleAction('purge', [target], row.destinationId ?? row.id ?? 'selected destination', { confirmPurge: true })}
                        >
                          Purge
                        </Button>
                      </div>
                    );
                  },
                },
              ]}
              rows={destinations}
              getRowKey={(row, index) => `${row.channel ?? 'unknown'}-${row.transport ?? 'unknown'}-${row.destinationId ?? row.id ?? index}`}
              emptyMessage="No spillover-aware destinations are configured."
            />
          </Card>
        </>
      )}
    </div>
  );
}
