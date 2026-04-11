import { useQuery } from '@tanstack/react-query';
import { OperationsPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Button,
  Card,
  DataTable,
  DisclosureSection,
  EmptyState,
  HealthBadge,
  KeyValueList,
  MetricCard,
  MetricGrid,
  PageHeader,
  PressureBadge,
  ThresholdBadge,
} from '../components/ui.js';
import { alertsQueryOptions, metricsQueryOptions, metricsTransitionsQueryOptions } from '../lib/api.js';
import { formatNumber, formatPercent, formatTime } from '../lib/format.js';
import type { MetricsJsonResponse, MetricsTransitionsResponse } from '../types/api.js';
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

interface DestinationMetricRow {
  key: string;
  channel: string;
  transport: string;
  destinationId: string;
  health?: string;
  pressure?: string;
  metrics: Record<string, number>;
}

export function MetricsPage(): JSX.Element {
  const metricsQuery = useQuery(metricsQueryOptions());
  const alertsQuery = useQuery(alertsQueryOptions());
  const transitionsSince = metricsQuery.data?.recentTransitions.at(-1)?.timestamp;
  const transitionsQuery = useQuery({
    ...metricsTransitionsQueryOptions(transitionsSince),
    enabled: metricsQuery.isSuccess,
  });
  const metrics = metricsQuery.data;
  const alerts = alertsQuery.data;
  const metricsUnavailable = metricsQuery.failureCount > 0 && !metrics;
  const metricsLoading = !metricsUnavailable && metricsQuery.isPending && !metrics;
  const alertsUnavailable = alertsQuery.failureCount > 0 && !alerts;
  const alertsLoading = !alertsUnavailable && alertsQuery.isPending && !alerts;
  const destinationRows = metrics ? buildDestinationMetricRows(metrics) : [];
  const totalSent = metrics ? readMetricTotal(metrics, 'aetheros_delivery_channel_sent_events_total') : 0;
  const totalDropped = metrics ? readMetricTotal(metrics, 'aetheros_delivery_channel_dropped_events_total') : 0;
  const totalQueue = metrics ? readMetricTotal(metrics, 'aetheros_delivery_channel_queue_depth') : 0;
  const totalSpill = metrics ? readMetricTotal(metrics, 'aetheros_delivery_channel_spillover_depth') : 0;
  const troubledDestinations = destinationRows.filter((row) => row.health && row.health !== 'healthy').length;
  const recentTransitions = mergeRecentTransitions(
    metrics?.recentTransitions,
    transitionsQuery.data?.transitions,
  ).slice().reverse().slice(0, 20);

  return (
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
            value={alerts
              ? <ThresholdBadge status={alerts.summary.status} />
              : <Badge tone="warning">Unavailable</Badge>}
            detail={alerts
              ? `${formatNumber(alerts.summary.activeAlerts)} active alert(s) in the current posture`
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
                      <ThresholdBadge status={alerts.summary.status} />
                      <Badge tone={alerts.summary.noisy ? 'warning' : 'success'}>
                        {alerts.summary.noisy ? 'Noisy transitions detected' : 'Quiet posture'}
                      </Badge>
                    </div>
                    <KeyValueList
                      entries={[
                        { label: 'Active alerts', value: formatNumber(alerts.summary.activeAlerts) },
                        { label: 'Noisy transitions', value: formatNumber(alerts.summary.noisyTransitions ?? 0) },
                      ]}
                    />
                    <ul className="m-0 list-none grid gap-1 pl-0">
                      {alerts.summary.guidance.map((item) => (
                        <li key={item} className="flex items-baseline gap-2 text-sm text-[var(--text-muted)] leading-relaxed">
                          <span aria-hidden className="shrink-0 select-none text-xs text-[var(--text-dim)]">—</span>
                          {item}
                        </li>
                      ))}
                    </ul>
                    {alerts.recommendations?.length ? (
                      <DisclosureSection
                        className={SURFACE_SECTION_CLASS}
                        defaultOpen={false}
                        meta={`${alerts.recommendations.length} rules`}
                        openLabel="Show PromQL rules"
                        closeLabel="Hide PromQL rules"
                        summary="Keep the concrete alert queries close to the telemetry, but expand them only when you need to copy or review them."
                        title="PromQL recommendations"
                      >
                        <div className={STACK_TIGHT_CLASS}>
                          {alerts.recommendations.map((recommendation) => (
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
  );
}

function readMetricTotal(metrics: NonNullable<ReturnType<typeof metricsQueryOptions>['queryFn'] extends () => infer T ? Awaited<T> : never>, name: string): number {
  return (metrics.metrics ?? [])
    .filter((metric) => metric.name === name)
    .reduce((sum, metric) => sum + metric.value, 0);
}

function buildDestinationMetricRows(metrics: NonNullable<ReturnType<typeof metricsQueryOptions>['queryFn'] extends () => infer T ? Awaited<T> : never>): DestinationMetricRow[] {
  const rows = new Map<string, DestinationMetricRow>();

  (metrics.metrics ?? []).forEach((metric) => {
    if (!metric.labels?.destination) {
      return;
    }

    const key = `${metric.labels.channel}/${metric.labels.transport}/${metric.labels.destination}`;
    const row = rows.get(key) ?? {
      key,
      channel: metric.labels.channel ?? 'default',
      transport: metric.labels.transport ?? 'http',
      destinationId: metric.labels.destination,
      metrics: {},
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

  [...(snapshotTransitions ?? []), ...(fetchedTransitions ?? [])].forEach((transition) => {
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
