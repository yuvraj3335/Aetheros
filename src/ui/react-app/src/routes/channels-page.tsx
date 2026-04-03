import type { ReactNode } from 'react';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { Badge, Button, Card, EmptyState, HealthBadge, MetricCard, MetricGrid, PageHeader } from '../components/ui.js';
import { formatNumber } from '../lib/format.js';

interface ChannelComparisonRow {
  label: string;
  defaultValue: ReactNode;
  auditValue: ReactNode;
}

interface ChannelComparisonSection {
  title: string;
  rows: ChannelComparisonRow[];
}

function renderComparisonCell(value: ReactNode): JSX.Element {
  if (typeof value === 'string' || typeof value === 'number') {
    return (
      <div className="table-value-stack runtime-compare-cell">
        <span className="table-primary">{value}</span>
      </div>
    );
  }

  return <div className="runtime-compare-cell">{value}</div>;
}

export function ChannelsPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const channels = pluginQuery.data?.runtime?.channels;
  const runtimeUnavailable = pluginQuery.failureCount > 0 && !channels;
  const runtimeLoading = !runtimeUnavailable && pluginQuery.isLoading && !channels;
  const channelEntries = (['default', 'audit'] as const)
    .map((channelName) => {
      const channel = channels?.[channelName];
      return channel ? { channelName, channel } : null;
    })
    .filter(Boolean) as Array<{
      channelName: 'default' | 'audit';
      channel: NonNullable<NonNullable<typeof channels>['default']>;
    }>;
  const totalDestinations = channelEntries.reduce((sum, entry) => (
    sum + entry.channel.remote.summary.totalDestinations
  ), 0);
  const localOutputsEnabled = channelEntries.filter((entry) => entry.channel.local.enabled).length;
  const nonHealthyChannels = channelEntries.filter((entry) => (
    entry.channel.remote.summary.overallHealth !== 'healthy'
  ));
  const primaryHealth = nonHealthyChannels[0]?.channel.remote.summary.overallHealth ?? 'healthy';
  const defaultChannel = channels?.default;
  const auditChannel = channels?.audit;
  const comparisonSections: ChannelComparisonSection[] = !defaultChannel || !auditChannel ? [] : [
    {
      title: 'Overview',
      rows: [
        {
          label: 'Status',
          defaultValue: <HealthBadge value={defaultChannel.remote.summary.overallHealth} />,
          auditValue: <HealthBadge value={auditChannel.remote.summary.overallHealth} />,
        },
        {
          label: 'Level',
          defaultValue: defaultChannel.level,
          auditValue: auditChannel.level,
        },
        {
          label: 'Local mode',
          defaultValue: defaultChannel.local.enabled ? defaultChannel.local.mode : 'disabled',
          auditValue: auditChannel.local.enabled ? auditChannel.local.mode : 'disabled',
        },
        {
          label: 'Destinations',
          defaultValue: `${formatNumber(defaultChannel.remote.summary.totalDestinations)} configured`,
          auditValue: `${formatNumber(auditChannel.remote.summary.totalDestinations)} configured`,
        },
      ],
    },
    {
      title: 'Sampling',
      rows: [
        {
          label: 'Success rate',
          defaultValue: `${defaultChannel.sampling.policy.successRate}%`,
          auditValue: `${auditChannel.sampling.policy.successRate}%`,
        },
        {
          label: 'Error rate',
          defaultValue: `${defaultChannel.sampling.policy.errorRate}%`,
          auditValue: `${auditChannel.sampling.policy.errorRate}%`,
        },
        {
          label: 'Slow rate',
          defaultValue: `${defaultChannel.sampling.policy.slowRequests.rate}%`,
          auditValue: `${auditChannel.sampling.policy.slowRequests.rate}%`,
        },
        {
          label: 'Slow threshold',
          defaultValue: `${defaultChannel.sampling.policy.slowRequests.thresholdMs / 1000} s`,
          auditValue: `${auditChannel.sampling.policy.slowRequests.thresholdMs / 1000} s`,
        },
      ],
    },
    {
      title: 'Privacy',
      rows: [
        {
          label: 'Redaction profile',
          defaultValue: defaultChannel.privacy.redaction.template ?? defaultChannel.privacy.redaction.profile ?? '-',
          auditValue: auditChannel.privacy.redaction.template ?? auditChannel.privacy.redaction.profile ?? '-',
        },
        {
          label: 'Masking profile',
          defaultValue: defaultChannel.privacy.masking.template ?? (defaultChannel.privacy.masking.enabled ? 'inline masking' : 'disabled'),
          auditValue: auditChannel.privacy.masking.template ?? (auditChannel.privacy.masking.enabled ? 'inline masking' : 'disabled'),
        },
        {
          label: 'Header rules',
          defaultValue: formatNumber(defaultChannel.privacy.redaction.headers.length),
          auditValue: formatNumber(auditChannel.privacy.redaction.headers.length),
        },
        {
          label: 'Body field rules',
          defaultValue: formatNumber(defaultChannel.privacy.redaction.bodyFields.length),
          auditValue: formatNumber(auditChannel.privacy.redaction.bodyFields.length),
        },
      ],
    },
    {
      title: 'Remote mix',
      rows: [
        {
          label: 'HTTP destinations',
          defaultValue: formatNumber(defaultChannel.remote.http.destinations.length),
          auditValue: formatNumber(auditChannel.remote.http.destinations.length),
        },
        {
          label: 'OTLP destinations',
          defaultValue: formatNumber(defaultChannel.remote.otlp.destinations.length),
          auditValue: formatNumber(auditChannel.remote.otlp.destinations.length),
        },
        {
          label: 'Sink groups',
          defaultValue: formatNumber(defaultChannel.remote.sinks.length),
          auditValue: formatNumber(auditChannel.remote.sinks.length),
        },
        {
          label: 'Degraded destinations',
          defaultValue: formatNumber(defaultChannel.remote.summary.degradedDestinations),
          auditValue: formatNumber(auditChannel.remote.summary.degradedDestinations),
        },
      ],
    },
  ];

  return (
    <div className="page-stack runtime-analytics-page">
      <PageHeader
        eyebrow="Runtime Policy"
        title="Channels"
        description={(
          <p>
            Default and audit channels share the same runtime core, but their capture, sampling, privacy,
            and remote-delivery posture can diverge. This view keeps both explicit.
          </p>
        )}
      />

      {!channels ? (
        <>
          <EmptyState
            actions={runtimeUnavailable ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading channels</Button> : undefined}
            title={runtimeLoading ? 'Loading channel runtime.' : 'Channel runtime unavailable.'}
            message={runtimeLoading
              ? 'Gathering sampling, privacy, and destination posture for both logging channels.'
              : 'PlugCore could not load live channel posture. Check the admin API and retry.'}
            tone={runtimeLoading ? 'loading' : 'error'}
          />
        </>
      ) : (
        <>
          <Card
            className="runtime-workspace-card runtime-comparison-card runtime-primary-workspace"
            title="Channel comparison"
            subtitle="Default and audit share one scannable matrix so policy, privacy, and delivery posture stay readable at a glance."
          >
            <div className="runtime-compare-shell">
              <div className="runtime-compare-header">
                <div className="runtime-compare-spacer" />
                <div className="runtime-compare-column-header">
                  <p className="eyebrow">Primary</p>
                  <h3>Default channel</h3>
                  <div className="runtime-pill-row">
                    <Badge tone="info">{defaultChannel?.preset}</Badge>
                    <Badge tone="default">{defaultChannel?.schemaProfile}</Badge>
                    <HealthBadge value={defaultChannel?.remote.summary.overallHealth} />
                  </div>
                </div>
                <div className="runtime-compare-column-header">
                  <p className="eyebrow">Audit</p>
                  <h3>Audit channel</h3>
                  <div className="runtime-pill-row">
                    <Badge tone="info">{auditChannel?.preset}</Badge>
                    <Badge tone="default">{auditChannel?.schemaProfile}</Badge>
                    <HealthBadge value={auditChannel?.remote.summary.overallHealth} />
                  </div>
                </div>
              </div>

              {comparisonSections.map((section) => (
                <section key={section.title} className="runtime-compare-group">
                  <div className="runtime-compare-group-title">{section.title}</div>
                  {section.rows.map((row) => (
                    <div key={`${section.title}-${row.label}`} className="runtime-compare-row">
                      <div className="runtime-compare-label">
                        <span>{row.label}</span>
                      </div>
                      <div className="runtime-compare-value">{renderComparisonCell(row.defaultValue)}</div>
                      <div className="runtime-compare-value">{renderComparisonCell(row.auditValue)}</div>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </Card>

          <MetricGrid className="runtime-summary-grid">
            <MetricCard
              className="runtime-summary-card"
              label="Channels In View"
              value={formatNumber(channelEntries.length)}
              detail={`${formatNumber(localOutputsEnabled)} local output path${localOutputsEnabled === 1 ? '' : 's'} enabled`}
            />
            <MetricCard
              className="runtime-summary-card"
              label="Remote Destinations"
              value={formatNumber(totalDestinations)}
              detail="HTTP, OTLP, and sink-backed delivery targets across both channels"
            />
            <MetricCard
              className="runtime-summary-card"
              label="Highest Pressure"
              value={<HealthBadge value={primaryHealth} />}
              detail={nonHealthyChannels.length > 0
                ? `${formatNumber(nonHealthyChannels.length)} channel${nonHealthyChannels.length === 1 ? '' : 's'} need attention`
                : 'Both channels are currently reporting healthy runtime posture'}
            />
          </MetricGrid>
        </>
      )}
    </div>
  );
}
