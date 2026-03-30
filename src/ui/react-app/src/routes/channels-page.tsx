import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { Badge, Button, Card, EmptyState, HealthBadge, KeyFacts, PageHeader } from '../components/ui.js';

export function ChannelsPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const channels = pluginQuery.data?.runtime?.channels;
  const runtimeUnavailable = pluginQuery.failureCount > 0 && !channels;
  const runtimeLoading = !runtimeUnavailable && pluginQuery.isLoading && !channels;

  return (
    <div className="page-layout">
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
        <div className="card-grid">
          {(['default', 'audit'] as const).map((channelName) => {
            const channel = channels[channelName];
            if (!channel) {
              return null;
            }

            return (
              <Card
                key={channelName}
                title={channelName === 'default' ? 'Default channel' : 'Audit channel'}
                subtitle={channelName === 'default' ? 'Primary request/response logging path.' : 'Compliance and high-signal audit channel.'}
              >
                <div className="list-row-tags">
                  <Badge tone="info">{channel.preset}</Badge>
                  <Badge tone="default">{channel.schemaProfile}</Badge>
                  <HealthBadge value={channel.remote.summary.overallHealth} />
                </div>

                <KeyFacts
                  facts={[
                    { label: 'Level', value: channel.level },
                    { label: 'Local mode', value: channel.local.enabled ? channel.local.mode : 'disabled' },
                    { label: 'HTTP destinations', value: channel.remote.http.destinations.length, kind: 'number' },
                    { label: 'OTLP destinations', value: channel.remote.otlp.destinations.length, kind: 'number' },
                    { label: 'Sink groups', value: channel.remote.sinks.length, kind: 'number' },
                  ]}
                />

                <div className="split-columns">
                  <div>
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
                  <div>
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
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
