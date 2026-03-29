import { useState } from 'react';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { runRuntimeAction } from '../lib/api.js';
import { useToast } from '../lib/toast-context.js';
import { Button, Card, DataTable, EmptyState, PageHeader } from '../components/ui.js';

type SpilloverOperations = NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime']['spilloverOperations'];

interface SpilloverDestinationRow {
  id?: string;
  destinationId?: string;
  channel?: string;
  transport?: string;
  spilloverEnabled?: boolean;
  spilloverItems?: number;
  spilloverBytes?: number;
  status?: string;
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

export function SpilloverPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const { pushToast } = useToast();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const operations = pluginQuery.data?.runtime?.spilloverOperations;
  const destinations = collectSpilloverDestinations(operations);

  const handleAction = async (action: string, payload?: Record<string, unknown>) => {
    setPendingAction(action);
    const response = await runRuntimeAction(action, payload);
    if (response.ok) {
      pushToast(`Action completed: ${action}`, 'success');
      await pluginQuery.refetch();
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : `Action failed: ${action}`, 'danger');
    }
    setPendingAction(null);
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
        <EmptyState title={pluginQuery.isLoading ? 'Loading spillover runtime.' : 'Spillover operations unavailable.'} />
      ) : (
        <>
          <Card title="Spillover summary" subtitle="Aggregate posture across all spillover-aware destinations.">
            <div className="metric-grid">
              <div className="metric-card">
                <p className="metric-label">Tracked destinations</p>
                <p className="metric-value">{operations.summary.totalDestinations}</p>
              </div>
              <div className="metric-card">
                <p className="metric-label">Stores enabled</p>
                <p className="metric-value">{operations.summary.spilloverEnabledDestinations}</p>
              </div>
              <div className="metric-card">
                <p className="metric-label">Backlogged destinations</p>
                <p className="metric-value">{operations.summary.backloggedDestinations}</p>
              </div>
            </div>
          </Card>

          <Card
            title="Destination posture"
            subtitle="Replay and purge controls use the same runtime action surface as the CLI."
            actions={(
              <div className="button-row">
                <Button disabled={pendingAction !== null} onClick={() => handleAction('replay')}>
                  Replay all
                </Button>
                <Button tone="danger" disabled={pendingAction !== null} onClick={() => handleAction('purge', { confirmAll: true, confirmPurge: true })}>
                  Purge all
                </Button>
              </div>
            )}
          >
            <DataTable
              columns={[
                { key: 'destination', label: 'Destination', render: (row) => row.destinationId ?? row.id ?? '-' },
                { key: 'channel', label: 'Channel', render: (row) => row.channel ?? '-' },
                { key: 'transport', label: 'Transport', render: (row) => row.transport ?? '-' },
                { key: 'items', label: 'Spill items', render: (row) => row.spilloverItems ?? 0 },
                { key: 'bytes', label: 'Spill bytes', render: (row) => row.spilloverBytes ?? 0 },
                { key: 'status', label: 'Status', render: (row) => row.status ?? '-' },
                {
                  key: 'actions',
                  label: 'Actions',
                  render: (row) => (
                    <div className="button-row">
                      <Button disabled={pendingAction !== null} onClick={() => handleAction('replay', { channel: row.channel, transport: row.transport, destinationId: row.destinationId ?? row.id })}>
                        Replay
                      </Button>
                      <Button tone="danger" disabled={pendingAction !== null} onClick={() => handleAction('purge', { channel: row.channel, transport: row.transport, destinationId: row.destinationId ?? row.id, confirmPurge: true })}>
                        Purge
                      </Button>
                    </div>
                  ),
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
