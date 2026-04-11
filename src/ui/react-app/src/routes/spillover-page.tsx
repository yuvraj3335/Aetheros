import { useState, type ReactElement } from 'react';
import { ConfirmationDialog } from '../components/confirmation-dialog.js';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { readApiErrorMessage, runRuntimeAction } from '../lib/api.js';
import { formatBytes, formatNumber, formatPercent } from '../lib/format.js';
import { collectDestinationRecords, type DestinationRecord } from '../lib/runtime.js';
import { useToast } from '../lib/toast-context.js';
import type { RuntimeActionRequest } from '../types/api.js';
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
  SpillBadge,
} from '../components/ui.js';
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

type SpilloverActionTarget = NonNullable<RuntimeActionRequest> & {
  channel: 'default' | 'audit';
};

interface SpilloverTableRow extends SpilloverDestinationRow {
  key: string;
  destinationKey: string;
  destinationLabel: string;
  channelLabel: string;
  transportLabel: string;
  profileLabel: string;
  health?: string;
  pressure?: string;
  queueSize?: number;
  queueUtilizationPct?: number;
  queuedBytes?: number;
  spilloverUtilizationPct?: number;
  replaying: boolean;
}

type ActionResponse = Awaited<ReturnType<typeof runRuntimeAction>>;

