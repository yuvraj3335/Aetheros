import { useState } from 'react';
import { runRuntimeAction } from '../lib/api.js';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { useToast } from '../lib/toast-context.js';
import { Badge, Button, Card, DataTable, EmptyState, HealthBadge, PageHeader } from '../components/ui.js';

interface ActionTarget {
  channel: 'default' | 'audit';
  transport?: string;
  destinationId?: string;
  sinkId?: string;
}

export function DeliveryPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const { pushToast } = useToast();
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const handleAction = async (action: string, payload?: ActionTarget) => {
    setPendingAction(action);
    const response = await runRuntimeAction(action, payload ? payload as Record<string, unknown> : undefined);
    if (response.ok) {
      pushToast(`Action completed: ${action}`, 'success');
      await pluginQuery.refetch();
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : `Action failed: ${action}`, 'danger');
    }
    setPendingAction(null);
  };

  const channels = pluginQuery.data?.runtime?.channels;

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
            <Button tone="warning" disabled={pendingAction !== null} onClick={() => handleAction('pause')}>
              Pause all
            </Button>
            <Button disabled={pendingAction !== null} onClick={() => handleAction('resume')}>
              Resume all
            </Button>
            <Button tone="primary" disabled={pendingAction !== null} onClick={() => handleAction('flush')}>
              Flush
            </Button>
          </div>
        )}
      />

      {!channels ? (
        <EmptyState title={pluginQuery.isLoading ? 'Loading delivery runtime.' : 'Delivery runtime unavailable.'} />
      ) : (
        <div className="stack-list">
          {(['default', 'audit'] as const).map((channelName) => {
            const channel = channels[channelName];
            if (!channel) {
              return null;
            }

            const rows = [
              ...channel.remote.http.destinations.map((destination) => ({
                id: destination.id ?? destination.url ?? `${channelName}-http`,
                type: 'HTTP',
                health: destination.health,
                queue: `${destination.queueSize}/${destination.queueCapacity}`,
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
                queue: `${destination.queueSize}/${destination.queueCapacity}`,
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
                  queue: `${destination.queueSize}/${destination.queueCapacity}`,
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
                    <Button disabled={pendingAction !== null} onClick={() => handleAction('test', { channel: channelName })}>
                      Test
                    </Button>
                    <Button disabled={pendingAction !== null} onClick={() => handleAction('replay', { channel: channelName })}>
                      Replay
                    </Button>
                  </div>
                )}
              >
                <div className="list-row">
                  <div className="list-row-tags">
                    <HealthBadge value={channel.remote.summary.overallHealth} />
                    <Badge tone="default">{channel.remote.summary.totalDestinations} destinations</Badge>
                    <Badge tone="info">{channel.remote.summary.degradedDestinations} degraded</Badge>
                  </div>
                </div>
                <DataTable
                  columns={[
                    { key: 'id', label: 'Destination', render: (row) => row.id },
                    { key: 'type', label: 'Type', render: (row) => <Badge tone="info">{row.type}</Badge> },
                    { key: 'health', label: 'Health', render: (row) => <HealthBadge value={row.health} /> },
                    { key: 'queue', label: 'Queue', render: (row) => row.queue },
                    { key: 'sent', label: 'Sent', render: (row) => row.sent },
                    { key: 'dropped', label: 'Dropped', render: (row) => row.dropped },
                    {
                      key: 'actions',
                      label: 'Actions',
                      render: (row) => (
                        <div className="button-row">
                          <Button disabled={pendingAction !== null} onClick={() => handleAction('flush', row.payload)}>
                            Flush
                          </Button>
                          <Button disabled={pendingAction !== null} onClick={() => handleAction('test', row.payload)}>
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
