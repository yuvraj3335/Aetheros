import type { ReactNode } from 'react';
import { useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { OperationsPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  HealthBadge,
  MetricCard,
  MetricGrid,
  PageHeader,
  PressureBadge,
} from '../components/ui.js';
import { formatNumber } from '../lib/format.js';
import {
  BODY_TEXT_CLASS,
  INLINE_BADGE_ROW_CLASS,
  INLINE_TABLE_CLASS,
  SECTION_TITLE_CLASS,
  SURFACE_CARD_CLASS,
  SURFACE_COPY_CLASS,
  SURFACE_PANEL_CLASS,
  SURFACE_SECTION_CLASS,
  SURFACE_SECTION_HEADER_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';

type ChannelsRuntime = NonNullable<NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime']>['channels'];
type ChannelRuntime = NonNullable<ChannelsRuntime['default']>;

interface ComparisonRow {
  key: string;
  category: string;
  label: string;
  detail: string;
  defaultCell: ReactNode;
  auditCell: ReactNode;
}

function ComparisonValue({
  primary,
  secondary,
  badges,
}: {
  primary: ReactNode;
  secondary?: ReactNode;
  badges?: ReactNode;
}): JSX.Element {
  return (
    <div className="grid min-w-0 gap-2">
      {badges ? <div className={INLINE_BADGE_ROW_CLASS}>{badges}</div> : null}
      <span className={TABLE_PRIMARY_CLASS}>{primary}</span>
      {secondary ? <span className={TABLE_SUBTLE_CLASS}>{secondary}</span> : null}
    </div>
  );
}

function buildComparisonRows(defaultChannel: ChannelRuntime, auditChannel: ChannelRuntime): ComparisonRow[] {
  return [
    {
      key: 'delivery-health',
      category: 'Runtime',
      label: 'Delivery health',
      detail: 'Overall runtime health, pressure, and degraded destination count.',
      defaultCell: (
        <ComparisonValue
          badges={(
            <>
              <HealthBadge value={defaultChannel.remote.summary.overallHealth} />
              <PressureBadge pressure={defaultChannel.remote.summary.pressure} />
            </>
          )}
          primary={`${formatNumber(defaultChannel.remote.summary.degradedDestinations)} degraded destination(s)`}
          secondary={`${formatNumber(defaultChannel.remote.summary.totalDestinations)} remote destination(s) in view`}
        />
      ),
      auditCell: (
        <ComparisonValue
          badges={(
            <>
              <HealthBadge value={auditChannel.remote.summary.overallHealth} />
              <PressureBadge pressure={auditChannel.remote.summary.pressure} />
            </>
          )}
          primary={`${formatNumber(auditChannel.remote.summary.degradedDestinations)} degraded destination(s)`}
          secondary={`${formatNumber(auditChannel.remote.summary.totalDestinations)} remote destination(s) in view`}
        />
      ),
    },
    {
      key: 'channel-mode',
      category: 'Capture',
      label: 'Channel mode',
      detail: 'Whether the channel is enabled and how it writes locally before remote delivery.',
      defaultCell: (
        <ComparisonValue
          badges={(
            <>
              <Badge tone={defaultChannel.enabled ? 'success' : 'default'}>{defaultChannel.enabled ? 'enabled' : 'disabled'}</Badge>
              <Badge tone={defaultChannel.local.enabled ? 'info' : 'default'}>
                {defaultChannel.local.enabled ? 'local write active' : 'local write off'}
              </Badge>
            </>
          )}
          primary={defaultChannel.local.enabled ? defaultChannel.local.mode : 'No local output'}
          secondary={`${formatNumber(defaultChannel.sampling.counters.totalRequests)} observed request(s)`}
        />
      ),
      auditCell: (
        <ComparisonValue
          badges={(
            <>
              <Badge tone={auditChannel.enabled ? 'success' : 'default'}>{auditChannel.enabled ? 'enabled' : 'disabled'}</Badge>
              <Badge tone={auditChannel.local.enabled ? 'info' : 'default'}>
                {auditChannel.local.enabled ? 'local write active' : 'local write off'}
              </Badge>
            </>
          )}
          primary={auditChannel.local.enabled ? auditChannel.local.mode : 'No local output'}
          secondary={`${formatNumber(auditChannel.sampling.counters.totalRequests)} observed request(s)`}
        />
      ),
    },
    {
      key: 'sampling-volume',
      category: 'Sampling',
      label: 'Sampling volume',
      detail: 'Sampled responses versus observed requests and total policy drops.',
      defaultCell: (
        <ComparisonValue
          primary={`${formatNumber(defaultChannel.sampling.counters.sampledResponses)} / ${formatNumber(defaultChannel.sampling.counters.totalRequests)} sampled`}
          secondary={`${formatNumber(
            defaultChannel.sampling.counters.droppedBySuccessRate
              + defaultChannel.sampling.counters.droppedByErrorRate
              + defaultChannel.sampling.counters.droppedBySlowRate,
          )} dropped by policy`}
        />
      ),
      auditCell: (
        <ComparisonValue
          primary={`${formatNumber(auditChannel.sampling.counters.sampledResponses)} / ${formatNumber(auditChannel.sampling.counters.totalRequests)} sampled`}
          secondary={`${formatNumber(
            auditChannel.sampling.counters.droppedBySuccessRate
              + auditChannel.sampling.counters.droppedByErrorRate
              + auditChannel.sampling.counters.droppedBySlowRate,
          )} dropped by policy`}
        />
      ),
    },
    {
      key: 'sampling-policy',
      category: 'Sampling',
      label: 'Sampling policy',
      detail: 'Success, error, and slow-request capture rates plus slow threshold.',
      defaultCell: (
        <ComparisonValue
          primary={`Success ${defaultChannel.sampling.policy.successRate}% · Error ${defaultChannel.sampling.policy.errorRate}%`}
          secondary={`Slow ${defaultChannel.sampling.policy.slowRequests.rate}% at ${Math.round(defaultChannel.sampling.policy.slowRequests.thresholdMs / 1000)} s`}
        />
      ),
      auditCell: (
        <ComparisonValue
          primary={`Success ${auditChannel.sampling.policy.successRate}% · Error ${auditChannel.sampling.policy.errorRate}%`}
          secondary={`Slow ${auditChannel.sampling.policy.slowRequests.rate}% at ${Math.round(auditChannel.sampling.policy.slowRequests.thresholdMs / 1000)} s`}
        />
      ),
    },
    {
      key: 'privacy',
      category: 'Privacy',
      label: 'Privacy posture',
      detail: 'Redaction and masking templates plus rule counts.',
      defaultCell: (
        <ComparisonValue
          badges={(
            <>
              <Badge tone="default">{defaultChannel.privacy.redaction.template ?? defaultChannel.privacy.redaction.profile ?? 'redaction n/a'}</Badge>
              <Badge tone="info">
                {defaultChannel.privacy.masking.template ?? (defaultChannel.privacy.masking.enabled ? 'inline masking' : 'masking disabled')}
              </Badge>
            </>
          )}
          primary={`${formatNumber(defaultChannel.privacy.redaction.headers.length)} header rule(s)`}
          secondary={`${formatNumber(defaultChannel.privacy.redaction.bodyFields.length)} body-field rule(s)`}
        />
      ),
      auditCell: (
        <ComparisonValue
          badges={(
            <>
              <Badge tone="default">{auditChannel.privacy.redaction.template ?? auditChannel.privacy.redaction.profile ?? 'redaction n/a'}</Badge>
              <Badge tone="info">
                {auditChannel.privacy.masking.template ?? (auditChannel.privacy.masking.enabled ? 'inline masking' : 'masking disabled')}
              </Badge>
            </>
          )}
          primary={`${formatNumber(auditChannel.privacy.redaction.headers.length)} header rule(s)`}
          secondary={`${formatNumber(auditChannel.privacy.redaction.bodyFields.length)} body-field rule(s)`}
        />
      ),
    },
    {
      key: 'enrichment',
      category: 'Enrichment',
      label: 'Enrichment & processors',
      detail: 'Profiles, processor templates, and static-field count at runtime.',
      defaultCell: (
        <ComparisonValue
          primary={`${formatNumber(defaultChannel.processors.length)} processor(s)`}
          secondary={`${formatNumber(defaultChannel.enrichment.profiles.length)} profile(s) · ${formatNumber(Object.keys(defaultChannel.enrichment.staticFields).length)} static field(s)`}
        />
      ),
      auditCell: (
        <ComparisonValue
          primary={`${formatNumber(auditChannel.processors.length)} processor(s)`}
          secondary={`${formatNumber(auditChannel.enrichment.profiles.length)} profile(s) · ${formatNumber(Object.keys(auditChannel.enrichment.staticFields).length)} static field(s)`}
        />
      ),
    },
    {
      key: 'local-outputs',
      category: 'Delivery',
      label: 'Local outputs',
      detail: 'Whether the channel still writes locally and in which mode.',
      defaultCell: (
        <ComparisonValue
          badges={<Badge tone={defaultChannel.local.enabled ? 'success' : 'default'}>{defaultChannel.local.enabled ? 'enabled' : 'disabled'}</Badge>}
          primary={defaultChannel.local.enabled ? defaultChannel.local.mode : 'No local output'}
        />
      ),
      auditCell: (
        <ComparisonValue
          badges={<Badge tone={auditChannel.local.enabled ? 'success' : 'default'}>{auditChannel.local.enabled ? 'enabled' : 'disabled'}</Badge>}
          primary={auditChannel.local.enabled ? auditChannel.local.mode : 'No local output'}
        />
      ),
    },
    {
      key: 'remote-mix',
      category: 'Delivery',
      label: 'Remote mix',
      detail: 'HTTP, OTLP, sink, and degraded destination counts per channel.',
      defaultCell: (
        <ComparisonValue
          primary={`${formatNumber(defaultChannel.remote.summary.totalDestinations)} destination(s)`}
          secondary={`${formatNumber(defaultChannel.remote.http.destinations.length)} HTTP · ${formatNumber(defaultChannel.remote.otlp.destinations.length)} OTLP · ${formatNumber(defaultChannel.remote.sinks.length)} sink group(s)`}
        />
      ),
      auditCell: (
        <ComparisonValue
          primary={`${formatNumber(auditChannel.remote.summary.totalDestinations)} destination(s)`}
          secondary={`${formatNumber(auditChannel.remote.http.destinations.length)} HTTP · ${formatNumber(auditChannel.remote.otlp.destinations.length)} OTLP · ${formatNumber(auditChannel.remote.sinks.length)} sink group(s)`}
        />
      ),
    },
    {
      key: 'delivery-policy',
      category: 'Delivery',
      label: 'Queue & spillover',
      detail: 'Queue size, batch posture, retry budget, and spillover availability.',
      defaultCell: (
        <ComparisonValue
          primary={`Queue ${formatNumber(defaultChannel.delivery.queue.maxItems)} · Batch ${formatNumber(defaultChannel.delivery.batch.maxItems)}`}
          secondary={`Retry ${formatNumber(defaultChannel.delivery.retry.maxAttempts)} · Spillover ${defaultChannel.delivery.spillover.enabled ? 'enabled' : 'disabled'}`}
        />
      ),
      auditCell: (
        <ComparisonValue
          primary={`Queue ${formatNumber(auditChannel.delivery.queue.maxItems)} · Batch ${formatNumber(auditChannel.delivery.batch.maxItems)}`}
          secondary={`Retry ${formatNumber(auditChannel.delivery.retry.maxAttempts)} · Spillover ${auditChannel.delivery.spillover.enabled ? 'enabled' : 'disabled'}`}
        />
      ),
    },
  ];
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
      channel: ChannelRuntime;
    }>;
  const totalDestinations = channelEntries.reduce((sum, entry) => (
    sum + entry.channel.remote.summary.totalDestinations
  ), 0);
  const totalSampledResponses = channelEntries.reduce((sum, entry) => (
    sum + entry.channel.sampling.counters.sampledResponses
  ), 0);
  const totalObservedRequests = channelEntries.reduce((sum, entry) => (
    sum + entry.channel.sampling.counters.totalRequests
  ), 0);
  const nonHealthyChannels = channelEntries.filter((entry) => (
    entry.channel.remote.summary.overallHealth !== 'healthy'
  ));
  const defaultChannel = channels?.default;
  const auditChannel = channels?.audit;
  const comparisonRows = defaultChannel && auditChannel
    ? buildComparisonRows(defaultChannel, auditChannel)
    : [];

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
        <MetricGrid className="gap-x-4 gap-y-2 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Default posture"
            value={(
              <div className="flex flex-wrap items-center gap-2">
                <HealthBadge value={defaultChannel?.remote.summary.overallHealth} />
                <PressureBadge pressure={defaultChannel?.remote.summary.pressure} />
              </div>
            )}
            detail={defaultChannel
              ? `${formatNumber(defaultChannel.remote.summary.totalDestinations)} remote destination(s) · ${formatNumber(defaultChannel.sampling.counters.sampledResponses)} sampled response(s)`
              : 'Default channel unavailable'}
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Audit posture"
            value={(
              <div className="flex flex-wrap items-center gap-2">
                <HealthBadge value={auditChannel?.remote.summary.overallHealth} />
                <PressureBadge pressure={auditChannel?.remote.summary.pressure} />
              </div>
            )}
            detail={auditChannel
              ? `${formatNumber(auditChannel.remote.summary.totalDestinations)} remote destination(s) · ${formatNumber(auditChannel.sampling.counters.sampledResponses)} sampled response(s)`
              : 'Audit channel unavailable'}
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Remote destinations"
            value={formatNumber(totalDestinations)}
            detail="HTTP, OTLP, and sink-backed targets across both channels"
          />
          <MetricCard
            className="border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4"
            label="Sampled responses"
            value={formatNumber(totalSampledResponses)}
            detail={`${formatNumber(totalObservedRequests)} observed request(s) across default and audit`}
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
          className={SURFACE_CARD_CLASS}
          title="Channel comparison"
          subtitle="Default and audit now share one row-first comparison surface, so policy differences scan like runtime truth instead of mirrored config slabs."
        >
          <section className={SURFACE_PANEL_CLASS}>
            <section className={SURFACE_SECTION_CLASS}>
              <div className={SURFACE_SECTION_HEADER_CLASS}>
                <div className={SURFACE_COPY_CLASS}>
                  <h3 className={SECTION_TITLE_CLASS}>Shared runtime spine</h3>
                  <p className={BODY_TEXT_CLASS}>
                    Every row compares the same signal across both channels, so capture, privacy, and delivery
                    posture stay in one scan path instead of two competing columns.
                  </p>
                </div>
                <div className={INLINE_BADGE_ROW_CLASS}>
                  <Badge tone="default">Default vs audit</Badge>
                  <Badge tone={nonHealthyChannels.length > 0 ? 'warning' : 'success'}>
                    {nonHealthyChannels.length > 0
                      ? `${formatNumber(nonHealthyChannels.length)} need attention`
                      : 'Both channels healthy'}
                  </Badge>
                </div>
              </div>
              <DataTable
                className={INLINE_TABLE_CLASS}
                columns={[
                  {
                    key: 'signal',
                    header: 'Signal',
                    className: 'align-top',
                    render: (row) => (
                      <div className="grid min-w-0 gap-2">
                        <div className="grid gap-1">
                          <span className={TABLE_PRIMARY_CLASS}>{row.label}</span>
                          <span className={TABLE_SUBTLE_CLASS}>{row.category}</span>
                        </div>
                        <p className={BODY_TEXT_CLASS}>{row.detail}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'default',
                    header: 'Default',
                    className: 'align-top',
                    render: (row) => row.defaultCell,
                  },
                  {
                    key: 'audit',
                    header: 'Audit',
                    className: 'align-top',
                    render: (row) => row.auditCell,
                  },
                ]}
                rows={comparisonRows}
              />
            </section>
          </section>
        </Card>
      )}
    />
  );
}
