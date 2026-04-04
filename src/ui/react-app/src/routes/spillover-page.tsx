import { useState } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { runRuntimeAction } from '../lib/api.js';
import { formatBytes, formatNumber } from '../lib/format.js';
import { useToast } from '../lib/toast-context.js';
import { Badge, Button, Card, DataTable, EmptyState, MetricCard, MetricGrid, PageHeader, SpillBadge } from '../components/ui.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  INLINE_BADGE_LIST_CLASS,
  KEY_VALUE_STACK_CLASS,
  MONO_TEXT_CLASS,
  RUNTIME_METRIC_STRIP_CARD_CLASS,
  RUNTIME_METRIC_STRIP_CLASS,
  RUNTIME_PAGE_CLASS,
  RUNTIME_WORKSPACE_CARD_CLASS,
  SECTION_TITLE_CLASS,
  SUPPORT_RAIL_CLASS,
  SURFACE_COPY_CLASS,
  SURFACE_PANEL_CLASS,
  SURFACE_SECTION_CLASS,
  SURFACE_SECTION_HEAD_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';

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
    <OperationsPageTemplate
      className={RUNTIME_PAGE_CLASS}
      header={(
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
            <div className={BUTTON_ROW_CLASS}>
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
      )}
      lead={operations ? (
        <MetricGrid className={RUNTIME_METRIC_STRIP_CLASS}>
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Tracked Destinations"
            value={formatNumber(operations.summary.totalDestinations)}
            detail="Destinations visible in spillover-aware runtime posture"
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Stores Enabled"
            value={formatNumber(enabledDestinations.length)}
            detail={`${formatNumber(dormantDestinations)} destination(s) currently rely on in-memory delivery only`}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Backlog Items"
            value={formatNumber(totalSpillItems)}
            detail={`${formatNumber(operations.summary.backloggedDestinations)} destination(s) currently backlogged`}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Backlog Footprint"
            value={formatBytes(totalSpillBytes)}
            detail="Total spillover bytes currently staged for recovery"
          />
        </MetricGrid>
      ) : undefined}
      workspace={!operations ? (
        <EmptyState
          actions={runtimeUnavailable ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading spillover</Button> : undefined}
          title={runtimeLoading ? 'Loading spillover runtime.' : 'Spillover operations unavailable.'}
          message={runtimeLoading
            ? 'Gathering backlog, replay, and purge posture for each spillover-aware destination.'
            : 'PlugCore could not load spillover operations. Check the admin API and retry.'}
          tone={runtimeLoading ? 'loading' : 'error'}
        />
      ) : (
        <Card
          title="Recovery workspace"
          subtitle="The backlog table stays primary while readiness, action posture, and operator guidance stay compressed into one support rail."
          className={RUNTIME_WORKSPACE_CARD_CLASS}
        >
          <div className="grid items-start gap-4 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),20rem)]">
            <section className={SURFACE_PANEL_CLASS}>
              <header className={SURFACE_SECTION_HEAD_CLASS}>
                <div className={SURFACE_COPY_CLASS}>
                  <h3 className={SECTION_TITLE_CLASS}>Destination posture</h3>
                  <p className={BODY_TEXT_CLASS}>Replay and purge controls continue to honor backend action gating per destination.</p>
                </div>
                <div className={INLINE_BADGE_LIST_CLASS}>
                  <SpillBadge status={operations.summary.status} />
                  <Badge tone={operations.summary.backloggedDestinations > 0 ? 'warning' : 'success'}>
                    {operations.summary.backloggedDestinations > 0 ? 'Backlog present' : 'Queues drained'}
                  </Badge>
                </div>
              </header>
              <DataTable
                className="rounded-none border-0 bg-transparent shadow-none [&_[data-slot=table-head]]:bg-transparent [&_[data-slot=table-head]]:px-0 [&_[data-slot=table-head]:not(:last-child)]:pr-4 [&_[data-slot=table-cell]]:px-0 [&_[data-slot=table-cell]:not(:last-child)]:pr-4"
                columns={[
                  {
                    key: 'destination',
                    label: 'Destination',
                    render: (row) => (
                      <div className={KEY_VALUE_STACK_CLASS}>
                        <div className={MONO_TEXT_CLASS}>{row.destinationId ?? row.id ?? '-'}</div>
                        {row.sinkId ? <div className={TABLE_SUBTLE_CLASS}>sink {row.sinkId}</div> : null}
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
                      <div className={KEY_VALUE_STACK_CLASS}>
                        <div>{formatNumber(row.spilloverItems ?? 0)} item(s)</div>
                        <div className={TABLE_SUBTLE_CLASS}>{formatBytes(row.spilloverBytes ?? 0)}</div>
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
                        <div className={BUTTON_ROW_CLASS}>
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

            <aside className={SUPPORT_RAIL_CLASS}>
              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <h4 className={SECTION_TITLE_CLASS}>Recovery posture</h4>
                </div>
                <div className="grid gap-2">
                  <div className={INLINE_BADGE_LIST_CLASS}>
                    <Badge tone="default">{formatNumber(replayTargets.length)} replay managers</Badge>
                    <Badge tone="default">{formatNumber(purgeTargets.length)} purge managers</Badge>
                  </div>
                  <p className={BODY_TEXT_CLASS}>
                    Spillover uses the same runtime action surface as the CLI, so replay and purge decisions here map directly to the live delivery managers backing each destination.
                  </p>
                </div>

                <MetricGrid className="gap-2 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
                  <MetricCard
                    className="bg-transparent px-4 py-4 shadow-none"
                    label="Replay Ready"
                    value={formatNumber(replayableDestinations)}
                    detail="Enabled destinations that can be replayed right now"
                  />
                  <MetricCard
                    className="bg-transparent px-4 py-4 shadow-none"
                    label="Purge Ready"
                    value={formatNumber(purgeableDestinations)}
                    detail="Enabled destinations that can be purged right now"
                  />
                  <MetricCard
                    className="bg-transparent px-4 py-4 shadow-none"
                    label="Dormant"
                    value={formatNumber(dormantDestinations)}
                    detail="Configured destinations with spillover disabled"
                  />
                </MetricGrid>
              </section>

              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <h4 className={SECTION_TITLE_CLASS}>Operator guidance</h4>
                </div>
                <p className={BODY_TEXT_CLASS}>
                  Bulk replay and purge stay in the page header so operators can act immediately without losing sight of the spill backlog or per-destination gating.
                </p>
                <ul className="m-0 list-disc grid gap-2 pl-4 text-[var(--text-muted)]">
                  {operations.summary.guidance.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>
        </Card>
      )}
    />
  );
}
