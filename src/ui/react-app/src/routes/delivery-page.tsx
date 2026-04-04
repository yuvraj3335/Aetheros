import { useState } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { runRuntimeAction } from '../lib/api.js';
import { formatNumber } from '../lib/format.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  EYEBROW_CLASS,
  INLINE_META_CLASS,
  MONO_TEXT_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { useToast } from '../lib/toast-context.js';
import { Badge, Button, Card, DataTable, EmptyState, HealthBadge, MetricCard, MetricGrid, PageHeader } from '../components/ui.js';

interface ActionTarget {
  channel: 'default' | 'audit';
  transport?: 'http' | 'otlp';
  destinationId?: string;
  sinkId?: string;
}

interface DeliveryRow {
  id: string;
  type: string;
  health: string;
  queue: string;
  queueSize: number;
  sent: number;
  dropped: number;
  payload: ActionTarget;
}

type ActionResponse = Awaited<ReturnType<typeof runRuntimeAction>>;

function getActionError(response: ActionResponse, fallback: string): string {
  return response.body && 'error' in response.body
    ? response.body.error
    : fallback;
}

function buildDeliveryRows(
  channelName: ActionTarget['channel'],
  channel: NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime']['channels']['default'],
): DeliveryRow[] {
  return [
    ...channel.remote.http.destinations.map((destination) => ({
      id: destination.id ?? destination.url ?? `${channelName}-http`,
      type: 'HTTP',
      health: destination.health,
      queue: `${formatNumber(destination.queueSize)} / ${formatNumber(destination.queueCapacity)}`,
      queueSize: destination.queueSize,
      sent: destination.sentEvents,
      dropped: destination.droppedEvents,
      payload: {
        channel: channelName,
        transport: 'http',
        destinationId: destination.id,
      } satisfies ActionTarget,
    })),
    ...channel.remote.otlp.destinations.map((destination) => ({
      id: destination.id ?? destination.url ?? `${channelName}-otlp`,
      type: 'OTLP',
      health: destination.health,
      queue: `${formatNumber(destination.queueSize)} / ${formatNumber(destination.queueCapacity)}`,
      queueSize: destination.queueSize,
      sent: destination.sentEvents,
      dropped: destination.droppedEvents,
      payload: {
        channel: channelName,
        transport: 'otlp',
        destinationId: destination.id,
      } satisfies ActionTarget,
    })),
    ...channel.remote.sinks.flatMap((sink) => (
      sink.destinations.map((destination) => ({
        id: destination.id ?? destination.url ?? `${sink.id}`,
        type: `Sink:${sink.type}`,
        health: destination.health,
        queue: `${formatNumber(destination.queueSize)} / ${formatNumber(destination.queueCapacity)}`,
        queueSize: destination.queueSize,
        sent: destination.sentEvents,
        dropped: destination.droppedEvents,
        payload: {
          channel: channelName,
          sinkId: sink.id,
          destinationId: destination.id,
        } satisfies ActionTarget,
      }))
    )),
  ];
}

