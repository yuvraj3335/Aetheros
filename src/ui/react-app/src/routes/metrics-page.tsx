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
  MetricCard,
  MetricGrid,
  PageHeader,
  PressureBadge,
  ThresholdBadge,
} from '../components/ui.js';
import { alertsQueryOptions, metricsQueryOptions } from '../lib/api.js';
import { formatNumber, formatPercent, formatTime } from '../lib/format.js';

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
  const metrics = metricsQuery.data;
  const alerts = alertsQuery.data;
  const metricsUnavailable = metricsQuery.failureCount > 0 && !metrics;
  const metricsLoading = !metricsUnavailable && metricsQuery.isPending && !metrics;
  const alertsUnavailable = alertsQuery.failureCount > 0 && !alerts;
  const alertsLoading = !alertsUnavailable && alertsQuery.isPending && !alerts;
  const destinationRows = metrics ? buildDestinationMetricRows(metrics) : [];
  const totalSent = metrics ? readMetricTotal(metrics, 'plugcore_delivery_channel_sent_events_total') : 0;
  const totalDropped = metrics ? readMetricTotal(metrics, 'plugcore_delivery_channel_dropped_events_total') : 0;
  const totalQueue = metrics ? readMetricTotal(metrics, 'plugcore_delivery_channel_queue_depth') : 0;
  const totalSpill = metrics ? readMetricTotal(metrics, 'plugcore_delivery_channel_spillover_depth') : 0;
  const troubledDestinations = destinationRows.filter((row) => row.health && row.health !== 'healthy').length;
  const recentTransitions = metrics?.recentTransitions?.slice().reverse().slice(0, 20) ?? [];

  return (
    <OperationsPageTemplate
      className="runtime-analytics-page"
      header={(
        <PageHeader
          eyebrow="Inspect"
          title="Metrics & Alerts"
          subtitle={metrics
            ? 'Review live telemetry, scrape posture, and recent delivery changes in one place.'
            : 'Machine-readable delivery telemetry and operator alert posture.'}
        />
      )}
      workspace={!metrics ? (
        <EmptyState
          actions={metricsUnavailable ? <Button onClick={() => void metricsQuery.refetch()}>Retry loading metrics</Button> : undefined}
          title={metricsLoading ? 'Loading delivery metrics.' : 'Metrics unavailable.'}
          message={metricsLoading
            ? 'PlugCore is loading delivery telemetry and threshold posture for the current runtime.'
            : 'PlugCore could not load delivery telemetry. Check the admin API and retry.'}
          tone={metricsLoading ? 'loading' : 'error'}
        />
      ) : (
        <Card
          title="Telemetry workspace"
          subtitle="Per-destination telemetry stays primary while alert guidance, transitions, and scrape endpoints remain available in a subordinate rail."
          className="runtime-workspace-card runtime-metrics-card runtime-primary-workspace"
        >
          <div className="runtime-primary-layout runtime-primary-layout-metrics">
            <section className="runtime-primary-main runtime-support-section">
            <div className="runtime-section-head">
              <div className="runtime-section-copy">
                <h3>Per-Destination Telemetry</h3>
                <p className="table-subtle">Health, pressure, queue, spillover, and delivery counters per live destination.</p>
              </div>
            </div>
            <DataTable
              className="runtime-table runtime-table-inline"
              emptyMessage="No destination metrics have been emitted yet."
              columns={[
                {
                  key: 'destination',
                  header: 'Destination',
                  render: (row) => (
                    <div className="table-value-stack">
                      <div className="mono-text">{row.destinationId}</div>
                      <div className="meta-cluster">
                        <span className="meta-cluster-item">
                          <span className="meta-cluster-label">Channel</span>
                          <span className="meta-cluster-value">{row.channel}</span>
                        </span>
                        <span className="meta-cluster-item">
                          <span className="meta-cluster-label">Transport</span>
                          <span className="meta-cluster-value">{row.transport}</span>
                        </span>
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'health',
                  header: 'Health',
                  render: (row) => (
                    <div className="inline-badges">
                      <HealthBadge health={row.health} />
                      <PressureBadge pressure={row.pressure} />
                    </div>
                  ),
                },
                {
                  key: 'queue',
                  header: 'Queue',
                  render: (row) => (
                    <div className="table-metric-stack">
                      <span className="table-primary">{formatNumber(row.metrics.plugcore_delivery_queue_depth)}</span>
                      <span className="table-subtle">{formatPercent(row.metrics.plugcore_delivery_queue_utilization_pct)} utilized</span>
                    </div>
                  ),
                },
                {
                  key: 'spillover',
                  header: 'Spillover',
                  render: (row) => (
                    <div className="table-metric-stack">
                      <span className="table-primary">{formatNumber(row.metrics.plugcore_delivery_spillover_depth)}</span>
                      <span className="table-subtle">{formatPercent(row.metrics.plugcore_delivery_spillover_utilization_pct)} utilized</span>
                    </div>
                  ),
                },
                {
                  key: 'delivery',
                  header: 'Delivery',
                  render: (row) => (
                    <div className="table-metric-stack">
                      <span className="table-primary">{formatNumber(row.metrics.plugcore_delivery_sent_events_total)} sent</span>
                      <span className="table-subtle">{formatNumber(row.metrics.plugcore_delivery_dropped_events_total)} dropped</span>
                    </div>
                  ),
                },
                {
                  key: 'failures',
                  header: 'Failures',
                  render: (row) => formatNumber(row.metrics.plugcore_delivery_consecutive_failures),
                },
              ]}
              rows={destinationRows}
            />
          </section>

          <aside className="runtime-primary-rail">
            <section className="runtime-support-section">
              <div className="runtime-section-head">
                <div className="runtime-section-copy">
                  <h3>Alert guidance</h3>
                  <p className="table-subtle">Operator-facing interpretation of the current metrics posture.</p>
                </div>
              </div>
              {alertsLoading ? (
                <EmptyState
                  title="Loading alert posture"
                  message="PlugCore is loading alert posture and recommendations for the current metrics snapshot."
                  tone="loading"
                />
              ) : alerts ? (
                <>
                  <div className="runtime-pill-row">
                    <ThresholdBadge status={alerts.summary.status} />
                    <Badge tone={alerts.summary.noisy ? 'warning' : 'success'}>
                      {alerts.summary.noisy ? 'Noisy transitions detected' : 'Quiet posture'}
                    </Badge>
                  </div>
                  <ul className="runtime-guidance-list">
                    {alerts.summary.guidance.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  {alerts.recommendations?.length ? (
                    <DisclosureSection
                      className="runtime-support-section"
                      defaultOpen={false}
                      meta={`${alerts.recommendations.length} rules`}
                      openLabel="Show PromQL rules"
                      closeLabel="Hide PromQL rules"
                      summary="Keep the concrete alert queries close to the telemetry, but expand them only when you need to copy or review them."
                      title="PromQL recommendations"
                    >
                      <div className="runtime-recommendation-list">
                        {alerts.recommendations.map((recommendation) => (
                          <article key={recommendation.name} className="runtime-recommendation-card">
                            <div className="runtime-path-card-header">
                              <h3>{recommendation.name}</h3>
                              <Badge tone={recommendation.severity === 'critical' ? 'error' : 'warning'}>
                                {recommendation.severity}
                              </Badge>
                            </div>
                            <p className="runtime-summary-note">{recommendation.description}</p>
                            <code className="inline-code">{recommendation.promqlExample}</code>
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
                  message="PlugCore could not load threshold guidance for this metrics snapshot."
                  tone="error"
                />
              )}
            </section>

            <section className="runtime-support-section">
              <div className="runtime-section-head">
                <div className="runtime-section-copy">
                  <h3>Recent Health Transitions</h3>
                  <p className="table-subtle">Newest state changes from the live delivery health tracker.</p>
                </div>
              </div>
              {recentTransitions.length ? (
                <DataTable
                  className="runtime-table runtime-table-inline"
                  columns={[
                    { key: 'time', header: 'Time', render: (row) => <span className="timestamp-text">{formatTime(row.timestamp)}</span> },
                    { key: 'channel', header: 'Channel', render: (row) => row.channel },
                    { key: 'transport', header: 'Transport', render: (row) => row.transport },
                    { key: 'destination', header: 'Destination', render: (row) => <span className="mono-text">{row.destinationId}</span> },
                    { key: 'from', header: 'From', render: (row) => <HealthBadge health={row.from} /> },
                    { key: 'to', header: 'To', render: (row) => <HealthBadge health={row.to} /> },
                  ]}
                  rows={recentTransitions}
                />
              ) : (
                <EmptyState title="No recent transitions" message="Destinations have not changed health state recently." />
              )}
            </section>

            <section className="runtime-support-section">
              <div className="runtime-section-head">
                <div className="runtime-section-copy">
                  <h3>Scrape Endpoints</h3>
                  <p className="table-subtle">Every runtime surface here maps back to one of these machine-readable endpoints.</p>
                </div>
              </div>
              <div className="runtime-endpoint-list">
                <div className="runtime-endpoint-row">
                  <div>
                    <strong>Prometheus</strong>
                    <p>Scrape-ready metrics in Prometheus exposition format.</p>
                  </div>
                  <code className="inline-code">GET /metrics</code>
                </div>
                <div className="runtime-endpoint-row">
                  <div>
                    <strong>Structured JSON</strong>
                    <p>Typed delivery telemetry with per-destination counters and health posture.</p>
                  </div>
                  <code className="inline-code">GET /metrics/json</code>
                </div>
                <div className="runtime-endpoint-row">
                  <div>
                    <strong>Health Transitions</strong>
                    <p>Recent health-state transitions for queues, destinations, and recovery flows.</p>
                  </div>
                  <code className="inline-code">GET /metrics/transitions</code>
                </div>
                </div>
              </section>
            </aside>
          </div>
        </Card>
      )}
      summary={metrics ? (
        <MetricGrid className="runtime-summary-grid">
          <MetricCard
            className="runtime-summary-card"
            label="Overall Health"
            value={(
              <div className="metric-inline">
                <HealthBadge health={metrics.overallHealth} />
                <PressureBadge pressure={metrics.overallPressure} />
              </div>
            )}
            detail="Admin metrics and the runtime delivery health tracker are currently aligned"
          />
          <MetricCard
            className="runtime-summary-card"
            label="Threshold Posture"
            value={alerts
              ? <ThresholdBadge status={alerts.summary.status} />
              : <Badge tone="warning">Unavailable</Badge>}
            detail={alerts
              ? `${formatNumber(alerts.summary.activeAlerts)} active alert(s) in the current posture`
              : 'Alert posture unavailable'}
          />
          <MetricCard
            className="runtime-summary-card"
            label="Sent"
            value={formatNumber(totalSent)}
            detail="Channel-level delivery counter total"
          />
          <MetricCard
            className="runtime-summary-card"
            label="Dropped"
            value={formatNumber(totalDropped)}
            detail="Events shed under the current pressure posture"
          />
          <MetricCard
            className="runtime-summary-card"
            label="Queue Depth"
            value={formatNumber(totalQueue)}
            detail={`${formatNumber(totalSpill)} spillover item(s) also staged`}
          />
          <MetricCard
            className="runtime-summary-card"
            label="Destinations Needing Attention"
            value={formatNumber(troubledDestinations)}
            detail={`${formatNumber(recentTransitions.length)} recent transition(s) in view`}
          />
        </MetricGrid>
      ) : undefined}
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

    if (metric.name === 'plugcore_delivery_health' && metric.value === 1 && metric.labels.state) {
      row.health = metric.labels.state;
    } else if (metric.name === 'plugcore_delivery_pressure' && metric.value === 1 && metric.labels.level) {
      row.pressure = metric.labels.level;
    } else {
      row.metrics[metric.name] = metric.value;
    }

    rows.set(key, row);
  });

  return Array.from(rows.values()).sort((left, right) => left.destinationId.localeCompare(right.destinationId));
}
