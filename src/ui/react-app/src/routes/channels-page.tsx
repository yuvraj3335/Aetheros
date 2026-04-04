import type { ReactNode } from 'react';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { OperationsPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  HealthBadge,
  KeyValueList,
  MetricCard,
  MetricGrid,
  PageHeader,
  PressureBadge,
} from '../components/ui.js';
import { formatNumber } from '../lib/format.js';

interface ChannelPanelFact {
  label: string;
  value: ReactNode;
}

interface ChannelPanelSection {
  title: string;
  facts: ChannelPanelFact[];
}

function buildChannelSections(channel: NonNullable<NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime']>['channels']['default']): ChannelPanelSection[] {
  return [
    {
      title: 'Overview',
      facts: [
        { label: 'Status', value: <HealthBadge value={channel.remote.summary.overallHealth} /> },
        { label: 'Pressure', value: <PressureBadge pressure={channel.remote.summary.pressure} /> },
        { label: 'Level', value: channel.level },
        { label: 'Local mode', value: channel.local.enabled ? channel.local.mode : 'disabled' },
        { label: 'Destinations', value: `${formatNumber(channel.remote.summary.totalDestinations)} configured` },
      ],
    },
    {
      title: 'Sampling',
      facts: [
        { label: 'Success rate', value: `${channel.sampling.policy.successRate}%` },
        { label: 'Error rate', value: `${channel.sampling.policy.errorRate}%` },
        { label: 'Slow rate', value: `${channel.sampling.policy.slowRequests.rate}%` },
        { label: 'Slow threshold', value: `${channel.sampling.policy.slowRequests.thresholdMs / 1000} s` },
      ],
    },
    {
      title: 'Privacy',
      facts: [
        { label: 'Redaction profile', value: channel.privacy.redaction.template ?? channel.privacy.redaction.profile ?? '-' },
        {
          label: 'Masking profile',
          value: channel.privacy.masking.template ?? (channel.privacy.masking.enabled ? 'inline masking' : 'disabled'),
        },
        { label: 'Header rules', value: formatNumber(channel.privacy.redaction.headers.length) },
        { label: 'Body field rules', value: formatNumber(channel.privacy.redaction.bodyFields.length) },
      ],
    },
    {
      title: 'Remote mix',
      facts: [
        { label: 'HTTP destinations', value: formatNumber(channel.remote.http.destinations.length) },
        { label: 'OTLP destinations', value: formatNumber(channel.remote.otlp.destinations.length) },
        { label: 'Sink groups', value: formatNumber(channel.remote.sinks.length) },
        { label: 'Degraded destinations', value: formatNumber(channel.remote.summary.degradedDestinations) },
      ],
    },
  ];
}

function ChannelPanel({
  eyebrow,
  title,
  description,
  channel,
}: {
  eyebrow: string;
  title: string;
  description: string;
  channel: NonNullable<NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime']>['channels']['default'];
}): JSX.Element {
  const sections = buildChannelSections(channel);

  return (
    <article className="runtime-surface-panel channel-surface-panel">
      <header className="runtime-surface-header">
        <div className="runtime-surface-copy">
          <p className="eyebrow">{eyebrow}</p>
          <h3>{title}</h3>
          <p className="runtime-summary-note">{description}</p>
        </div>
        <div className="runtime-pill-row">
          <Badge tone="info">{channel.preset}</Badge>
          <Badge tone="default">{channel.schemaProfile}</Badge>
          <HealthBadge value={channel.remote.summary.overallHealth} />
          <PressureBadge pressure={channel.remote.summary.pressure} />
        </div>
      </header>

      <div className="channel-surface-section-list">
        {sections.map((section) => (
          <section key={section.title} className="runtime-surface-section">
            <div className="runtime-surface-section-head">
              <h4>{section.title}</h4>
            </div>
            <KeyValueList entries={section.facts.map((fact) => ({ label: fact.label, value: fact.value }))} />
          </section>
        ))}
      </div>
    </article>
  );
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

  return (
    <OperationsPageTemplate
      className="runtime-analytics-page"
      header={(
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
      )}
      lead={channels ? (
        <MetricGrid className="runtime-ops-strip">
          <MetricCard
            className="runtime-ops-strip-card"
            label="Channels In View"
            value={formatNumber(channelEntries.length)}
            detail="Default and audit stay visible even when one is idle or disabled"
          />
          <MetricCard
            className="runtime-ops-strip-card"
            label="Remote Destinations"
            value={formatNumber(totalDestinations)}
            detail="HTTP, OTLP, and sink-backed targets across both channels"
          />
          <MetricCard
            className="runtime-ops-strip-card"
            label="Local Outputs"
            value={formatNumber(localOutputsEnabled)}
            detail="Channels still writing to stdout or file-backed local outputs"
          />
          <MetricCard
            className="runtime-ops-strip-card"
            label="Needs Attention"
            value={<HealthBadge value={primaryHealth} />}
            detail={nonHealthyChannels.length > 0
              ? `${formatNumber(nonHealthyChannels.length)} channel${nonHealthyChannels.length === 1 ? '' : 's'} need attention`
              : 'Both channels are currently reporting healthy runtime posture'}
          />
        </MetricGrid>
      ) : undefined}
      workspace={!channels ? (
        <EmptyState
          actions={runtimeUnavailable ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading channels</Button> : undefined}
          title={runtimeLoading ? 'Loading channel runtime.' : 'Channel runtime unavailable.'}
          message={runtimeLoading
            ? 'Gathering sampling, privacy, and destination posture for both logging channels.'
            : 'PlugCore could not load live channel posture. Check the admin API and retry.'}
          tone={runtimeLoading ? 'loading' : 'error'}
        />
      ) : (
        <Card
          className="runtime-workspace-card runtime-comparison-card runtime-primary-workspace"
          title="Channel posture"
          subtitle="Each channel now reads as one dense operating panel, so delivery policy and privacy posture stay comparable without a sprawling comparison grid."
        >
          <div className="runtime-ops-shell channels-surface-grid">
            {defaultChannel ? (
              <ChannelPanel
                eyebrow="Primary"
                title="Default channel"
                description="Primary request and response delivery posture, including the sampling and privacy rules most operators tune first."
                channel={defaultChannel}
              />
            ) : null}
            {auditChannel ? (
              <ChannelPanel
                eyebrow="Audit"
                title="Audit channel"
                description="Audit delivery posture stays explicit even when the channel is dormant, so review and rollout decisions stay readable."
                channel={auditChannel}
              />
            ) : null}
          </div>
        </Card>
      )}
    />
  );
}
