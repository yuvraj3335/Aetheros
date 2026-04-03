import { useState } from 'react';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { runRuntimeAction } from '../lib/api.js';
import { formatBytes, formatNumber } from '../lib/format.js';
import { useToast } from '../lib/toast-context.js';
import { Badge, Button, Card, DataTable, EmptyState, MetricCard, MetricGrid, PageHeader, SpillBadge } from '../components/ui.js';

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
  const enabledDestinations = destinations.filter((row) => row.spilloverEnabled);
  const totalSpillItems = operations?.summary.totalSpooledItems ?? destinations.reduce((sum, row) => sum + (row.spilloverItems ?? 0), 0);
  const totalSpillBytes = operations?.summary.totalSpooledBytes ?? destinations.reduce((sum, row) => sum + (row.spilloverBytes ?? 0), 0);
  const replayableDestinations = enabledDestinations.filter((row) => row.actions?.canReplay !== false).length;
  const purgeableDestinations = enabledDestinations.filter((row) => row.actions?.canPurge !== false).length;
  const dormantDestinations = destinations.length - enabledDestinations.length;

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
    <div className="page-stack runtime-analytics-page">
      <PageHeader
        eyebrow="Recovery"
        title="Spillover Ops"
        description={(
          <p>
            Durable spillover keeps PlugCore fail-open during downstream trouble. Inspect backlog posture and
            run replay or purge controls before touching the disk spool.
          </p>
        )}
        actions={(
          <div className="button-row">
            <Button
              busy={pendingAction === 'replay'}
              disabled={pendingAction !== null || replayTargets.length === 0}
              onClick={() => void handleAction('replay', replayTargets, 'all spillover-enabled managers')}
            >
              Replay all
            </Button>
            <Button
              busy={pendingAction === 'purge'}
              tone="danger"
              disabled={pendingAction !== null || purgeTargets.length === 0}
              onClick={() => void handleAction('purge', purgeTargets, 'all spillover-enabled managers', { confirmAll: true, confirmPurge: true })}
            >
              Purge all
            </Button>
          </div>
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
          <Card
            title="Recovery workspace"
            subtitle="Aggregate posture, action guidance, and per-destination replay or purge controls stay in one calmer runtime surface."
            className="runtime-workspace-card runtime-spillover-card runtime-primary-workspace"
          >
            <div className="runtime-primary-layout runtime-primary-layout-spillover">
              <section className="runtime-primary-main runtime-support-section">
                <div className="runtime-section-head">
                  <div className="runtime-section-copy">
                    <h3>Destination posture</h3>
                    <p className="table-subtle">Replay and purge controls continue to honor backend action gating per destination.</p>
                  </div>
                </div>
                <DataTable
                  className="runtime-table runtime-table-inline"
                  columns={[
                    {
                      key: 'destination',
                      label: 'Destination',
                      render: (row) => (
                        <div>
                          <div className="mono-text">{row.destinationId ?? row.id ?? '-'}</div>
                          {row.sinkId ? <div className="table-subtle">sink {row.sinkId}</div> : null}
                        </div>
                      ),
                    },
                    { key: 'channel', label: 'Channel', render: (row) => row.channel ? <Badge tone="info">{row.channel}</Badge> : '-' },
                    {
                      key: 'transport',
                      label: 'Transport',
                      render: (row) => {
                        if (!row.transport) {
                          return '-';
                        }
                        return <Badge tone="default">{row.transport === 'sinks' ? 'sink' : row.transport}</Badge>;
                      },
                    },
                    {
                      key: 'backlog',
                      label: 'Backlog',
                      render: (row) => (
                        <div>
                          <div>{formatNumber(row.spilloverItems ?? 0)} item(s)</div>
                          <div className="table-subtle">{formatBytes(row.spilloverBytes ?? 0)}</div>
                        </div>
                      ),
                    },
                    {
                      key: 'store',
                      label: 'Store',
                      render: (row) => (
                        <Badge tone={row.spilloverEnabled ? 'success' : 'default'}>
                          {row.spilloverEnabled ? 'enabled' : 'disabled'}
                        </Badge>
                      ),
                    },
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
                              busy={pendingAction === 'replay'}
                              disabled={canReplay}
                              onClick={() => target && void handleAction('replay', [target], row.destinationId ?? row.id ?? 'selected destination')}
                            >
                              Replay
                            </Button>
                            <Button
                              busy={pendingAction === 'purge'}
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
              </section>

              <aside className="runtime-primary-rail">
                <section className="runtime-support-section">
                  <div className="runtime-section-head">
                    <div className="runtime-section-copy">
                      <h3>Spillover summary</h3>
                      <p className="table-subtle">Aggregate posture across all spillover-aware destinations.</p>
                    </div>
                  </div>
                  <div className="runtime-channel-overview">
                    <div className="runtime-pill-row">
                      <SpillBadge status={operations.summary.status} />
                      <Badge tone={operations.summary.backloggedDestinations > 0 ? 'warning' : 'success'}>
                        {operations.summary.backloggedDestinations > 0 ? 'Backlog present' : 'Queues drained'}
                      </Badge>
                    </div>
                    <p className="runtime-summary-note">
                      Spillover uses the same runtime action surface as the CLI, so replay and purge decisions here map directly to the live delivery managers backing each destination.
                    </p>
                  </div>

                  <MetricGrid className="runtime-detail-metric-grid">
                    <MetricCard
                      className="runtime-detail-metric"
                      label="Replay Ready"
                      value={formatNumber(replayableDestinations)}
                      detail="Enabled destinations that can be replayed right now"
                    />
                    <MetricCard
                      className="runtime-detail-metric"
                      label="Purge Ready"
                      value={formatNumber(purgeableDestinations)}
                      detail="Enabled destinations that can be purged right now"
                    />
                    <MetricCard
                      className="runtime-detail-metric"
                      label="Dormant"
                      value={formatNumber(dormantDestinations)}
                      detail="Configured destinations with spillover disabled"
                    />
                  </MetricGrid>
                </section>

                <section className="runtime-support-section">
                  <div className="runtime-section-head">
                    <div className="runtime-section-copy">
                      <h3>Recovery posture</h3>
                      <p className="table-subtle">Quick read on whether the current spill backlog needs intervention.</p>
                    </div>
                  </div>
                  <div className="runtime-signal-stack">
                    <section className="runtime-signal-group">
                      <div className="runtime-path-card-header">
                        <h3>Status</h3>
                      </div>
                      <p className="runtime-signal-empty">
                        Bulk replay and purge stay in the page header so operators can act immediately without losing sight of the spill backlog or per-destination gating.
                      </p>
                    </section>
                  </div>
                </section>

                <section className="runtime-support-section">
                  <div className="runtime-section-head">
                    <div className="runtime-section-copy">
                      <h3>Operator guidance</h3>
                      <p className="table-subtle">The backlog story PlugCore is surfacing right now.</p>
                    </div>
                  </div>
                  <ul className="runtime-guidance-list">
                    {operations.summary.guidance.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              </aside>
            </div>
          </Card>

          <MetricGrid className="runtime-summary-grid">
            <MetricCard
              className="runtime-summary-card"
              label="Tracked Destinations"
              value={formatNumber(operations.summary.totalDestinations)}
              detail="Destinations visible in spillover-aware runtime posture"
            />
            <MetricCard
              className="runtime-summary-card"
              label="Stores Enabled"
              value={formatNumber(enabledDestinations.length)}
              detail={`${formatNumber(dormantDestinations)} destination(s) currently rely on in-memory delivery only`}
            />
            <MetricCard
              className="runtime-summary-card"
              label="Backlog Items"
              value={formatNumber(totalSpillItems)}
              detail={`${formatNumber(operations.summary.backloggedDestinations)} destination(s) currently backlogged`}
            />
            <MetricCard
              className="runtime-summary-card"
              label="Backlog Footprint"
              value={formatBytes(totalSpillBytes)}
              detail="Total spillover bytes currently staged for recovery"
            />
          </MetricGrid>
        </>
      )}
    </div>
  );
}
