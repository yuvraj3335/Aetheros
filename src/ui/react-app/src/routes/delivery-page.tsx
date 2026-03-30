import { useState } from 'react';
import { runRuntimeAction } from '../lib/api.js';
import { formatNumber } from '../lib/format.js';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { useToast } from '../lib/toast-context.js';
import { Badge, Button, Card, DataTable, EmptyState, HealthBadge, PageHeader } from '../components/ui.js';

interface ActionTarget {
  channel: 'default' | 'audit';
  transport?: 'http' | 'otlp';
  destinationId?: string;
  sinkId?: string;
}

type ActionResponse = Awaited<ReturnType<typeof runRuntimeAction>>;

function getActionError(response: ActionResponse, fallback: string): string {
  return response.body && 'error' in response.body
    ? response.body.error
    : fallback;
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

  return (
    <div className="page-layout">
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
          <div className="button-row">
            <Button
              tone="warning"
              disabled={pendingAction !== null || allTargets.length === 0}
              onClick={() => void handleAction('pause', allTargets, 'all delivery managers')}
            >
              Pause all
            </Button>
            <Button
              disabled={pendingAction !== null || allTargets.length === 0}
              onClick={() => void handleAction('resume', allTargets, 'all delivery managers')}
            >
              Resume all
            </Button>
            <Button
              tone="primary"
              disabled={pendingAction !== null || allTargets.length === 0}
              onClick={() => void handleAction('flush', allTargets, 'all delivery managers')}
            >
              Flush all
            </Button>
          </div>
        )}
      />

      {!channels ? (
        <>
          <EmptyState
            title={runtimeLoading ? 'Loading delivery runtime.' : 'Delivery runtime unavailable.'}
            message={runtimeLoading
              ? 'Gathering destination health, queue depth, and runtime controls for each delivery manager.'
              : 'PlugCore could not load delivery runtime data. Check the admin API and retry.'}
          />
          {runtimeUnavailable ? (
            <div className="button-row">
              <Button onClick={() => void pluginQuery.refetch()}>Retry loading delivery</Button>
            </div>
          ) : null}
        </>
      ) : (
        <div className="stack-list">
          {(['default', 'audit'] as const).map((channelName) => {
            const channel = channels[channelName];
            if (!channel) {
              return null;
            }
            const channelTargets = collectChannelTargets(channelName);

            const rows = [
              ...channel.remote.http.destinations.map((destination) => ({
                id: destination.id ?? destination.url ?? `${channelName}-http`,
                type: 'HTTP',
                health: destination.health,
                queue: `${formatNumber(destination.queueSize)} / ${formatNumber(destination.queueCapacity)}`,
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

            return (
              <Card
                key={channelName}
                title={channelName === 'default' ? 'Default channel' : 'Audit channel'}
                subtitle={`Overall ${channel.remote.summary.overallHealth} health`}
                actions={(
                  <div className="button-row">
                    <Button
                      disabled={pendingAction !== null || channelTargets.length === 0}
                      onClick={() => void handleAction('test', channelTargets, `${channelName} channel delivery`)}
                    >
                      Test
                    </Button>
                    <Button
                      disabled={pendingAction !== null || channelTargets.length === 0}
                      onClick={() => void handleAction('replay', channelTargets, `${channelName} channel delivery`)}
                    >
                      Replay
                    </Button>
                  </div>
                )}
              >
                <div className="list-row">
                  <div className="list-row-tags">
                    <HealthBadge value={channel.remote.summary.overallHealth} />
                    <Badge tone="default">{formatNumber(channel.remote.summary.totalDestinations)} destinations</Badge>
                    <Badge tone="info">{formatNumber(channel.remote.summary.degradedDestinations)} degraded</Badge>
                  </div>
                </div>
                <DataTable
                  columns={[
                    { key: 'id', label: 'Destination', render: (row) => row.id },
                    { key: 'type', label: 'Type', render: (row) => <Badge tone="info">{row.type}</Badge> },
                    { key: 'health', label: 'Health', render: (row) => <HealthBadge value={row.health} /> },
                    { key: 'queue', label: 'Queue', render: (row) => row.queue },
                    { key: 'sent', label: 'Sent', render: (row) => formatNumber(row.sent) },
                    { key: 'dropped', label: 'Dropped', render: (row) => formatNumber(row.dropped) },
                    {
                      key: 'actions',
                      label: 'Actions',
                      render: (row) => (
                        <div className="button-row">
                          <Button
                            disabled={pendingAction !== null}
                            onClick={() => void handleAction('flush', [row.payload], row.id)}
                          >
                            Flush
                          </Button>
                          <Button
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
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
