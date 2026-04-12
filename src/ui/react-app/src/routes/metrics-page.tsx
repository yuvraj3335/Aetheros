import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactElement } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Button,
  Card,
  DataTable,
  DisclosureSection,
  EmptyState,
  StackedField,
  HealthBadge,
  KeyValueList,
  MetricCard,
  MetricGrid,
  PageHeader,
  PressureBadge,
  TextInput,
  ThresholdBadge,
} from '../components/ui.js';
import {
  alertsQueryOptions,
  metricsQueryOptions,
  metricsTransitionsQueryOptions,
  muteMetricAlertSafe,
  OPERATOR_QUERY_KEYS,
  readApiErrorMessage,
  updateMetricAlertThresholdSafe,
} from '../lib/api.js';
import { formatMs, formatNumber, formatPercent, formatTime } from '../lib/format.js';
import type { MetricsAlertsResponse, MetricsJsonResponse, MetricsTransitionsResponse } from '../types/api.js';
import { useToast } from '../lib/toast-context.js';
import {
  BODY_TEXT_CLASS,
  INLINE_BADGE_LIST_CLASS,
  INLINE_CODE_CLASS,
  KEY_VALUE_STACK_CLASS,
  META_CLUSTER_CLASS,
  META_CLUSTER_ITEM_CLASS,
  MONO_TEXT_CLASS,
  RUNTIME_ENDPOINT_LIST_CLASS,
  RUNTIME_ENDPOINT_ROW_CLASS,
  RUNTIME_METRIC_STRIP_CARD_CLASS,
  RUNTIME_METRIC_STRIP_CLASS,
  RUNTIME_PAGE_CLASS,
  RUNTIME_TABLE_INLINE_CLASS,
  RUNTIME_WORKSPACE_CARD_CLASS,
  SECTION_TITLE_CLASS,
  STACK_TIGHT_CLASS,
  SUPPORT_RAIL_CLASS,
  SURFACE_COPY_CLASS,
  SURFACE_PANEL_CLASS,
  SURFACE_SECTION_CLASS,
  SURFACE_SECTION_HEAD_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
  TIMESTAMP_TEXT_CLASS,
} from '../lib/ui-classnames.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog.js';

interface DestinationMetricRow {
  key: string;
  channel: string;
  transport: string;
  destinationId: string;
  health?: string;
  pressure?: string;
  metrics: Record<string, number>;
}

type AlertRow = MetricsAlertsResponse['alerts'][number];

type AlertActionResponse = Awaited<ReturnType<typeof muteMetricAlertSafe>>;

function getAlertActionError(response: AlertActionResponse, fallback: string): string {
  return readApiErrorMessage(response.body) ?? fallback;
}

function formatAlertValue(value: number, unit: AlertRow['unit']): string {
  if (unit === 'pct') {
    return formatPercent(value);
  }

  if (unit === 'ms') {
    return formatMs(value);
  }

  return formatNumber(value);
}

function getAlertMetricLabel(metric: AlertRow['metric']): string {
  switch (metric) {
    case 'queueDepthPct':
      return 'Queue depth';
    case 'spilloverDepthPct':
      return 'Spillover depth';
    case 'consecutiveFailures':
      return 'Consecutive failures';
    case 'dropRatePct':
      return 'Drop rate';
    case 'replayLagMs':
      return 'Replay lag';
    case 'degradedDestinations':
      return 'Degraded destinations';
    default:
      return metric;
  }
}

function buildAlertMeta(row: AlertRow): string[] {
  return [
    row.channel === 'default' ? 'Primary channel' : 'Audit channel',
    row.transport ? row.transport.toUpperCase() : null,
    row.destinationId ? `Destination ${row.destinationId}` : null,
    row.sinkId ? `Sink ${row.sinkId}` : null,
  ].filter((item): item is string => Boolean(item));
}

