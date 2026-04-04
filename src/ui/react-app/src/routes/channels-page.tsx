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
import { BODY_TEXT_CLASS, EYEBROW_CLASS, SECTION_TITLE_CLASS } from '../lib/ui-classnames.js';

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
    <article className="grid min-w-0 gap-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid min-w-0 gap-2">
          <p className={EYEBROW_CLASS}>{eyebrow}</p>
          <h3 className={SECTION_TITLE_CLASS}>{title}</h3>
          <p className={BODY_TEXT_CLASS}>{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info">{channel.preset}</Badge>
          <Badge tone="default">{channel.schemaProfile}</Badge>
          <HealthBadge value={channel.remote.summary.overallHealth} />
          <PressureBadge pressure={channel.remote.summary.pressure} />
        </div>
      </header>

      <div className="grid gap-4">
        {sections.map((section) => (
          <section key={section.title} className="grid gap-2 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <h4 className={SECTION_TITLE_CLASS}>{section.title}</h4>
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
      className="grid gap-6"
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
        <MetricGrid className="gap-x-4 gap-y-2 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Channels In View"
            value={formatNumber(channelEntries.length)}
            detail="Default and audit stay visible even when one is idle or disabled"
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Remote Destinations"
            value={formatNumber(totalDestinations)}
            detail="HTTP, OTLP, and sink-backed targets across both channels"
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Local Outputs"
            value={formatNumber(localOutputsEnabled)}
            detail="Channels still writing to stdout or file-backed local outputs"
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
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
          className="border-0 bg-transparent shadow-none [&_[data-slot=card-header]]:border-b-0 [&_[data-slot=card-header]]:px-[var(--route-content-inline)] [&_[data-slot=card-header]]:pb-4 [&_[data-slot=card-content]]:gap-4 [&_[data-slot=card-content]]:px-[var(--route-content-inline)] [&_[data-slot=card-content]]:pt-4"
          title="Channel posture"
          subtitle="Each channel now reads as one dense operating panel, so delivery policy and privacy posture stay comparable without a sprawling comparison grid."
        >
          <div className="grid items-start gap-4 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),var(--support-rail-max))]">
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
