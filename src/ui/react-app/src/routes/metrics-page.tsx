import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Card, DataTable, EmptyState, HealthBadge, Notice, PageHeader, PressureBadge, ThresholdBadge } from '../components/ui.js';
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

  if (!metrics) {
    return (
      <div className="page-stack">
        <PageHeader title="Metrics & Alerts" subtitle="Machine-readable delivery telemetry and operator alert posture." />
        <EmptyState
          title={metricsLoading ? 'Loading delivery metrics.' : 'Metrics unavailable.'}
          message={metricsLoading
            ? 'PlugCore is loading delivery telemetry and threshold posture for the current runtime.'
            : 'PlugCore could not load delivery telemetry. Check the admin API and retry.'}
        />
        {metricsUnavailable ? (
          <div className="button-row">
            <Button onClick={() => void metricsQuery.refetch()}>Retry loading metrics</Button>
          </div>
        ) : null}
      </div>
    );
  }

  const destinationRows = buildDestinationMetricRows(metrics);
  const totalSent = readMetricTotal(metrics, 'plugcore_delivery_channel_sent_events_total');
  const totalDropped = readMetricTotal(metrics, 'plugcore_delivery_channel_dropped_events_total');
  const totalQueue = readMetricTotal(metrics, 'plugcore_delivery_channel_queue_depth');
  const totalSpill = readMetricTotal(metrics, 'plugcore_delivery_channel_spillover_depth');

  return (
    <div className="page-stack">
      <PageHeader
        title="Metrics & Alerts"
        subtitle="Scrape endpoints, threshold posture, destination telemetry, and alerting guidance."
      />

      {alertsUnavailable ? (
        <Notice tone="warning">
          PlugCore could not load alert posture or recommendations. Delivery metrics are current, but threshold guidance is temporarily unavailable.
          <div className="button-row">
            <Button onClick={() => void alertsQuery.refetch()}>Retry loading alerts</Button>
          </div>
        </Notice>
      ) : alertsLoading ? (
        <Notice tone="info">
          PlugCore is loading alert posture and recommendations for the current metrics snapshot.
        </Notice>
      ) : null}

      <div className="section-grid">
        <Card title="Overall Health">
          <div className="metric-inline">
            <HealthBadge health={metrics.overallHealth} />
            <PressureBadge pressure={metrics.overallPressure} />
          </div>
        </Card>
        <Card title="Threshold Posture">
          {alerts ? (
            <div className="metric-inline">
              <ThresholdBadge status={alerts.summary.status} />
              <span>{formatNumber(alerts.summary.activeAlerts)} active alert(s)</span>
            </div>
          ) : (
            <div className="metric-inline">
              <Badge tone="warning">Unavailable</Badge>
              <span>Alert posture unavailable</span>
            </div>
          )}
        </Card>
        <Card title="Sent">
          <span>{formatNumber(totalSent)} events</span>
        </Card>
        <Card title="Dropped">
          <span>{formatNumber(totalDropped)} events</span>
        </Card>
        <Card title="Queue Depth">
          <span>{formatNumber(totalQueue)} items</span>
        </Card>
        <Card title="Spillover">
          <span>{formatNumber(totalSpill)} items</span>
        </Card>
      </div>

      <Card title="Scrape Endpoints">
        <div className="feature-grid">
          <article className="feature-card">
            <h3>Prometheus</h3>
            <p>Scrape-ready metrics in Prometheus exposition format.</p>
            <code className="mono-text">GET /metrics</code>
          </article>
          <article className="feature-card">
            <h3>Structured JSON</h3>
            <p>Typed delivery telemetry with per-destination counters and health posture.</p>
            <code className="mono-text">GET /metrics/json</code>
          </article>
          <article className="feature-card">
            <h3>Health Transitions</h3>
            <p>Recent health-state transitions for queues, destinations, and recovery flows.</p>
            <code className="mono-text">GET /metrics/transitions</code>
          </article>
        </div>
      </Card>

      {alerts ? (
        <Card title="Alert Guidance">
          <ul className="feature-list">
            {alerts.summary.guidance.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <div className="inline-badges">
            <Badge tone={alerts.summary.noisy ? 'warning' : 'success'}>
              {alerts.summary.noisy ? 'Noisy transitions detected' : 'Quiet posture'}
            </Badge>
            <Badge tone="info">{formatNumber(alerts.summary.activeAlerts)} active</Badge>
          </div>
        </Card>
      ) : null}

      <Card title="Per-Destination Telemetry">
        <DataTable
          emptyMessage="No destination metrics have been emitted yet."
          columns={[
            {
              key: 'destination',
              header: 'Destination',
              render: (row) => (
                <div>
                  <div className="mono-text">{row.destinationId}</div>
                  <div className="table-subtle">{row.channel} / {row.transport}</div>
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
                <span>
                  {formatNumber(row.metrics.plugcore_delivery_queue_depth)}
                  <br />
                  <span className="table-subtle">{formatPercent(row.metrics.plugcore_delivery_queue_utilization_pct)}</span>
                </span>
              ),
            },
            {
              key: 'spillover',
              header: 'Spillover',
              render: (row) => (
                <span>
                  {formatNumber(row.metrics.plugcore_delivery_spillover_depth)}
                  <br />
                  <span className="table-subtle">{formatPercent(row.metrics.plugcore_delivery_spillover_utilization_pct)}</span>
                </span>
              ),
            },
            {
              key: 'delivery',
              header: 'Delivery',
              render: (row) => (
                <span>
                  {formatNumber(row.metrics.plugcore_delivery_sent_events_total)} sent
                  <br />
                  <span className="table-subtle">{formatNumber(row.metrics.plugcore_delivery_dropped_events_total)} dropped</span>
                </span>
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
      </Card>

      {metrics.recentTransitions?.length ? (
        <Card title="Recent Health Transitions">
          <DataTable
            columns={[
              { key: 'time', header: 'Time', render: (row) => formatTime(row.timestamp) },
              { key: 'channel', header: 'Channel', render: (row) => row.channel },
              { key: 'transport', header: 'Transport', render: (row) => row.transport },
              { key: 'destination', header: 'Destination', render: (row) => <span className="mono-text">{row.destinationId}</span> },
              { key: 'from', header: 'From', render: (row) => <HealthBadge health={row.from} /> },
              { key: 'to', header: 'To', render: (row) => <HealthBadge health={row.to} /> },
            ]}
            rows={metrics.recentTransitions.slice().reverse().slice(0, 20)}
          />
        </Card>
      ) : null}

      {alerts?.recommendations?.length ? (
        <Card title="Alert Rule Recommendations">
          <div className="stack-list">
            {alerts.recommendations.map((recommendation) => (
              <article key={recommendation.name} className="nested-card">
                <div className="nested-card-header">
                  <h3>{recommendation.name}</h3>
                  <Badge tone={recommendation.severity === 'critical' ? 'error' : 'warning'}>
                    {recommendation.severity}
                  </Badge>
                </div>
                <p>{recommendation.description}</p>
                <code className="mono-text">{recommendation.promqlExample}</code>
              </article>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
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