export function DeliveryPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const { pushToast } = useToast();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const channels = pluginQuery.data?.runtime?.channels;
  const runtimeUnavailable = pluginQuery.failureCount > 0 && !channels;
  const runtimeLoading = !runtimeUnavailable && pluginQuery.isLoading && !channels;

  const collectChannelTargets = (channelName: ActionTarget['channel']): ActionTarget[] => {
    const channel = channels?.[channelName];
    if (!channel) {
      return [];
    }

    return [
      ...(channel.remote.http.destinations.length > 0 ? [{ channel: channelName, transport: 'http' as const }] : []),
      ...(channel.remote.otlp.destinations.length > 0 ? [{ channel: channelName, transport: 'otlp' as const }] : []),
      ...channel.remote.sinks.flatMap((sink) => (
        sink.id && sink.destinations.length > 0
          ? [{ channel: channelName, sinkId: sink.id }]
          : []
      )),
    ];
  };

  const handleAction = async (action: string, targets: ActionTarget[], scopeLabel: string) => {
    if (targets.length === 0) {
      pushToast(`No delivery managers are available to ${action}.`, 'warning');
      return;
    }

    setPendingAction(action);
    try {
      const responses = await Promise.all(
        targets.map((target) => runRuntimeAction(action, target as Record<string, unknown>)),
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
        `Completed ${action} for ${responses.length - failures.length} of ${responses.length} delivery targets. ${getActionError(failures[0], `Action failed: ${action}`)}`,
        'warning',
      );
      await pluginQuery.refetch();
    } finally {
      setPendingAction(null);
    }
  };
  const allTargets = (['default', 'audit'] as const).flatMap((channelName) => collectChannelTargets(channelName));
  const channelRows = (['default', 'audit'] as const).map((channelName) => {
    const channel = channels?.[channelName];
    if (!channel) {
      return null;
    }

    return {
      channelName,
      channel,
      channelTargets: collectChannelTargets(channelName),
      rows: buildDeliveryRows(channelName, channel),
    };
  }).filter(Boolean) as Array<{
    channelName: 'default' | 'audit';
    channel: NonNullable<NonNullable<typeof channels>['default']>;
    channelTargets: ActionTarget[];
    rows: DeliveryRow[];
  }>;
  const totalDestinations = channelRows.reduce((sum, entry) => sum + entry.rows.length, 0);
  const queuedEvents = channelRows.reduce((sum, entry) => (
    sum + entry.rows.reduce((rowSum, row) => rowSum + row.queueSize, 0)
  ), 0);
  const droppedEvents = channelRows.reduce((sum, entry) => (
    sum + entry.rows.reduce((rowSum, row) => rowSum + row.dropped, 0)
  ), 0);
  const retryingDestinations = channelRows.reduce((sum, entry) => (
    sum + entry.rows.filter((row) => row.health === 'retrying' || row.health === 'degraded').length
  ), 0);

  return (
    <OperationsPageTemplate
      className="grid gap-6"
      header={(
        <PageHeader
          eyebrow="Operations"
          title="Delivery & Controls"
          description={(
            <p>
              Inspect destination health across HTTP, OTLP, and sinks, then run runtime actions against the
              same delivery managers that ship your logs.
            </p>
          )}
          actions={(
            <div className={BUTTON_ROW_CLASS}>
              <Button
                busy={pendingAction === 'pause'}
                tone="warning"
                disabled={pendingAction !== null || allTargets.length === 0}
                onClick={() => void handleAction('pause', allTargets, 'all delivery managers')}
              >
                Pause all
              </Button>
              <Button
                busy={pendingAction === 'resume'}
                disabled={pendingAction !== null || allTargets.length === 0}
                onClick={() => void handleAction('resume', allTargets, 'all delivery managers')}
              >
                Resume all
              </Button>
              <Button
                busy={pendingAction === 'flush'}
                tone="primary"
                disabled={pendingAction !== null || allTargets.length === 0}
                onClick={() => void handleAction('flush', allTargets, 'all delivery managers')}
              >
                Flush all
              </Button>
            </div>
          )}
        />
      )}
      lead={channels ? (
        <MetricGrid className="gap-x-4 gap-y-2 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Tracked Destinations"
            value={formatNumber(totalDestinations)}
            detail="HTTP, OTLP, and sink-backed managers currently exposed by the runtime"
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Retrying Or Degraded"
            value={formatNumber(retryingDestinations)}
            detail="Managers currently reporting delivery trouble"
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Queued Events"
            value={formatNumber(queuedEvents)}
            detail="Live in-memory backlog across all configured managers"
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Dropped Events"
            value={formatNumber(droppedEvents)}
            detail="Events already shed under the current fail-open pressure posture"
          />
        </MetricGrid>
      ) : undefined}
      workspace={!channels ? (
        <EmptyState
          actions={runtimeUnavailable ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading delivery</Button> : undefined}
          title={runtimeLoading ? 'Loading delivery runtime.' : 'Delivery runtime unavailable.'}
          message={runtimeLoading
            ? 'Gathering destination health, queue depth, and runtime controls for each delivery manager.'
            : 'PlugCore could not load delivery runtime data. Check the admin API and retry.'}
          tone={runtimeLoading ? 'loading' : 'error'}
        />
      ) : (
        <Card
          className="border-0 bg-transparent shadow-none [&_[data-slot=card-header]]:border-b-0 [&_[data-slot=card-header]]:px-[var(--route-content-inline)] [&_[data-slot=card-header]]:pb-4 [&_[data-slot=card-content]]:gap-4 [&_[data-slot=card-content]]:px-[var(--route-content-inline)] [&_[data-slot=card-content]]:pt-4"
          title="Delivery managers"
          subtitle="Bulk actions stay in the page header while each channel reads as one dense delivery surface with queue posture and row-level controls."
        >
          <div className="grid gap-4">
            {channelRows.map(({ channelName, channel, channelTargets, rows }) => (
              <section key={channelName} className="grid min-w-0 gap-4">
                <header className="flex flex-wrap items-start justify-between gap-4">
                  <div className="grid min-w-0 gap-2">
                    <p className={EYEBROW_CLASS}>{channelName === 'default' ? 'Primary' : 'Audit'}</p>
                    <h3 className="m-0 text-[var(--type-role-section)] font-[var(--weight-role-section)] leading-[1.16] tracking-[-0.035em] text-[var(--text)] [text-wrap:balance]">
                      {channelName === 'default' ? 'Default channel' : 'Audit channel'}
                    </h3>
                    <p className={BODY_TEXT_CLASS}>
                      {channelName === 'default'
                        ? 'Primary delivery posture for request and response traffic.'
                        : 'Audit delivery posture stays visible even when the audit channel is disabled.'}
                    </p>
                  </div>
                  <div className={BUTTON_ROW_CLASS}>
                    <Button
                      busy={pendingAction === 'test'}
                      disabled={pendingAction !== null || channelTargets.length === 0}
                      onClick={() => void handleAction('test', channelTargets, `${channelName} channel delivery`)}
                    >
                      Test
                    </Button>
                    <Button
                      busy={pendingAction === 'replay'}
                      disabled={pendingAction !== null || channelTargets.length === 0}
                      onClick={() => void handleAction('replay', channelTargets, `${channelName} channel delivery`)}
                    >
                      Replay
                    </Button>
                  </div>
                </header>

                <div className="grid gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <HealthBadge value={channel.remote.summary.overallHealth} />
                    <Badge tone="default">{formatNumber(channel.remote.summary.totalDestinations)} destinations</Badge>
                    <Badge tone="info">{formatNumber(channel.remote.summary.degradedDestinations)} degraded</Badge>
                  </div>
                  <p className={BODY_TEXT_CLASS}>
                    {channelName === 'audit' && !channel.enabled
                      ? 'Audit outputs remain listed here so operators can inspect dormant routing and run diagnostics before turning the channel on.'
                      : 'Per-destination health and queue posture stay in one dense table instead of splitting the runtime story across multiple cards.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
                  <span className="grid min-w-[5.5rem] gap-2">
                    <span className={INLINE_META_CLASS}>Queued</span>
                    <span className={TABLE_PRIMARY_CLASS}>{formatNumber(rows.reduce((sum, row) => sum + row.queueSize, 0))}</span>
                  </span>
                  <span className="grid min-w-[5.5rem] gap-2">
                    <span className={INLINE_META_CLASS}>Dropped</span>
                    <span className={TABLE_PRIMARY_CLASS}>{formatNumber(rows.reduce((sum, row) => sum + row.dropped, 0))}</span>
                  </span>
                  <span className="grid min-w-[5.5rem] gap-2">
                    <span className={INLINE_META_CLASS}>Targets</span>
                    <span className={TABLE_PRIMARY_CLASS}>{formatNumber(rows.length)}</span>
                  </span>
                </div>

                <DataTable
                  className="rounded-none border-0 bg-transparent shadow-none [&_[data-slot=table-head]]:bg-transparent [&_[data-slot=table-head]]:px-0 [&_[data-slot=table-head]:not(:last-child)]:pr-4 [&_[data-slot=table-cell]]:px-0 [&_[data-slot=table-cell]:not(:last-child)]:pr-4"
                  columns={[
                    {
                      key: 'id',
                      label: 'Destination',
                      render: (row) => (
                        <div className="grid min-w-0 gap-2">
                          <span className={MONO_TEXT_CLASS}>{row.id}</span>
                          <span className={TABLE_SUBTLE_CLASS}>{row.payload.channel} channel</span>
                        </div>
                      ),
                    },
                    { key: 'type', label: 'Type', render: (row) => <Badge tone="info">{row.type}</Badge> },
                    { key: 'health', label: 'Health', render: (row) => <HealthBadge value={row.health} /> },
                    {
                      key: 'queue',
                      label: 'Queue',
                      render: (row) => (
                        <div className="grid min-w-0 gap-2">
                          <span className={TABLE_PRIMARY_CLASS}>{row.queue}</span>
                          <span className={TABLE_SUBTLE_CLASS}>live capacity</span>
                        </div>
                      ),
                    },
                    { key: 'sent', label: 'Sent', render: (row) => <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.sent)}</span> },
                    { key: 'dropped', label: 'Dropped', render: (row) => <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.dropped)}</span> },
                    {
                      key: 'actions',
                      label: 'Actions',
                      render: (row) => (
                        <div className={BUTTON_ROW_CLASS}>
                          <Button
                            busy={pendingAction === 'flush'}
                            disabled={pendingAction !== null}
                            onClick={() => void handleAction('flush', [row.payload], row.id)}
                          >
                            Flush
                          </Button>
                          <Button
                            busy={pendingAction === 'test'}
                            disabled={pendingAction !== null}
                            onClick={() => void handleAction('test', [row.payload], row.id)}
                          >
                            Test
                          </Button>
                        </div>
                      ),
                    },
                  ]}
                  rows={rows}
                  getRowKey={(row) => `${channelName}-${row.type}-${row.id}`}
                  emptyMessage="No remote destinations on this channel."
                />
              </section>
            ))}
          </div>
        </Card>
      )}
    />
  );
}