interface PurgeConfirmationState {
  targets: SpilloverActionTarget[];
  scopeLabel: string;
  confirmAll?: boolean;
  description: string;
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

function getActionError(response: ActionResponse, fallback: string): string {
  return readApiErrorMessage(response.body) ?? fallback;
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

function buildRuntimeLookupKey(
  channel: string | undefined,
  transport: string | undefined,
  sinkId: string | undefined,
  destinationId: string | undefined,
): string | null {
  if (!destinationId || !channel || !transport) {
    return null;
  }

  return `${channel}:${transport}:${sinkId ?? '-'}:${destinationId}`;
}

function indexRuntimeRecords(records: DestinationRecord[]): Map<string, DestinationRecord> {
  return new Map(
    records.map((record) => ([
      buildRuntimeLookupKey(record.channel, record.transport, record.sinkId, record.id) ?? record.key,
      record,
    ])),
  );
}

function readNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function buildSpilloverTableRow(
  destination: SpilloverDestinationRow,
  runtimeRecord: DestinationRecord | undefined,
): SpilloverTableRow {
  const destinationKey = destination.destinationId ?? destination.id ?? 'unknown-destination';

  return {
    ...destination,
    key: buildRuntimeLookupKey(destination.channel, destination.transport, destination.sinkId, destinationKey) ?? destinationKey,
    destinationKey,
    destinationLabel: runtimeRecord?.url ?? destinationKey,
    channelLabel: destination.channel === 'audit' ? 'Audit' : 'Primary',
    transportLabel: destination.transport === 'sinks'
      ? `Sink${destination.sinkId ? `:${destination.sinkId}` : ''}`
      : destination.transport?.toUpperCase() ?? 'Unknown',
    profileLabel: runtimeRecord?.profile
      ?? runtimeRecord?.template
      ?? runtimeRecord?.sinkType
      ?? 'Runtime-managed recovery',
    health: runtimeRecord?.health,
    pressure: runtimeRecord?.pressure,
    queueSize: runtimeRecord?.queueSize,
    queueUtilizationPct: runtimeRecord?.queueUtilizationPct,
    queuedBytes: runtimeRecord?.queuedBytes,
    spilloverUtilizationPct: readNumber(runtimeRecord?.spillover?.utilizationPct),
    replaying: runtimeRecord?.spillover?.replaying === true,
  };
}

export function SpilloverPage(): ReactElement {
  const pluginQuery = useLoggingPluginQuery();
  const { pushToast } = useToast();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [purgeConfirmation, setPurgeConfirmation] = useState<PurgeConfirmationState | null>(null);
  const runtime = pluginQuery.data?.runtime;
  const operations = runtime?.spilloverOperations;
  const destinations = collectSpilloverDestinations(operations);
  const operationsSummary = operations?.summary ?? null;
  const guidance = Array.isArray(operationsSummary?.guidance) ? operationsSummary.guidance : [];
  const runtimeUnavailable = pluginQuery.failureCount > 0 && !operations;
  const runtimeLoading = !runtimeUnavailable && pluginQuery.isLoading && !operations;
  const replayTargets = collectManagerTargets(destinations, 'replay');
  const purgeTargets = collectManagerTargets(destinations, 'purge');
  const enabledDestinations = destinations.filter((row) => row.spilloverEnabled);
  const backloggedDestinations = operationsSummary?.backloggedDestinations
    ?? destinations.filter((row) => (row.spilloverItems ?? 0) > 0).length;
  const totalSpillItems = operationsSummary?.totalSpooledItems ?? destinations.reduce((sum, row) => sum + (row.spilloverItems ?? 0), 0);
  const totalSpillBytes = operationsSummary?.totalSpooledBytes ?? destinations.reduce((sum, row) => sum + (row.spilloverBytes ?? 0), 0);
  const replayableDestinations = enabledDestinations.filter((row) => row.actions?.canReplay !== false).length;
  const purgeableDestinations = enabledDestinations.filter((row) => row.actions?.canPurge !== false).length;
  const dormantDestinations = destinations.length - enabledDestinations.length;
  const runtimeRecords = collectDestinationRecords(runtime);
  const runtimeRecordMap = indexRuntimeRecords(runtimeRecords);
  const tableRows = destinations.map((destination) => {
    const destinationKey = destination.destinationId ?? destination.id;
    const runtimeRecord = runtimeRecordMap.get(
      buildRuntimeLookupKey(destination.channel, destination.transport, destination.sinkId, destinationKey) ?? '',
    );
    return buildSpilloverTableRow(destination, runtimeRecord);
  });

  const openPurgeConfirmation = (
    targets: SpilloverActionTarget[],
    scopeLabel: string,
    options?: {
      confirmAll?: boolean;
    },
  ): void => {
    if (targets.length === 0) {
      pushToast('No spillover targets are available to purge.', 'warning');
      return;
    }

    const description = options?.confirmAll
      ? `This permanently removes buffered spillover data for ${formatNumber(targets.length)} spillover manager${targets.length === 1 ? '' : 's'}. Replay is usually safer once downstream delivery has recovered.`
      : `This permanently removes the buffered spillover backlog for ${scopeLabel}. Replay is usually safer once downstream delivery has recovered.`;

    setPurgeConfirmation({
      targets,
      scopeLabel,
      confirmAll: options?.confirmAll,
      description,
    });
  };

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
    <>
      <OperationsPageTemplate
      className={RUNTIME_PAGE_CLASS}
      header={(
        <PageHeader
          title="Spillover"
          subtitle="Inspect backlog posture and run replay or purge controls."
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
                onClick={() => openPurgeConfirmation(purgeTargets, 'all spillover-enabled managers', { confirmAll: true })}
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
            value={formatNumber(operationsSummary?.totalDestinations ?? destinations.length)}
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
            detail={`${formatNumber(backloggedDestinations)} destination(s) currently backlogged`}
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
            : 'Aetheros could not load spillover operations. Check the admin API and retry.'}
          tone={runtimeLoading ? 'loading' : 'error'}
        />
      ) : (
        <Card
          title="Recovery workspace"
          subtitle="One backlog table stays primary while replay readiness, store posture, and operator guidance compress into a connected utility rail."
          className={RUNTIME_WORKSPACE_CARD_CLASS}
        >
          <div className="grid items-start gap-5 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(13rem,15rem)]">
            <section className={SURFACE_PANEL_CLASS}>
              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h3 className={SECTION_TITLE_CLASS}>Destination posture</h3>
                    <p className={BODY_TEXT_CLASS}>
                      Recovery controls stay attached to the backlog rows, so replay and purge decisions never lose the
                      queue, spillover, and transport context that explains why a destination needs help.
                    </p>
                  </div>
                  <div className={INLINE_BADGE_LIST_CLASS}>
                    <SpillBadge status={operationsSummary?.status} />
                    <Badge tone={backloggedDestinations > 0 ? 'warning' : 'success'}>
                      {backloggedDestinations > 0 ? 'Backlog present' : 'Queues drained'}
                    </Badge>
                    <Badge tone="info">{formatNumber(enabledDestinations.length)} stores armed</Badge>
                  </div>
                </div>
              </section>

              {tableRows.length === 0 ? (
                <section className={SURFACE_SECTION_CLASS}>
                  <EmptyState
                    title="No spillover-aware destinations yet"
                    message="Turn on spillover for at least one output before using replay or purge controls. Once a destination enables durable buffering, it will appear here with row-level recovery actions."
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
                            <div className={MONO_TEXT_CLASS}>{row.destinationKey}</div>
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
                            <span className={TABLE_SUBTLE_CLASS}>{row.destinationLabel}</span>
                          </div>
                        ),
                      },
                      {
                        key: 'backlog',
                        header: 'Backlog',
                        className: 'align-top',
                        render: (row) => (
                          <div className={KEY_VALUE_STACK_CLASS}>
                            <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.spilloverItems ?? 0)} staged</span>
                            <span className={TABLE_SUBTLE_CLASS}>
                              {formatBytes(row.spilloverBytes ?? 0)}
                              {typeof row.spilloverUtilizationPct === 'number' ? ` · ${formatPercent(row.spilloverUtilizationPct)} utilized` : ''}
                            </span>
                          </div>
                        ),
                      },
                      {
                        key: 'runtime',
                        header: 'Runtime posture',
                        className: 'align-top',
                        render: (row) => (
                          <div className={KEY_VALUE_STACK_CLASS}>
                            <div className={INLINE_BADGE_LIST_CLASS}>
                              <SpillBadge status={row.status} />
                              <HealthBadge health={row.health} />
                              <PressureBadge pressure={row.pressure} />
                              <Badge tone={row.spilloverEnabled ? 'success' : 'default'}>
                                {row.spilloverEnabled ? 'store enabled' : 'store disabled'}
                              </Badge>
                            </div>
                            <span className={TABLE_SUBTLE_CLASS}>
                              {typeof row.queueSize === 'number'
                                ? `${formatNumber(row.queueSize)} queued${typeof row.queueUtilizationPct === 'number' ? ` · ${formatPercent(row.queueUtilizationPct)} utilized` : ''}`
                                : 'Queue posture unavailable'}
                              {typeof row.queuedBytes === 'number' ? ` · ${formatBytes(row.queuedBytes)}` : ''}
                            </span>
                          </div>
                        ),
                      },
                      {
                        key: 'recovery',
                        header: 'Recovery',
                        className: 'align-top',
                        render: (row) => {
                          const canReplay = row.spilloverEnabled && row.actions?.canReplay !== false;
                          const canPurge = row.spilloverEnabled && row.actions?.canPurge !== false;

                          return (
                            <div className={KEY_VALUE_STACK_CLASS}>
                              <div className={INLINE_BADGE_LIST_CLASS}>
                                <Badge tone={canReplay ? 'success' : 'default'}>
                                  {canReplay ? 'replay ready' : 'replay blocked'}
                                </Badge>
                                <Badge tone={canPurge ? 'warning' : 'default'}>
                                  {canPurge ? 'purge ready' : 'purge blocked'}
                                </Badge>
                              </div>
                              <span className={TABLE_SUBTLE_CLASS}>
                                {row.replaying
                                  ? 'Replay currently active for this destination.'
                                  : row.spilloverEnabled
                                    ? row.profileLabel
                                    : 'No durable recovery buffer is armed for this destination.'}
                              </span>
                            </div>
                          );
                        },
                      },
                      {
                        key: 'actions',
                        header: 'Actions',
                        className: 'align-top',
                        render: (row) => {
                          const target = buildDestinationActionTarget(row);
                          const replayDisabled = pendingAction !== null || !target || !row.spilloverEnabled || row.actions?.canReplay === false;
                          const purgeDisabled = pendingAction !== null || !target || !row.spilloverEnabled || row.actions?.canPurge === false;

                          return (
                            <div className={BUTTON_ROW_CLASS}>
                              <Button
                                busy={pendingAction === 'replay'}
                                disabled={replayDisabled}
                                onClick={() => target && void handleAction('replay', [target], row.destinationKey)}
                              >
                                Replay
                              </Button>
                              <Button
                                busy={pendingAction === 'purge'}
                                tone="danger"
                                disabled={purgeDisabled}
                                onClick={() => target && openPurgeConfirmation([target], row.destinationKey)}
                              >
                                Purge
                              </Button>
                            </div>
                          );
                        },
                      },
                    ]}
                    rows={tableRows}
                    getRowKey={(row) => row.key}
                    emptyMessage="No spillover-aware destinations are configured."
                  />
                </section>
              )}
            </section>

            <aside className={SUPPORT_RAIL_CLASS}>
              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h4 className={SECTION_TITLE_CLASS}>Recovery posture</h4>
                    <p className={BODY_TEXT_CLASS}>
                      Bulk replay and purge stay in the page header so operators can act immediately without losing the
                      backlog table or the per-destination action gating beside it.
                    </p>
                  </div>
                </div>
                <div className={INLINE_BADGE_LIST_CLASS}>
                  <Badge tone="default">{formatNumber(replayTargets.length)} replay managers</Badge>
                  <Badge tone="default">{formatNumber(purgeTargets.length)} purge managers</Badge>
                </div>
                <KeyValueList
                  entries={[
                    { label: 'Replay ready', value: formatNumber(replayableDestinations) },
                    { label: 'Purge ready', value: formatNumber(purgeableDestinations) },
                    { label: 'Backlogged', value: formatNumber(backloggedDestinations) },
                    { label: 'Dormant', value: formatNumber(dormantDestinations) },
                  ]}
                />
              </section>

              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <h4 className={SECTION_TITLE_CLASS}>Operator guidance</h4>
                </div>
                <ul className="m-0 list-none grid gap-1.5 pl-0">
                  {guidance.map((item) => (
                    <li key={item} className="flex items-baseline gap-2 text-sm text-[var(--text-muted)]">
                      <span aria-hidden className="text-[var(--text-dim)] select-none">—</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            </aside>
          </div>
        </Card>
      )}
      />

      <ConfirmationDialog
        busy={pendingAction === 'purge'}
        confirmLabel="Purge backlog"
        confirmTone="danger"
        description={purgeConfirmation?.description ?? 'Permanently remove the selected spillover backlog.'}
        open={purgeConfirmation !== null}
        title="Purge spillover backlog?"
        onConfirm={() => {
          if (!purgeConfirmation) {
            return;
          }

          const nextConfirmation = purgeConfirmation;
          setPurgeConfirmation(null);
          void handleAction('purge', nextConfirmation.targets, nextConfirmation.scopeLabel, {
            ...(nextConfirmation.confirmAll ? { confirmAll: true } : {}),
            confirmPurge: true,
          });
        }}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPurgeConfirmation(null);
          }
        }}
      />
    </>
  );
}
