import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { ConfirmationDialog } from '../components/confirmation-dialog.js';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { OPERATOR_QUERY_KEYS, readApiErrorMessage, runRuntimeAction } from '../lib/api.js';
import { formatBytes, formatNumber, formatPercent } from '../lib/format.js';
import { collectDestinationRecords, type DestinationRecord } from '../lib/runtime.js';
import type { RuntimeActionRequest } from '../types/api.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  INLINE_BADGE_LIST_CLASS,
  KEY_VALUE_STACK_CLASS,
  META_CLUSTER_CLASS,
  META_CLUSTER_ITEM_CLASS,
  MONO_TEXT_CLASS,
  RUNTIME_METRIC_STRIP_CARD_CLASS,
  RUNTIME_METRIC_STRIP_CLASS,
  RUNTIME_PAGE_CLASS,
  RUNTIME_TABLE_INLINE_CLASS,
  RUNTIME_WORKSPACE_CARD_CLASS,
  SECTION_TITLE_CLASS,
  SUPPORT_RAIL_CLASS,
  SURFACE_COPY_CLASS,
  SURFACE_PANEL_CLASS,
  SURFACE_SECTION_CLASS,
  SURFACE_SECTION_HEAD_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { useToast } from '../lib/toast-context.js';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  DataTable,
  EmptyState,
  HealthBadge,
  KeyValueList,
  MetricCard,
  MetricGrid,
  PageHeader,
  PressureBadge,
} from '../components/ui.js';

type DeliveryRuntimeAction = 'pause' | 'resume' | 'flush' | 'replay' | 'test';

type ActionTarget = NonNullable<RuntimeActionRequest> & {
  channel: 'default' | 'audit';
};

interface DeliveryRow {
  id: string;
  channel: 'default' | 'audit';
  channelLabel: string;
  destinationLabel: string;
  transportLabel: string;
  profileLabel: string;
  health?: string;
  pressure?: string;
  paused: boolean;
  queueSize: number;
  queueCapacity?: number;
  queueUtilizationPct?: number;
  queuedBytes?: number;
  spilloverItems: number;
  spilloverBytes: number;
  spilloverUtilizationPct?: number;
  replaying: boolean;
  sent: number;
  dropped: number;
  consecutiveFailures: number;
  payload: ActionTarget;
}

interface DeliveryManagerTarget {
  key: string;
  target: ActionTarget;
  paused: boolean;
  queuedEvents: number;
  spilloverItems: number;
}

type ActionResponse = Awaited<ReturnType<typeof runRuntimeAction>>;

function getActionError(response: ActionResponse, fallback: string): string {
  return readApiErrorMessage(response.body) ?? fallback;
}

function buildActionTarget(record: DestinationRecord): ActionTarget {
  if (record.transport === 'sinks') {
    return {
      channel: record.channel,
      sinkId: record.sinkId,
      destinationId: record.id,
    };
  }

  return {
    channel: record.channel,
    transport: record.transport,
    destinationId: record.id,
  };
}

function readSpilloverValue(record: DestinationRecord, key: string): number | undefined {
  const spilloverValue = record.spillover?.[key];
  return typeof spilloverValue === 'number' && Number.isFinite(spilloverValue) ? spilloverValue : undefined;
}

function buildDeliveryRow(record: DestinationRecord): DeliveryRow {
  const sinkSummary = record.transport === 'sinks'
    ? [record.sinkType, record.sinkId].filter(Boolean).join(' / ')
    : null;

  return {
    id: record.id,
    channel: record.channel,
    channelLabel: record.channel === 'default' ? 'Primary' : 'Audit',
    destinationLabel: record.url ?? record.label,
    transportLabel: record.transport === 'sinks'
      ? `Sink${record.sinkType ? `:${record.sinkType}` : ''}`
      : record.transport.toUpperCase(),
    profileLabel: sinkSummary ?? record.profile ?? record.template ?? 'Runtime-managed delivery',
    health: record.health,
    pressure: record.pressure,
    paused: record.paused === true,
    queueSize: record.queueSize ?? 0,
    queueCapacity: record.queueCapacity,
    queueUtilizationPct: record.queueUtilizationPct,
    queuedBytes: record.queuedBytes,
    spilloverItems: readSpilloverValue(record, 'storedItems') ?? 0,
    spilloverBytes: readSpilloverValue(record, 'storedBytes') ?? 0,
    spilloverUtilizationPct: readSpilloverValue(record, 'utilizationPct'),
    replaying: record.spillover?.replaying === true,
    sent: record.sentEvents ?? 0,
    dropped: record.droppedEvents ?? 0,
    consecutiveFailures: record.consecutiveFailures ?? 0,
    payload: buildActionTarget(record),
  };
}