export function MetricsPage(): ReactElement {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [thresholdDialogAlert, setThresholdDialogAlert] = useState<AlertRow | null>(null);
  const [thresholdDraft, setThresholdDraft] = useState('');
  const thresholdInputRef = useRef<HTMLInputElement | null>(null);
  const metricsQuery = useQuery(metricsQueryOptions());
  const alertsQuery = useQuery(alertsQueryOptions());
  const snapshotTransitions = Array.isArray(metricsQuery.data?.recentTransitions)
    ? metricsQuery.data.recentTransitions
    : [];
  const transitionsSince = snapshotTransitions.at(-1)?.timestamp;
  const transitionsQuery = useQuery({
    ...metricsTransitionsQueryOptions(transitionsSince),
    enabled: metricsQuery.isSuccess,
  });
  const muteMutation = useMutation({
    mutationFn: async (variables: { id: string; durationMs: number }) => (
      muteMetricAlertSafe(variables.id, { durationMs: variables.durationMs })
    ),
  });
  const thresholdMutation = useMutation({
    mutationFn: async (variables: { id: string; value: number }) => (
      updateMetricAlertThresholdSafe(variables.id, { value: variables.value })
    ),
  });
  const metrics = metricsQuery.data;
  const alerts = alertsQuery.data;
  const alertsSummary = alerts?.summary ?? null;
  const alertGuidance = Array.isArray(alertsSummary?.guidance) ? alertsSummary.guidance : [];
  const alertRecommendations = Array.isArray(alerts?.recommendations) ? alerts.recommendations : [];
  const metricsUnavailable = metricsQuery.failureCount > 0 && !metrics;
  const metricsLoading = !metricsUnavailable && metricsQuery.isPending && !metrics;
  const alertsUnavailable = alertsQuery.failureCount > 0 && !alerts;
  const alertsLoading = !alertsUnavailable && alertsQuery.isPending && !alerts;
  const activeAlertRows = alerts?.alerts ?? [];
  const destinationRows = metrics ? buildDestinationMetricRows(metrics) : [];
  const totalSent = metrics ? readMetricTotal(metrics, 'aetheros_delivery_channel_sent_events_total') : 0;
  const totalDropped = metrics ? readMetricTotal(metrics, 'aetheros_delivery_channel_dropped_events_total') : 0;
  const totalQueue = metrics ? readMetricTotal(metrics, 'aetheros_delivery_channel_queue_depth') : 0;
  const totalSpill = metrics ? readMetricTotal(metrics, 'aetheros_delivery_channel_spillover_depth') : 0;
  const troubledDestinations = destinationRows.filter((row) => row.health && row.health !== 'healthy').length;
  const recentTransitions = mergeRecentTransitions(
    snapshotTransitions,
    transitionsQuery.data?.transitions,
  ).slice().reverse().slice(0, 20);
  const parsedThresholdDraft = Number.parseFloat(thresholdDraft);
  const thresholdDraftValid = thresholdDraft.trim().length > 0
    && Number.isFinite(parsedThresholdDraft)
    && parsedThresholdDraft >= 0;

  const syncAlertsQuery = (nextAlerts: MetricsAlertsResponse): void => {
    queryClient.setQueryData(OPERATOR_QUERY_KEYS.alerts, nextAlerts);
  };

  const invalidateThresholdDependencies = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.configHistory }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.pluginConfigHistory('logging') }),
    ]);
  };

  const openThresholdDialog = (alert: AlertRow): void => {
    setThresholdDialogAlert(alert);
    setThresholdDraft(String(alert.threshold));
  };

  const closeThresholdDialog = (): void => {
    if (thresholdMutation.isPending) {
      return;
    }

    setThresholdDialogAlert(null);
    setThresholdDraft('');
  };

  const handleMuteAlert = async (alert: AlertRow): Promise<void> => {
    const response = await muteMutation.mutateAsync({
      id: alert.id,
      durationMs: 60 * 60 * 1000,
    });

    if (!response.ok) {
      pushToast(getAlertActionError(response, `Failed to mute ${alert.label}.`), 'error');
      return;
    }

    const nextAlerts = response.body;
    if (!nextAlerts || 'error' in nextAlerts) {
      pushToast(`Failed to mute ${alert.label}.`, 'error');
      return;
    }

    syncAlertsQuery(nextAlerts);
    pushToast(`Muted ${alert.label} for 1 hour.`, 'success');
  };

  const handleThresholdSave = async (): Promise<void> => {
    if (!thresholdDialogAlert || !thresholdDraftValid) {
      return;
    }

    const response = await thresholdMutation.mutateAsync({
      id: thresholdDialogAlert.id,
      value: parsedThresholdDraft,
    });

    if (!response.ok) {
      pushToast(
        getAlertActionError(response, `Failed to update the threshold for ${thresholdDialogAlert.label}.`),
        'error',
      );
      return;
    }

    const nextAlerts = response.body;
    if (!nextAlerts || 'error' in nextAlerts) {
      pushToast(`Failed to update the threshold for ${thresholdDialogAlert.label}.`, 'error');
      return;
    }

    syncAlertsQuery(nextAlerts);
    await invalidateThresholdDependencies();
    pushToast(`Updated the threshold for ${thresholdDialogAlert.label}.`, 'success');
    closeThresholdDialog();
  };

  return (
    <>
      <OperationsPageTemplate
        className={RUNTIME_PAGE_CLASS}
        header={(
          <PageHeader
            title="Metrics"
            subtitle="Live telemetry, scrape posture, and delivery alert changes."
          />
        )}
        lead={metrics ? (
          <MetricGrid className={RUNTIME_METRIC_STRIP_CLASS}>
            <MetricCard
              className={RUNTIME_METRIC_STRIP_CARD_CLASS}
              label="Overall Health"
              value={(
                <div className="flex flex-wrap items-center gap-2">
                  <HealthBadge health={metrics.overallHealth} />
                  <PressureBadge pressure={metrics.overallPressure} />
                </div>
              )}
              detail="Admin metrics and the runtime delivery health tracker are currently aligned"
            />
            <MetricCard
              className={RUNTIME_METRIC_STRIP_CARD_CLASS}
              label="Threshold Posture"
              value={alertsSummary
                ? <ThresholdBadge status={alertsSummary.status} />
                : <Badge tone="warning">Unavailable</Badge>}
              detail={alertsSummary
                ? `${formatNumber(alertsSummary.activeAlerts)} active alert(s) in the current posture`
                : 'Alert posture unavailable'}
            />
            <MetricCard
              className={RUNTIME_METRIC_STRIP_CARD_CLASS}
              label="Sent"
              value={formatNumber(totalSent)}
              detail="Channel-level delivery counter total"
            />
            <MetricCard
              className={RUNTIME_METRIC_STRIP_CARD_CLASS}
              label="Dropped"
              value={formatNumber(totalDropped)}
              detail="Events shed under the current pressure posture"
            />
            <MetricCard
              className={RUNTIME_METRIC_STRIP_CARD_CLASS}
              label="Queue Depth"
              value={formatNumber(totalQueue)}
              detail={`${formatNumber(totalSpill)} spillover item(s) also staged`}
            />
            <MetricCard
              className={RUNTIME_METRIC_STRIP_CARD_CLASS}
              label="Needs Attention"
              value={formatNumber(troubledDestinations)}
              detail={`${formatNumber(recentTransitions.length)} recent transition(s) in view`}
            />
          </MetricGrid>
        ) : undefined}
        workspace={!metrics ? (
          <EmptyState
            actions={metricsUnavailable ? <Button onClick={() => void metricsQuery.refetch()}>Retry loading metrics</Button> : undefined}
            title={metricsLoading ? 'Loading delivery metrics.' : 'Metrics unavailable.'}
            message={metricsLoading
              ? 'Aetheros is loading delivery telemetry and threshold posture for the current runtime.'
              : 'Aetheros could not load delivery telemetry. Check the admin API and retry.'}
            tone={metricsLoading ? 'loading' : 'error'}
          />
        ) : (
          <Card
            title="Telemetry workspace"
            subtitle="Per-destination telemetry stays primary while alert guidance and scrape posture compress into one narrower utility rail."
            className={RUNTIME_WORKSPACE_CARD_CLASS}
          >
            <div className="grid items-start gap-5 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(13rem,15rem)]">
              <section className={SURFACE_PANEL_CLASS}>
              <div className={SURFACE_SECTION_HEAD_CLASS}>
                <div className={SURFACE_COPY_CLASS}>
                  <h3 className={SECTION_TITLE_CLASS}>Per-Destination Telemetry</h3>
                  <p className={BODY_TEXT_CLASS}>Health, pressure, queue, spillover, and delivery counters per live destination.</p>
                </div>
                <div className={INLINE_BADGE_LIST_CLASS}>
                  <Badge tone={troubledDestinations > 0 ? 'warning' : 'success'}>
                    {troubledDestinations > 0 ? `${formatNumber(troubledDestinations)} need attention` : 'Nominal posture'}
                  </Badge>
                  <Badge tone="default">{formatNumber(destinationRows.length)} destinations</Badge>
                </div>
              </div>
              <DataTable
                className={RUNTIME_TABLE_INLINE_CLASS}
                emptyMessage="No destination metrics have been emitted yet."
                columns={[
                  {
                    key: 'destination',
                    header: 'Destination',
                    render: (row) => (
                      <div className={KEY_VALUE_STACK_CLASS}>
                        <div className={MONO_TEXT_CLASS}>{row.destinationId}</div>
                        <div className={META_CLUSTER_CLASS}>
                          <span className={META_CLUSTER_ITEM_CLASS}>
                            <span className={TABLE_SUBTLE_CLASS}>Channel</span>
                            <span className={TABLE_PRIMARY_CLASS}>{row.channel}</span>
                          </span>
                          <span className={META_CLUSTER_ITEM_CLASS}>
                            <span className={TABLE_SUBTLE_CLASS}>Transport</span>
                            <span className={TABLE_PRIMARY_CLASS}>{row.transport}</span>
                          </span>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'health',
                    header: 'Health',
                    render: (row) => (
                      <div className={INLINE_BADGE_LIST_CLASS}>
                        <HealthBadge health={row.health} />
                        <PressureBadge pressure={row.pressure} />
                      </div>
                    ),
                  },
                  {
                    key: 'queue',
                    header: 'Queue',
                    render: (row) => (
                      <div className={KEY_VALUE_STACK_CLASS}>
                        <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.metrics.aetheros_delivery_queue_depth)}</span>
                        <span className={TABLE_SUBTLE_CLASS}>{formatPercent(row.metrics.aetheros_delivery_queue_utilization_pct)} utilized</span>
                      </div>
                    ),
                  },
                  {
                    key: 'spillover',
                    header: 'Spillover',
                    render: (row) => (
                      <div className={KEY_VALUE_STACK_CLASS}>
                        <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.metrics.aetheros_delivery_spillover_depth)}</span>
                        <span className={TABLE_SUBTLE_CLASS}>{formatPercent(row.metrics.aetheros_delivery_spillover_utilization_pct)} utilized</span>
                      </div>
                    ),
                  },
                  {
                    key: 'delivery',
                    header: 'Delivery',
                    render: (row) => (
                      <div className={KEY_VALUE_STACK_CLASS}>
                        <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.metrics.aetheros_delivery_sent_events_total)} sent</span>
                        <span className={TABLE_SUBTLE_CLASS}>{formatNumber(row.metrics.aetheros_delivery_dropped_events_total)} dropped</span>
                      </div>
                    ),
                  },
                  {
                    key: 'failures',
                    header: 'Failures',
                    render: (row) => formatNumber(row.metrics.aetheros_delivery_consecutive_failures),
                  },
                ]}
                rows={destinationRows}
              />
              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h4 className={SECTION_TITLE_CLASS}>Recent health transitions</h4>
                    <p className={BODY_TEXT_CLASS}>Recent delivery-state changes stay attached to the telemetry table instead of drifting into a detached side module.</p>
                  </div>
                  <Badge tone="default">{formatNumber(recentTransitions.length)} in view</Badge>
                </div>
                {recentTransitions.length ? (
                  <DataTable
                    className={RUNTIME_TABLE_INLINE_CLASS}
                    columns={[
                      { key: 'time', header: 'Time', render: (row) => <span className={TIMESTAMP_TEXT_CLASS}>{formatTime(row.timestamp)}</span> },
                      { key: 'channel', header: 'Channel', render: (row) => row.channel },
                      { key: 'transport', header: 'Transport', render: (row) => row.transport },
                      { key: 'destination', header: 'Destination', render: (row) => <span className={MONO_TEXT_CLASS}>{row.destinationId}</span> },
                      { key: 'from', header: 'From', render: (row) => <HealthBadge health={row.from} /> },
                      { key: 'to', header: 'To', render: (row) => <HealthBadge health={row.to} /> },
                    ]}
                    rows={recentTransitions}
                  />
                ) : (
                  <EmptyState title="No recent transitions" message="Destinations have not changed health state recently." />
                )}
              </section>

              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <div className={SURFACE_COPY_CLASS}>
                    <h4 className={SECTION_TITLE_CLASS}>Active alerts</h4>
                    <p className={BODY_TEXT_CLASS}>Mute noisy alerts for an hour or raise the exact threshold that generated the current breach.</p>
                  </div>
                  <Badge tone={activeAlertRows.length > 0 ? 'warning' : 'default'}>
                    {formatNumber(activeAlertRows.length)} active
                  </Badge>
                </div>
                {alertsLoading ? (
                  <EmptyState
                    title="Loading active alerts"
                    message="Aetheros is loading alert rows and threshold actions for the current posture."
                    tone="loading"
                  />
                ) : alerts ? (
                  activeAlertRows.length > 0 ? (
                    <DataTable
                      className={RUNTIME_TABLE_INLINE_CLASS}
                      columns={[
                        {
                          key: 'alert',
                          header: 'Alert',
                          render: (row) => (
                            <div className={KEY_VALUE_STACK_CLASS}>
                              <div className="flex flex-wrap items-center gap-2">
                                <ThresholdBadge status={row.severity} />
                                <span className={TABLE_PRIMARY_CLASS}>{row.label}</span>
                              </div>
                              <div className={META_CLUSTER_CLASS}>
                                {buildAlertMeta(row).map((item) => (
                                  <span key={`${row.id}-${item}`} className={META_CLUSTER_ITEM_CLASS}>
                                    <span className={TABLE_SUBTLE_CLASS}>{item}</span>
                                  </span>
                                ))}
                              </div>
                              <p className={BODY_TEXT_CLASS}>{row.message}</p>
                            </div>
                          ),
                        },
                        {
                          key: 'metric',
                          header: 'Metric',
                          render: (row) => (
                            <div className={KEY_VALUE_STACK_CLASS}>
                              <span className={TABLE_PRIMARY_CLASS}>{getAlertMetricLabel(row.metric)}</span>
                              <span className={TABLE_SUBTLE_CLASS}>{formatAlertValue(row.current, row.unit)} current</span>
                            </div>
                          ),
                        },
                        {
                          key: 'threshold',
                          header: 'Threshold',
                          render: (row) => (
                            <div className={KEY_VALUE_STACK_CLASS}>
                              <span className={TABLE_PRIMARY_CLASS}>{formatAlertValue(row.threshold, row.unit)}</span>
                              <span className={TABLE_SUBTLE_CLASS}>{row.guidance}</span>
                            </div>
                          ),
                        },
                        {
                          key: 'actions',
                          header: 'Actions',
                          render: (row) => (
                            <div className="flex flex-wrap gap-2">
                              <Button
                                busy={muteMutation.isPending && muteMutation.variables?.id === row.id}
                                size="xs"
                                tone="ghost"
                                onClick={() => void handleMuteAlert(row)}
                              >
                                Mute for 1h
                              </Button>
                              <Button
                                busy={thresholdMutation.isPending && thresholdMutation.variables?.id === row.id}
                                size="xs"
                                tone="outline"
                                onClick={() => openThresholdDialog(row)}
                              >
                                Adjust threshold
                              </Button>
                            </div>
                          ),
                        },
                      ]}
                      rows={activeAlertRows}
                      getRowKey={(row) => row.id}
                    />
                  ) : (
                    <EmptyState
                      title="No active alerts"
                      message="Current delivery thresholds are healthy or the remaining noisy alerts are temporarily muted."
                    />
                  )
                ) : (
                  <EmptyState
                    title="Alert actions unavailable"
                    message="Reload the alert posture before muting alerts or adjusting thresholds."
                    tone="error"
                  />
                )}
              </section>
            </section>

            <aside className={SUPPORT_RAIL_CLASS}>
              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <h4 className={SECTION_TITLE_CLASS}>Alert guidance</h4>
                </div>
                {alertsLoading ? (
                  <EmptyState
                    title="Loading alert posture"
                    message="Aetheros is loading alert posture and recommendations for the current metrics snapshot."
                    tone="loading"
                  />
                ) : alerts ? (
                  <>
                    <div className={INLINE_BADGE_LIST_CLASS}>
                      <ThresholdBadge status={alertsSummary?.status} />
                      <Badge tone={alertsSummary?.noisy ? 'warning' : 'success'}>
                        {alertsSummary?.noisy ? 'Noisy transitions detected' : 'Quiet posture'}
                      </Badge>
                    </div>
                    <KeyValueList
                      entries={[
                        { label: 'Active alerts', value: formatNumber(alertsSummary?.activeAlerts) },
                        { label: 'Noisy transitions', value: formatNumber(alertsSummary?.noisyTransitions ?? 0) },
                      ]}
                    />
                    <ul className="m-0 list-none grid gap-1 pl-0">
                      {alertGuidance.map((item) => (
                        <li key={item} className="flex items-baseline gap-2 text-sm text-[var(--text-muted)] leading-relaxed">
                          <span aria-hidden className="shrink-0 select-none text-xs text-[var(--text-dim)]">—</span>
                          {item}
                        </li>
                      ))}
                    </ul>
                    {alertRecommendations.length ? (
                      <DisclosureSection
                        className={SURFACE_SECTION_CLASS}
                        defaultOpen={false}
                        meta={`${alertRecommendations.length} rules`}
                        openLabel="Show PromQL rules"
                        closeLabel="Hide PromQL rules"
                        summary="Keep the concrete alert queries close to the telemetry, but expand them only when you need to copy or review them."
                        title="PromQL recommendations"
                      >
                        <div className={STACK_TIGHT_CLASS}>
                          {alertRecommendations.map((recommendation) => (
                            <article
                              key={recommendation.name}
                              className="grid gap-2 border-t border-[var(--border-subtle)] py-2 first:border-t-0 first:pt-0 last:pb-0"
                            >
                              <div className={SURFACE_SECTION_HEAD_CLASS}>
                                <h3 className={SECTION_TITLE_CLASS}>{recommendation.name}</h3>
                                <Badge tone={recommendation.severity === 'critical' ? 'error' : 'warning'}>
                                  {recommendation.severity}
                                </Badge>
                              </div>
                              <p className={BODY_TEXT_CLASS}>{recommendation.description}</p>
                              <code className={INLINE_CODE_CLASS}>{recommendation.promqlExample}</code>
                            </article>
                          ))}
                        </div>
                      </DisclosureSection>
                    ) : null}
                  </>
                ) : (
                  <EmptyState
                    actions={<Button onClick={() => void alertsQuery.refetch()}>Retry loading alerts</Button>}
                    title="Alert posture unavailable"
                    message="Aetheros could not load threshold guidance for this metrics snapshot."
                    tone="error"
                  />
                )}
              </section>

              <section className={SURFACE_SECTION_CLASS}>
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <h4 className={SECTION_TITLE_CLASS}>Scrape Endpoints</h4>
                </div>
                <p className={BODY_TEXT_CLASS}>Every runtime surface here maps back to one of these machine-readable endpoints.</p>
                <div className={RUNTIME_ENDPOINT_LIST_CLASS}>
                  <div className={RUNTIME_ENDPOINT_ROW_CLASS}>
                    <div className={STACK_TIGHT_CLASS}>
                      <strong>Prometheus</strong>
                      <p className={BODY_TEXT_CLASS}>Scrape-ready metrics in Prometheus exposition format.</p>
                    </div>
                    <code className={INLINE_CODE_CLASS}>GET /metrics</code>
                  </div>
                  <div className={RUNTIME_ENDPOINT_ROW_CLASS}>
                    <div className={STACK_TIGHT_CLASS}>
                      <strong>Structured JSON</strong>
                      <p className={BODY_TEXT_CLASS}>Typed delivery telemetry with per-destination counters and health posture.</p>
                    </div>
                    <code className={INLINE_CODE_CLASS}>GET /metrics/json</code>
                  </div>
                  <div className={RUNTIME_ENDPOINT_ROW_CLASS}>
                    <div className={STACK_TIGHT_CLASS}>
                      <strong>Health Transitions</strong>
                      <p className={BODY_TEXT_CLASS}>Recent health-state transitions for queues, destinations, and recovery flows.</p>
                    </div>
                    <code className={INLINE_CODE_CLASS}>GET /metrics/transitions</code>
                  </div>
                </div>
              </section>
              </aside>
            </div>
          </Card>
        )}
      />

      <Dialog open={thresholdDialogAlert !== null} onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeThresholdDialog();
        }
      }}
      >
        <DialogContent
          showCloseButton={!thresholdMutation.isPending}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            thresholdInputRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Adjust threshold</DialogTitle>
            <DialogDescription>
              {thresholdDialogAlert
                ? `Update the ${thresholdDialogAlert.severity} ${getAlertMetricLabel(thresholdDialogAlert.metric).toLowerCase()} threshold for ${thresholdDialogAlert.label}.`
                : 'Update the selected metric alert threshold.'}
            </DialogDescription>
          </DialogHeader>
          {thresholdDialogAlert ? (
            <div className="grid gap-4">
              <StackedField
                label="Threshold value"
                hint={`Current threshold: ${formatAlertValue(thresholdDialogAlert.threshold, thresholdDialogAlert.unit)}.`}
              >
                <TextInput
                  inputMode="decimal"
                  onChange={(event) => setThresholdDraft(event.currentTarget.value)}
                  ref={thresholdInputRef}
                  value={thresholdDraft}
                />
              </StackedField>
              <p className={BODY_TEXT_CLASS}>
                Current value: {formatAlertValue(thresholdDialogAlert.current, thresholdDialogAlert.unit)}.
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={thresholdMutation.isPending} tone="ghost" onClick={closeThresholdDialog}>
              Cancel
            </Button>
            <Button
              busy={thresholdMutation.isPending}
              disabled={!thresholdDraftValid}
              tone="primary"
              onClick={() => void handleThresholdSave()}
            >
              Save threshold
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function readMetricTotal(metrics: MetricsJsonResponse, name: string): number {
  const metricSeries = Array.isArray(metrics.metrics) ? metrics.metrics : [];
  return metricSeries
    .filter((metric) => metric.name === name)
    .reduce((sum, metric) => sum + metric.value, 0);
}

function buildDestinationMetricRows(metrics: MetricsJsonResponse): DestinationMetricRow[] {
  const rows = new Map<string, DestinationMetricRow>();
  const metricSeries = Array.isArray(metrics.metrics) ? metrics.metrics : [];

  metricSeries.forEach((metric) => {
    if (!metric.labels?.destination) {
      return;
    }

    const key = `${metric.labels.channel}/${metric.labels.transport}/${metric.labels.destination}`;
    const row = rows.get(key) ?? {
      key,
      channel: metric.labels.channel ?? 'default',
      transport: metric.labels.transport ?? 'http',
      destinationId: metric.labels.destination,
      metrics: {} as Record<string, number>,
    };

    if (metric.name === 'aetheros_delivery_health' && metric.value === 1 && metric.labels.state) {
      row.health = metric.labels.state;
    } else if (metric.name === 'aetheros_delivery_pressure' && metric.value === 1 && metric.labels.level) {
      row.pressure = metric.labels.level;
    } else {
      row.metrics[metric.name] = metric.value;
    }

    rows.set(key, row);
  });

  return Array.from(rows.values()).sort((left, right) => left.destinationId.localeCompare(right.destinationId));
}

function mergeRecentTransitions(
  snapshotTransitions: MetricsJsonResponse['recentTransitions'] | undefined,
  fetchedTransitions: MetricsTransitionsResponse['transitions'] | undefined,
): MetricsJsonResponse['recentTransitions'] {
  const merged = new Map<string, MetricsJsonResponse['recentTransitions'][number]>();
  const nextSnapshotTransitions = Array.isArray(snapshotTransitions) ? snapshotTransitions : [];
  const nextFetchedTransitions = Array.isArray(fetchedTransitions) ? fetchedTransitions : [];

  [...nextSnapshotTransitions, ...nextFetchedTransitions].forEach((transition) => {
    const key = [
      transition.timestamp,
      transition.channel,
      transition.transport,
      transition.destinationId,
      transition.from,
      transition.to,
    ].join('|');
    merged.set(key, transition);
  });

  return Array.from(merged.values())
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp))
    .slice(-200);
}
