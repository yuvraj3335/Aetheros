import { Link } from 'react-router-dom';
import { useAlertsQuery, useCapabilitiesQuery, useHealthQuery, useLoggingPluginQuery, useMetricsQuery, useRulesQuery } from '../hooks/use-operator-data.js';
import { Badge, Card, EmptyState, HealthBadge, MetricCard, MetricGrid, Notice, PageHeader } from '../components/ui.js';
import { formatNumber, formatRelativeTime, formatUptimeMs } from '../lib/format.js';

function countDestinations(runtime: NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime'] | undefined): number {
  if (!runtime?.channels) {
    return 0;
  }

  return (['default', 'audit'] as const).reduce((total, channelName) => {
    const channel = runtime.channels[channelName];
    return total
      + (channel?.remote?.http?.destinations?.length ?? 0)
      + (channel?.remote?.otlp?.destinations?.length ?? 0)
      + (channel?.remote?.sinks?.reduce((count, sink) => count + (sink.destinations?.length ?? 0), 0) ?? 0);
  }, 0);
}

export function DashboardPage(): JSX.Element {
  const healthQuery = useHealthQuery();
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const capabilitiesQuery = useCapabilitiesQuery();
  const metricsQuery = useMetricsQuery();
  const alertsQuery = useAlertsQuery();

  const runtime = pluginQuery.data?.runtime;
  const alertsSummary = alertsQuery.data?.summary;

  return (
    <div className="page-layout">
      <PageHeader
        eyebrow="Runtime Overview"
        title="Dashboard"
        description={(
          <p>
            Delivery posture, event visibility, and the next operator moves all live in one place. This
            React dashboard now reads the same admin-backed runtime data the old UI used.
          </p>
        )}
      />

      {healthQuery.isError ? (
        <Notice tone="danger">The admin API health request failed. Some data on this page may be stale.</Notice>
      ) : null}

      <MetricGrid>
        <MetricCard
          label="Admin API"
          value={healthQuery.data?.status ?? 'Loading'}
          detail={healthQuery.data ? `${healthQuery.data.plugins} plugin(s), up ${formatUptimeMs(healthQuery.data.uptime)}` : 'Connecting'}
          tone={healthQuery.data?.status === 'ok' ? 'success' : 'default'}
        />
        <MetricCard
          label="Logging Plugin"
          value={pluginQuery.data?.enabled ? 'Active' : 'Disabled'}
          detail={pluginQuery.data?.version ? `v${pluginQuery.data.version}` : 'Waiting for plugin detail'}
          tone={pluginQuery.data?.enabled ? 'success' : 'warning'}
        />
        <MetricCard
          label="Delivery Health"
          value={<HealthBadge value={runtime?.deliveryHealth?.overallHealth} />}
          detail={`${formatNumber(countDestinations(runtime))} remote destinations`}
        />
        <MetricCard
          label="Rules"
          value={formatNumber(rulesQuery.data?.length)}
          detail={`${formatNumber(rulesQuery.data?.reduce((sum, rule) => sum + (rule.stats?.totalMatches ?? 0), 0))} total matches`}
        />
        <MetricCard
          label="Event Buffer"
          value={runtime?.inspector ? `${formatNumber(runtime.inspector.currentCount)} / ${formatNumber(runtime.inspector.bufferSize)}` : 'Not loaded'}
          detail={runtime?.inspector ? `${formatNumber(runtime.inspector.totalCaptured)} captured overall` : 'Inspector stats unavailable'}
        />
        <MetricCard
          label="Alerts"
          value={formatNumber(alertsSummary?.activeAlerts)}
          detail={alertsSummary ? `${alertsSummary.status} posture, ${alertsSummary.noisy} noisy` : 'Waiting for metrics alerts'}
          tone={alertsSummary?.status === 'critical' ? 'error' : alertsSummary?.status === 'warning' ? 'warning' : 'default'}
        />
      </MetricGrid>

      <div className="dashboard-grid">
        <Card title="Channel posture" subtitle="Default and audit runtime policy at a glance.">
          {!runtime?.channels ? (
            <EmptyState title="No channel runtime available yet." />
          ) : (
            <div className="stack-list">
              {(['default', 'audit'] as const).map((channelName) => {
                const channel = runtime.channels[channelName];
                if (!channel) {
                  return null;
                }
                return (
                  <div key={channelName} className="list-row">
                    <div>
                      <strong>{channelName === 'default' ? 'Default channel' : 'Audit channel'}</strong>
                      <p className="muted-copy">
                        {channel.preset} preset · {channel.schemaProfile} schema · {channel.level} level
                      </p>
                    </div>
                    <div className="list-row-tags">
                      <Badge tone="info">{channel.local.enabled ? channel.local.mode : 'local disabled'}</Badge>
                      <HealthBadge value={channel.remote.summary.overallHealth} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="Capability catalog" subtitle="What PlugCore exposes through the operator surface today.">
          {!capabilitiesQuery.data ? (
            <EmptyState title="Loading capability catalog." />
          ) : (
            <div className="stack-list">
              {capabilitiesQuery.data.categories.map((category) => (
                <div key={category.id} className="list-row">
                  <div>
                    <strong>{category.name}</strong>
                    <p className="muted-copy">{category.description}</p>
                  </div>
                  <Badge tone="info">{category.capabilities.length} capabilities</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Quick paths" subtitle="Jump straight into the workflow you need.">
          <div className="link-grid">
            <Link className="panel-link" to="/setup">Setup wizard</Link>
            <Link className="panel-link" to="/events">Event Inspector</Link>
            <Link className="panel-link" to="/outputs">Outputs</Link>
            <Link className="panel-link" to="/processing">Processing</Link>
            <Link className="panel-link" to="/metrics">Metrics & Alerts</Link>
            <Link className="panel-link" to="/configuration">Configuration</Link>
          </div>
        </Card>
      </div>

      {metricsQuery.data?.recentTransitions?.length ? (
        <Card title="Recent health transitions" subtitle="Latest destination health changes from the delivery plane.">
          <div className="stack-list">
            {metricsQuery.data.recentTransitions.slice(-6).reverse().map((transition) => (
              <div key={`${transition.timestamp}-${transition.destinationId}-${transition.to}`} className="list-row">
                <div>
                  <strong>{transition.destinationId}</strong>
                  <p className="muted-copy">
                    {transition.channel} / {transition.transport} · {formatRelativeTime(transition.timestamp)}
                  </p>
                </div>
                <div className="list-row-tags">
                  <Badge tone="default">{transition.from}</Badge>
                  <Badge tone={transition.to === 'healthy' ? 'success' : transition.to === 'degraded' ? 'warning' : 'danger'}>
                    {transition.to}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