function buildManagerTarget(row: DeliveryRow): ActionTarget {
  if (row.payload.sinkId) {
    return {
      channel: row.channel,
      sinkId: row.payload.sinkId,
    };
  }

  return {
    channel: row.channel,
    transport: row.payload.transport,
  };
}

function buildManagerKey(target: ActionTarget): string {
  if (target.sinkId) {
    return `${target.channel}:sink:${target.sinkId}`;
  }

  return `${target.channel}:${target.transport ?? 'unknown'}`;
}

function collectManagerTargets(rows: DeliveryRow[]): DeliveryManagerTarget[] {
  const managers = new Map<string, DeliveryManagerTarget>();

  rows.forEach((row) => {
    const target = buildManagerTarget(row);
    const key = buildManagerKey(target);
    const current = managers.get(key);

    if (!current) {
      managers.set(key, {
        key,
        target,
        paused: row.paused,
        queuedEvents: row.queueSize,
        spilloverItems: row.spilloverItems,
      });
      return;
    }

    current.paused = current.paused && row.paused;
    current.queuedEvents += row.queueSize;
    current.spilloverItems += row.spilloverItems;
  });

  return Array.from(managers.values());
}

function getQueueSummary(row: DeliveryRow): string {
  if (typeof row.queueCapacity === 'number' && row.queueCapacity > 0) {
    return `${formatNumber(row.queueSize)} / ${formatNumber(row.queueCapacity)}`;
  }

  return formatNumber(row.queueSize);
}

function getChannelTargets(
  channelName: 'default' | 'audit',
  channel: NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime']['channels']['default'] | undefined,
): ActionTarget[] {
  if (!channel) {
    return [];
  }

  const httpDestinations = Array.isArray(channel.remote?.http?.destinations) ? channel.remote.http.destinations : [];
  const otlpDestinations = Array.isArray(channel.remote?.otlp?.destinations) ? channel.remote.otlp.destinations : [];
  const sinkGroups = Array.isArray(channel.remote?.sinks) ? channel.remote.sinks : [];

  return [
    ...(httpDestinations.length > 0 ? [{ channel: channelName, transport: 'http' as const }] : []),
    ...(otlpDestinations.length > 0 ? [{ channel: channelName, transport: 'otlp' as const }] : []),
    ...sinkGroups.flatMap((sink) => (
      sink.id && (Array.isArray(sink.destinations) ? sink.destinations.length : 0) > 0
        ? [{ channel: channelName, sinkId: sink.id }]
        : []
    )),
  ];
}

