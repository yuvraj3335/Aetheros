import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { Badge, Button, Card, EmptyState, HealthBadge, KeyFacts, MetricCard, MetricGrid, PageHeader } from '../components/ui.js';
import { formatNumber } from '../lib/format.js';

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
            title={runtimeLoading ? 'Loading channel runtime.' : 'Channel runtime unavailable.'}
            message={runtimeLoading
              ? 'Gathering sampling, privacy, and destination posture for both logging channels.'
              : 'PlugCore could not load live channel posture. Check the admin API and retry.'}
          />
          {runtimeUnavailable ? (
            <div className="button-row">
              <Button onClick={() => void pluginQuery.refetch()}>Retry loading channels</Button>
            </div>
          ) : null}
        </>
      ) : (
        <>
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

          <div className="runtime-channel-grid">
            {channelEntries.map(({ channelName, channel }) => (
              <Card
                key={channelName}
                className="runtime-surface-card runtime-channel-card"
                title={channelName === 'default' ? 'Default channel' : 'Audit channel'}
                subtitle={channelName === 'default'
                  ? 'Primary request/response logging path.'
                  : 'Compliance and high-signal audit channel.'}
              >
                <div className="runtime-channel-overview">
                  <div className="runtime-pill-row">
                    <Badge tone="info">{channel.preset}</Badge>
                    <Badge tone="default">{channel.schemaProfile}</Badge>
                    <HealthBadge value={channel.remote.summary.overallHealth} />
                  </div>
                  <p className="runtime-summary-note">
                    {channelName === 'audit' && !channel.enabled
                      ? 'Audit delivery targets stay visible here even while the audit channel is disabled, so operators can understand the dormant policy and destination mix.'
                      : 'Capture, privacy, and delivery posture stay grouped here so operators can verify the runtime policy without cross-referencing multiple routes.'}
                  </p>
                </div>

                <MetricGrid className="runtime-detail-metric-grid">
                  <MetricCard
                    className="runtime-detail-metric"
                    label="Level"
                    value={channel.level}
                    detail="Effective channel log level"
                  />
                  <MetricCard
                    className="runtime-detail-metric"
                    label="Local Mode"
                    value={channel.local.enabled ? channel.local.mode : 'disabled'}
                    detail="How local emission is wired at runtime"
                  />
                  <MetricCard
                    className="runtime-detail-metric"
                    label="Destinations"
                    value={formatNumber(channel.remote.summary.totalDestinations)}
                    detail={`${formatNumber(channel.remote.summary.degradedDestinations)} degraded`}
                  />
                </MetricGrid>

                <div className="runtime-detail-grid">
                  <div className="runtime-detail-panel">
                    <h3 className="subsection-heading">Sampling</h3>
                    <KeyFacts
                      facts={[
                        { label: 'Success rate', value: channel.sampling.policy.successRate, kind: 'percent' },
                        { label: 'Error rate', value: channel.sampling.policy.errorRate, kind: 'percent' },
                        { label: 'Slow rate', value: channel.sampling.policy.slowRequests.rate, kind: 'percent' },
                        { label: 'Slow threshold', value: channel.sampling.policy.slowRequests.thresholdMs, kind: 'duration' },
                      ]}
                    />
                  </div>
                  <div className="runtime-detail-panel">
                    <h3 className="subsection-heading">Privacy</h3>
                    <KeyFacts
                      facts={[
                        { label: 'Redaction profile', value: channel.privacy.redaction.template ?? channel.privacy.redaction.profile ?? '-' },
                        { label: 'Masking profile', value: channel.privacy.masking.template ?? (channel.privacy.masking.enabled ? 'inline masking' : 'disabled') },
                        { label: 'Header rules', value: channel.privacy.redaction.headers.length, kind: 'number' },
                        { label: 'Body field rules', value: channel.privacy.redaction.bodyFields.length, kind: 'number' },
                      ]}
                    />
                  </div>
                  <div className="runtime-detail-panel">
                    <h3 className="subsection-heading">Remote Mix</h3>
                    <KeyFacts
                      facts={[
                        { label: 'HTTP destinations', value: channel.remote.http.destinations.length, kind: 'number' },
                        { label: 'OTLP destinations', value: channel.remote.otlp.destinations.length, kind: 'number' },
                        { label: 'Sink groups', value: channel.remote.sinks.length, kind: 'number' },
                        { label: 'Overall health', value: channel.remote.summary.overallHealth },
                      ]}
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