export function DeliveryPage(): ReactElement {
  const queryClient = useQueryClient();
  const pluginQuery = useLoggingPluginQuery();
  const { pushToast } = useToast();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [pauseConfirmOpen, setPauseConfirmOpen] = useState(false);
  const runtime = pluginQuery.data?.runtime;
  const channels = runtime?.channels;
  const runtimeUnavailable = pluginQuery.failureCount > 0 && !channels;
  const runtimeLoading = !runtimeUnavailable && pluginQuery.isLoading && !channels;
  const rows = collectDestinationRecords(runtime).map(buildDeliveryRow);
  const managerTargets = collectManagerTargets(rows);
  const defaultChannel = channels?.default;
  const auditChannel = channels?.audit;
  const pauseTargets = managerTargets
    .filter((manager) => !manager.paused)
    .map((manager) => manager.target);
  const resumeTargets = managerTargets
    .filter((manager) => manager.paused)
    .map((manager) => manager.target);
  const drainTargets = managerTargets
    .filter((manager) => !manager.paused && (manager.queuedEvents > 0 || manager.spilloverItems > 0))
    .map((manager) => manager.target);
  const channelEntries = [
    {
      channelName: 'default' as const,
      title: 'Default channel',
      description: 'Primary delivery posture for request and response traffic.',
      channel: defaultChannel,
    },
    {
      channelName: 'audit' as const,
      title: 'Audit channel',
      description: auditChannel?.enabled
        ? 'Audit delivery posture remains available for verification and replay work.'
        : 'Audit outputs stay visible here even while the audit channel is disabled.',
      channel: auditChannel,
    },
  ]
    .map((entry) => ({
      ...entry,
      channelTargets: getChannelTargets(entry.channelName, entry.channel),
      channelRows: rows.filter((row) => row.channel === entry.channelName),
    }))
    .filter((entry) => entry.channel);
  const totalDestinations = rows.length;
  const queuedEvents = rows.reduce((sum, row) => sum + row.queueSize, 0);
  const queuedBytes = rows.reduce((sum, row) => sum + (row.queuedBytes ?? 0), 0);
  const droppedEvents = rows.reduce((sum, row) => sum + row.dropped, 0);
  const retryingDestinations = rows.filter((row) => row.health === 'retrying' || row.health === 'degraded').length;
  const pausedDestinations = rows.filter((row) => row.paused).length;
  const pausedManagers = managerTargets.filter((manager) => manager.paused).length;
  const runtimeHealth = runtime?.deliveryHealth?.overallHealth;
  const runtimePressure = runtime?.deliveryHealth?.pressure;

  const invalidateDeliveryQueries = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsTransitions }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.alerts }),
    ]);
  };

  const handleAction = async (
    action: DeliveryRuntimeAction,
    targets: ActionTarget[],
    scopeLabel: string,
    actionLabel: string = action,
  ): Promise<void> => {
    if (targets.length === 0) {
      pushToast(`No delivery managers are ready to ${actionLabel}.`, 'warning');
      return;
    }

    setPendingAction(action);
    try {
      const responses = await Promise.all(
        targets.map((target) => runRuntimeAction(action, target)),
      );
      const failures = responses.filter((response) => !response.ok);

      if (failures.length === 0) {
        pushToast(`Completed ${actionLabel} for ${scopeLabel}.`, 'success');
        await invalidateDeliveryQueries();
        return;
      }

      if (failures.length === responses.length) {
        pushToast(getActionError(failures[0], `Action failed: ${actionLabel}`), 'danger');
        return;
      }

      pushToast(
        `Completed ${actionLabel} for ${responses.length - failures.length} of ${responses.length} delivery targets. ${getActionError(failures[0], `Action failed: ${actionLabel}`)}`,
        'warning',
      );
      await invalidateDeliveryQueries();
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <>
      <OperationsPageTemplate
      className={RUNTIME_PAGE_CLASS}
      header={(
        <PageHeader
          title="Delivery"
          subtitle="Inspect destination health and run runtime controls."
          description={channels ? (
            <div className={INLINE_BADGE_LIST_CLASS}>
              <HealthBadge value={runtimeHealth} />
              <PressureBadge pressure={runtimePressure} />
              <Badge tone={pausedManagers > 0 ? 'info' : 'default'}>
                {pausedManagers > 0
                  ? `${formatNumber(pausedManagers)} paused manager${pausedManagers === 1 ? '' : 's'}`
                  : 'All managers active'}
              </Badge>
              <Badge tone={drainTargets.length > 0 ? 'warning' : 'default'}>
                {drainTargets.length > 0
                  ? `${formatNumber(drainTargets.length)} ready to drain`
                  : 'No queued drain work'}
              </Badge>
            </div>
          ) : undefined}
          actions={(
            <div className={BUTTON_ROW_CLASS}>
              <Button
                busy={pendingAction === 'pause'}
                tone="warning"
                disabled={pendingAction !== null || pauseTargets.length === 0}
                onClick={() => setPauseConfirmOpen(true)}
              >
                Pause all
              </Button>
              <Button
                busy={pendingAction === 'resume'}
                disabled={pendingAction !== null || resumeTargets.length === 0}
                onClick={() => void handleAction('resume', resumeTargets, 'paused delivery managers')}
              >
                Resume
              </Button>
              <Button
                busy={pendingAction === 'flush'}
                tone="primary"
                disabled={pendingAction !== null || drainTargets.length === 0}
                onClick={() => void handleAction('flush', drainTargets, 'delivery managers with queued work', 'drain')}
              >
                Drain now
              </Button>
            </div>
          )}
        />
      )}
      lead={channels ? (
        <MetricGrid className={RUNTIME_METRIC_STRIP_CLASS}>
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Tracked Destinations"
            value={formatNumber(totalDestinations)}
            detail="HTTP, OTLP, and sink-backed managers currently exposed by the runtime"
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Retrying Or Degraded"
            value={formatNumber(retryingDestinations)}
            detail="Managers currently reporting delivery trouble"
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Queued Events"
            value={formatNumber(queuedEvents)}
            detail={`${formatBytes(queuedBytes)} currently buffered across delivery queues`}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Dropped Events"
            value={formatNumber(droppedEvents)}
            detail={`${formatNumber(pausedDestinations)} paused destination(s) in the current runtime`}
          />
        </MetricGrid>
      ) : undefined}
      workspace={!channels ? (
        <EmptyState
          actions={runtimeUnavailable ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading delivery</Button> : undefined}
          title={runtimeLoading ? 'Loading delivery runtime.' : 'Delivery runtime unavailable.'}
          message={runtimeLoading
            ? 'Gathering destination health, queue depth, and runtime controls for each delivery manager.'
            : 'Aetheros could not load delivery runtime data. Check the admin API and retry.'}
          tone={runtimeLoading ? 'loading' : 'error'}
        />
      ) : (
        <Card
          className={RUNTIME_WORKSPACE_CARD_CLASS}
          title="Delivery workspace"
          subtitle="One destination table stays primary while channel posture and channel-scoped actions stay compact in a connected support lane."
        >
          <div className="grid items-start gap-5 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(14rem,16rem)]">
            <section className={SURFACE_PANEL_CLASS}>
              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h3 className={SECTION_TITLE_CLASS}>Destination posture</h3>
                    <p className={BODY_TEXT_CLASS}>
                      Queue depth, spillover, and delivery counters now scan in one row-first surface instead of
                      splitting the runtime story across separate channel slabs.
                    </p>
                  </div>
                  <div className={INLINE_BADGE_LIST_CLASS}>
                    <Badge tone="default">{formatNumber(totalDestinations)} targets</Badge>
                    <Badge tone={retryingDestinations > 0 ? 'warning' : 'success'}>
                      {retryingDestinations > 0 ? `${formatNumber(retryingDestinations)} need attention` : 'Nominal posture'}
                    </Badge>
                  </div>
                </div>
              </section>

              {rows.length === 0 ? (
                <section className={SURFACE_SECTION_CLASS}>
                  <EmptyState
                    title="No remote delivery managers yet"
                    message="Attach an HTTP, OTLP, or sink destination first. Once a remote target is configured, this workspace becomes the runtime control surface for delivery, replay, and queue posture."
                    actions={<ButtonLink to="/outputs">Open Outputs</ButtonLink>}
                  />
                </section>
              ) : (
                <section className={SURFACE_SECTION_CLASS}>
                  <DataTable
                    className={RUNTIME_TABLE_INLINE_CLASS}
                    columns={[
                      {
                        key: 'destination',
                        header: 'Destination',
                        className: 'align-top',
                        render: (row) => (
                          <div className={KEY_VALUE_STACK_CLASS}>
                            <div className={MONO_TEXT_CLASS}>{row.id}</div>
                            <div className={META_CLUSTER_CLASS}>
                              <span className={META_CLUSTER_ITEM_CLASS}>
                                <span className={TABLE_SUBTLE_CLASS}>Channel</span>
                                <span className={TABLE_PRIMARY_CLASS}>{row.channelLabel}</span>
                              </span>
                              <span className={META_CLUSTER_ITEM_CLASS}>
                                <span className={TABLE_SUBTLE_CLASS}>Transport</span>
                                <span className={TABLE_PRIMARY_CLASS}>{row.transportLabel}</span>
                              </span>
                            </div>
                            <span className={TABLE_SUBTLE_CLASS}>{row.profileLabel}</span>
                          </div>
                        ),
                      },
                      {
                        key: 'posture',
                        header: 'Posture',
                        className: 'align-top',
                        render: (row) => (
                          <div className={KEY_VALUE_STACK_CLASS}>
                            <div className={INLINE_BADGE_LIST_CLASS}>
                              <HealthBadge health={row.health} />
                              <PressureBadge pressure={row.pressure} />
                              {row.paused ? <Badge tone="info">paused</Badge> : null}
                            </div>
                            <span className={TABLE_SUBTLE_CLASS}>{row.destinationLabel}</span>
                          </div>
                        ),
                      },
                      {
                        key: 'queue',
                        header: 'Queue',
                        className: 'align-top',
                        render: (row) => (
                          <div className={KEY_VALUE_STACK_CLASS}>
                            <span className={TABLE_PRIMARY_CLASS}>{getQueueSummary(row)}</span>
                            <span className={TABLE_SUBTLE_CLASS}>
                              {typeof row.queueUtilizationPct === 'number'
                                ? `${formatPercent(row.queueUtilizationPct)} utilized`
                                : 'Awaiting pressure telemetry'}
                              {typeof row.queuedBytes === 'number' ? ` · ${formatBytes(row.queuedBytes)}` : ''}
                            </span>
                          </div>
                        ),
                      },
                      {
                        key: 'spillover',
                        header: 'Spillover',
                        className: 'align-top',
                        render: (row) => (
                          <div className={KEY_VALUE_STACK_CLASS}>
                            <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.spilloverItems)} staged</span>
                            <span className={TABLE_SUBTLE_CLASS}>
                              {row.replaying
                                ? `replaying · ${formatBytes(row.spilloverBytes)}`
                                : row.spilloverItems > 0
                                  ? `${formatBytes(row.spilloverBytes)} · ${formatPercent(row.spilloverUtilizationPct)} utilized`
                                  : 'No persisted backlog'}
                            </span>
                          </div>
                        ),
                      },
                      {
                        key: 'counters',
                        header: 'Counters',
                        className: 'align-top',
                        render: (row) => (
                          <div className={KEY_VALUE_STACK_CLASS}>
                            <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.sent)} sent</span>
                            <span className={TABLE_SUBTLE_CLASS}>
                              {formatNumber(row.dropped)} dropped · {formatNumber(row.consecutiveFailures)} consecutive failures
                            </span>
                          </div>
                        ),
                      },
                      {
                        key: 'actions',
                        header: 'Actions',
                        className: 'align-top',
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
                    getRowKey={(row) => `${row.channel}-${row.transportLabel}-${row.id}`}
                  />
                </section>
              )}
            </section>

            <aside className={SUPPORT_RAIL_CLASS}>
              {channelEntries.map((entry) => {
                const channel = entry.channel;
                if (!channel) {
                  return null;
                }

                const channelQueued = entry.channelRows.reduce((sum, row) => sum + row.queueSize, 0);
                const channelDropped = entry.channelRows.reduce((sum, row) => sum + row.dropped, 0);
                const channelSpillover = entry.channelRows.reduce((sum, row) => sum + row.spilloverItems, 0);
                const channelNeedsAttention = entry.channelRows.filter((row) => row.health === 'retrying' || row.health === 'degraded').length;

                return (
                  <section className={SURFACE_SECTION_CLASS} key={entry.channelName}>
                    <div className={SURFACE_SECTION_HEAD_CLASS}>
                      <div className={SURFACE_COPY_CLASS}>
                        <h4 className={SECTION_TITLE_CLASS}>{entry.title}</h4>
                        <p className={BODY_TEXT_CLASS}>{entry.description}</p>
                      </div>
                    </div>
                    <div className={INLINE_BADGE_LIST_CLASS}>
                      <HealthBadge health={channel.remote.summary.overallHealth} />
                      <PressureBadge pressure={channel.remote.summary.pressure} />
                    </div>
                    <KeyValueList
                      entries={[
                        { label: 'Destinations', value: formatNumber(channel.remote.summary.totalDestinations) },
                        { label: 'Queued', value: formatNumber(channelQueued) },
                        { label: 'Dropped', value: formatNumber(channelDropped) },
                        { label: 'Spillover', value: formatNumber(channelSpillover) },
                        { label: 'Need attention', value: formatNumber(channelNeedsAttention) },
                      ]}
                    />
                    <div className={BUTTON_ROW_CLASS}>
                      <Button
                        busy={pendingAction === 'test'}
                        disabled={pendingAction !== null || entry.channelTargets.length === 0}
                        onClick={() => void handleAction('test', entry.channelTargets, `${entry.channelName} channel delivery`)}
                      >
                        Test channel
                      </Button>
                      <Button
                        busy={pendingAction === 'replay'}
                        disabled={pendingAction !== null || entry.channelTargets.length === 0}
                        onClick={() => void handleAction('replay', entry.channelTargets, `${entry.channelName} channel delivery`)}
                      >
                        Replay
                      </Button>
                    </div>
                  </section>
                );
              })}

              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <h4 className={SECTION_TITLE_CLASS}>Operator guidance</h4>
                </div>
                <p className={BODY_TEXT_CLASS}>
                  Bulk pause, resume, and drain-now controls stay in the page header so you can act immediately without losing sight
                  of the destination table. Channel replay stays here because it is usually a targeted recovery move.
                </p>
              </section>
            </aside>
          </div>
        </Card>
      )}
      />

      <ConfirmationDialog
        busy={pendingAction === 'pause'}
        confirmLabel="Pause all"
        confirmTone="warning"
        description={`Pause ${formatNumber(pauseTargets.length)} active delivery manager${pauseTargets.length === 1 ? '' : 's'} until you resume them from this page.`}
        open={pauseConfirmOpen}
        title="Pause delivery?"
        onConfirm={() => {
          setPauseConfirmOpen(false);
          void handleAction('pause', pauseTargets, 'all active delivery managers');
        }}
        onOpenChange={setPauseConfirmOpen}
      />
    </>
  );
}
