import { Children, cloneElement, isValidElement, type JSX, type ReactElement, type ReactNode, useMemo, useState } from 'react';
import type { LoggingPluginDetailResponse } from '../../../../shared/api-types.js';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { readApiErrorMessage } from '../lib/api.js';
import { cn, formatBytes, formatNumber, formatPercent } from '../lib/format.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseCommaList, parseJsonText } from '../lib/logging-config.js';
import { collectDestinationRecords, type DestinationRecord } from '../lib/runtime.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  BUTTON_ROW_CLASS,
  KEY_VALUE_STACK_CLASS,
  MONO_TEXT_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';
import {
  Button,
  ConfigViewer,
  DataTable,
  EmptyState,
  HealthBadge,
  Notice,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
} from '../components/ui.js';

type AddDestinationType = 'http' | 'otlp' | 'sinks';
type OutputConfig = NonNullable<LoggingPluginDetailResponse['config']['outputs']>;
type HttpOutputConfig = NonNullable<OutputConfig['http']>[number];
type OtlpOutputConfig = NonNullable<OutputConfig['otlp']>[number];
type SinkOutputConfig = NonNullable<OutputConfig['sinks']>[number];
type OutputRoutingConfig = HttpOutputConfig['routing'];
type OutputRoutingShape = NonNullable<OutputRoutingConfig>;
type OutputRoutingChannel = NonNullable<OutputRoutingShape['channels']>[number];
type OutputRoutingEvent = NonNullable<OutputRoutingShape['events']>[number];
type OutputRoutingLevel = NonNullable<OutputRoutingShape['levels']>[number];
type OutputRoutingOutcome = NonNullable<OutputRoutingShape['outcomes']>[number];

const OUTPUT_ROUTING_CHANNELS = ['http', 'audit'] as const satisfies readonly OutputRoutingChannel[];
const OUTPUT_ROUTING_EVENTS = ['http.request', 'http.response', 'http.error'] as const satisfies readonly OutputRoutingEvent[];
const OUTPUT_ROUTING_LEVELS = ['debug', 'info', 'warn', 'error'] as const satisfies readonly OutputRoutingLevel[];
const OUTPUT_ROUTING_OUTCOMES = ['received', 'success', 'failure'] as const satisfies readonly OutputRoutingOutcome[];

interface OutputRow {
  channel: 'default' | 'audit';
  kind: string;
  id: string;
  url: string;
  profile: string;
  health?: string;
  queueSize: number;
  queueUtilizationPct?: number;
  queuedBytes?: number;
  sent: number;
  dropped: number;
}

interface AddDestinationDraft {
  type: AddDestinationType;
  id: string;
  template: string;
  url: string;
  profile: string;
  authJson: string;
  routingChannels: string;
  routingEvents: string;
  routingLevels: string;
  routingOutcomes: string;
  otlpProtocol: string;
  otlpCompression: string;
  otlpResourceAttributes: string;
  otlpScopeName: string;
  otlpScopeVersion: string;
  sinkType: string;
  sinkProfile: string;
  sinkConfigJson: string;
  changeSummary: string;
}

function FormField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }): JSX.Element {
  const labeledChildren = Children.map(children, (child) => {
    if (!isValidElement(child)) {
      return child;
    }

    const props = child.props as { 'aria-label'?: string };
    if (props['aria-label']) {
      return child;
    }

    return cloneElement(child as ReactElement<Record<string, unknown>>, { 'aria-label': label });
  });

  return (
    <div className="grid gap-1.5">
      <span className="text-[0.8rem] font-[500] text-[var(--text)]">{label}</span>
      {hint ? <p className="m-0 -mt-0.5 text-[0.73rem] leading-snug text-[var(--text-muted)]">{hint}</p> : null}
      {labeledChildren}
    </div>
  );
}

function createInitialDraft(): AddDestinationDraft {
  return {
    type: 'http',
    id: '',
    template: '',
    url: '',
    profile: 'generic',
    authJson: '',
    routingChannels: '',
    routingEvents: '',
    routingLevels: '',
    routingOutcomes: '',
    otlpProtocol: 'http/json',
    otlpCompression: '',
    otlpResourceAttributes: '',
    otlpScopeName: '',
    otlpScopeVersion: '',
    sinkType: '',
    sinkProfile: '',
    sinkConfigJson: '',
    changeSummary: '',
  };
}

function getDestinationTypeLabel(type: AddDestinationType): string {
  return type === 'sinks' ? 'Sink' : type.toUpperCase();
}

function buildOutputRow(record: DestinationRecord): OutputRow {
  return {
    channel: record.channel,
    kind: record.transport === 'sinks'
      ? `Sink:${record.sinkType ?? 'configured'}`
      : record.transport.toUpperCase(),
    id: record.id,
    url: record.url ?? '-',
    profile: record.profile ?? record.template ?? 'Runtime-managed delivery',
    health: record.health,
    queueSize: record.queueSize ?? 0,
    queueUtilizationPct: record.queueUtilizationPct,
    queuedBytes: record.queuedBytes,
    sent: record.sentEvents ?? 0,
    dropped: record.droppedEvents ?? 0,
  };
}

function collectOutputs(plugin: LoggingPluginDetailResponse | undefined): OutputRow[] {
  return collectDestinationRecords(plugin?.runtime).map(buildOutputRow);
}

function parseAllowedRoutingValues<TValue extends string>(
  value: string,
  allowed: readonly TValue[],
): TValue[] | undefined {
  const parsed = parseCommaList(value);
  if (!parsed) {
    return undefined;
  }

  const allowedValues = new Set<string>(allowed);
  const filtered = parsed.filter((entry): entry is TValue => allowedValues.has(entry));
  return filtered.length > 0 ? filtered : undefined;
}

function buildOutputRouting(draft: AddDestinationDraft): OutputRoutingConfig | undefined {
  const routing: NonNullable<OutputRoutingConfig> = {};
  const channels = parseAllowedRoutingValues(draft.routingChannels, OUTPUT_ROUTING_CHANNELS);
  const events = parseAllowedRoutingValues(draft.routingEvents, OUTPUT_ROUTING_EVENTS);
  const levels = parseAllowedRoutingValues(draft.routingLevels, OUTPUT_ROUTING_LEVELS);
  const outcomes = parseAllowedRoutingValues(draft.routingOutcomes, OUTPUT_ROUTING_OUTCOMES);

  if (channels) {
    routing.channels = channels;
  }
  if (events) {
    routing.events = events;
  }
  if (levels) {
    routing.levels = levels;
  }
  if (outcomes) {
    routing.outcomes = outcomes;
  }

  return Object.keys(routing).length > 0 ? routing : undefined;
}

function isOtlpProtocol(value: string): value is NonNullable<OtlpOutputConfig['protocol']> {
  return value === 'http/json' || value === 'http/protobuf' || value === 'grpc';
}

function isCompressionFormat(value: string): value is NonNullable<OtlpOutputConfig['compression']> {
  return value === 'none' || value === 'gzip';
}

function buildDraftConfig(
  config: LoggingPluginDetailResponse['config'],
  draft: AddDestinationDraft,
): { nextConfig: LoggingPluginDetailResponse['config']; error?: string } {
  const nextConfig = cloneLoggingConfig(config);
  if (!nextConfig.outputs) {
    nextConfig.outputs = {};
  }

  const authResult = parseJsonText<HttpOutputConfig['auth']>(draft.authJson, 'Auth JSON');
  if (!authResult.ok) {
    return { nextConfig, error: authResult.error };
  }

  const sinkConfigResult = parseJsonText<SinkOutputConfig['config']>(draft.sinkConfigJson, 'Sink config JSON');
  if (!sinkConfigResult.ok) {
    return { nextConfig, error: sinkConfigResult.error };
  }

  const base = {
    id: draft.id.trim() || undefined,
    template: draft.template.trim() || undefined,
    routing: buildOutputRouting(draft),
  };
  const outputs = (nextConfig.outputs ??= {});

  if (draft.type === 'http') {
    const nextOutput: HttpOutputConfig = {
      ...base,
      auth: authResult.value,
      url: draft.url.trim() || undefined,
      profile: draft.profile.trim() || undefined,
    };

    outputs.http = [...(outputs.http ?? []), nextOutput];
  } else if (draft.type === 'otlp') {
    const resourceAttributesResult = parseJsonText<OtlpOutputConfig['resourceAttributes']>(
      draft.otlpResourceAttributes,
      'OTLP resource attributes JSON',
    );
    if (!resourceAttributesResult.ok) {
      return { nextConfig, error: resourceAttributesResult.error };
    }

    const otlpProtocol = draft.otlpProtocol.trim();
    const otlpCompression = draft.otlpCompression.trim();
    const nextOutput: OtlpOutputConfig = {
      ...base,
      auth: authResult.value,
      url: draft.url.trim() || undefined,
      protocol: isOtlpProtocol(otlpProtocol) ? otlpProtocol : undefined,
      compression: isCompressionFormat(otlpCompression) ? otlpCompression : undefined,
      resourceAttributes: resourceAttributesResult.value,
      scopeName: draft.otlpScopeName.trim() || undefined,
      scopeVersion: draft.otlpScopeVersion.trim() || undefined,
    };

    outputs.otlp = [...(outputs.otlp ?? []), nextOutput];
  } else {
    const nextOutput: SinkOutputConfig = {
      ...base,
      type: draft.sinkType.trim() || undefined,
      profile: draft.sinkProfile.trim() || undefined,
      config: sinkConfigResult.value,
    };

    outputs.sinks = [...(outputs.sinks ?? []), nextOutput];
  }

  return { nextConfig };
}

export function OutputsPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const { pushToast } = useOperatorUiState();
  const [draft, setDraft] = useState<AddDestinationDraft>(createInitialDraft());
  const [showForm, setShowForm] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const pluginData = pluginQuery.data;
  const currentConfig = pluginData?.config;
  const runtimeChannels = pluginData?.runtime?.channels;

  const outputs = useMemo(() => collectOutputs(pluginData), [pluginData]);
  const preview = useMemo(() => {
    if (!currentConfig) {
      return null;
    }

    return buildDraftConfig(currentConfig, draft);
  }, [currentConfig, draft]);
  const runtimeLoading = pluginQuery.isLoading && !runtimeChannels;
  const runtimeUnavailable = pluginQuery.isError && !runtimeChannels;
  const configLoading = pluginQuery.isLoading && !currentConfig;
  const configUnavailable = pluginQuery.isError && !currentConfig;
  const totalDestinations = outputs.length;
  const healthyDestinations = outputs.filter((output) => output.health === 'healthy').length;
  const destinationsNeedingAttention = outputs.filter((output) => output.health !== 'healthy').length;
  const channelsRepresented = new Set(outputs.map((output) => output.channel)).size;
  const draftTypeLabel = getDestinationTypeLabel(draft.type);
  const setDraftValue = <Key extends keyof AddDestinationDraft>(key: Key, value: AddDestinationDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const openDraft = (type?: AddDestinationType) => {
    setShowForm(true);
    setShowPreview(false);
    if (type) {
      setDraft((current) => ({ ...current, type }));
    }
  };
  const closeDraft = () => {
    setShowForm(false);
    setShowPreview(false);
  };

  const applyDraft = async () => {
    if (!pluginQuery.data?.config || !preview || preview.error) {
      pushToast(preview?.error ?? 'Fix the draft before applying it.', 'error');
      return;
    }

    const response = await applyMutation.mutateAsync({
      config: preview.nextConfig,
      actor: 'operator-ui',
      changeSummary: draft.changeSummary.trim() || 'Added remote destination from the Outputs page',
    });

    if (response.ok) {
      pushToast('Destination applied.', 'success');
      closeDraft();
      setDraft(createInitialDraft());
    } else {
      pushToast(readApiErrorMessage(response.body) ?? 'Failed to apply destination', 'error');
    }
  };
  const destinationStats = [
    {
      label: 'Destinations',
      value: formatNumber(totalDestinations),
      detail: 'Live HTTP, OTLP, and sink-backed runtime rows across both channels',
    },
    {
      label: 'Healthy now',
      value: formatNumber(healthyDestinations),
      detail: totalDestinations > 0
        ? 'Destinations currently reporting healthy runtime posture'
        : 'Add a destination to start building remote posture',
    },
    {
      label: 'Needs attention',
      value: formatNumber(destinationsNeedingAttention),
      detail: 'Rows currently degraded, retrying, paused, or otherwise non-healthy',
    },
    {
      label: 'Channels covered',
      value: formatNumber(channelsRepresented),
      detail: channelsRepresented > 0
        ? 'Default and audit stay visible in one runtime view'
        : 'No channel-specific delivery rows yet',
    },
  ];

  const notices = (
    <>
      {configLoading ? (
        <Notice tone="info">Loading the current logging config before building this destination draft.</Notice>
      ) : null}
      {configUnavailable ? (
        <Notice tone="danger">
          Aetheros could not load the current logging config. Retry before adding a destination so the preview stays accurate.
          <div className={BUTTON_ROW_CLASS}>
            <Button onClick={() => void pluginQuery.refetch()}>Retry loading config</Button>
          </div>
        </Notice>
      ) : null}
    </>
  );

  return (
    <OperationsPageTemplate
      header={(
        <PageHeader
          title="Destinations"
          subtitle="Remote outputs across HTTP, OTLP, and sinks."
        />
      )}
      notices={notices}
      workspace={(
        <div className="grid gap-0">

          {/* Toolbar row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-3">
              <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                Destinations
              </p>
              {outputs.length > 0 && (
                <span className="text-[0.82rem] text-[var(--text-muted)]">
                  {healthyDestinations} of {totalDestinations} healthy
                </span>
              )}
            </div>
            <Button tone="primary" onClick={() => openDraft('http')}>
              Add destination
            </Button>
          </div>

          {/* Stats strip — only show if outputs exist */}
          {outputs.length > 0 && (
            <dl className="flex flex-wrap gap-x-8 gap-y-2 border-b border-[var(--border-subtle)] py-3">
              {destinationStats.map((stat) => (
                <div key={stat.label} className="flex items-baseline gap-2">
                  <dt className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">{stat.label}</dt>
                  <dd className="m-0 text-[0.9rem] font-[600] text-[var(--text)]">{stat.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {/* Inventory table */}
          <div className="mt-4">
            {!pluginQuery.data?.runtime?.channels ? (
              <EmptyState
                actions={runtimeUnavailable ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading destinations</Button> : undefined}
                title={runtimeLoading ? 'Loading destination runtime.' : 'Destination runtime unavailable.'}
                message={runtimeLoading
                  ? 'Gathering health, queue depth, and delivery counts for your remote destinations.'
                  : 'Aetheros could not load current destination health. Check the admin API and retry.'}
                tone={runtimeLoading ? 'loading' : 'error'}
              />
            ) : outputs.length === 0 && !showForm ? (
              <div className="py-12 text-center">
                <p className="text-[0.95rem] font-[500] text-[var(--text)]">No destinations configured</p>
                <p className="mt-1 text-[0.84rem] text-[var(--text-muted)]">Add an HTTP, OTLP, or sink destination to start shipping logs.</p>
                <div className="mt-4 flex justify-center">
                  <Button tone="primary" onClick={() => openDraft('http')}>Add first destination</Button>
                </div>
              </div>
            ) : (
              <DataTable
                columns={[
                  {
                    key: 'id',
                    header: 'ID',
                    render: (row) => (
                      <div className={KEY_VALUE_STACK_CLASS}>
                        <span className={MONO_TEXT_CLASS}>{row.id}</span>
                        <span className={TABLE_SUBTLE_CLASS}>{row.kind}</span>
                      </div>
                    ),
                  },
                  { key: 'channel', header: 'Channel', render: (row) => <span className={TABLE_SUBTLE_CLASS}>{row.channel}</span> },
                  { key: 'kind', header: 'Kind', render: (row) => <span className={TABLE_PRIMARY_CLASS}>{row.kind}</span> },
                  {
                    key: 'url',
                    header: 'URL / Endpoint',
                    render: (row) => <span className={MONO_TEXT_CLASS}>{row.url}</span>,
                  },
                  { key: 'profile', header: 'Profile', render: (row) => <span className={TABLE_PRIMARY_CLASS}>{row.profile}</span> },
                  { key: 'health', header: 'Health', render: (row) => <HealthBadge value={row.health} /> },
                  {
                    key: 'queue',
                    header: 'Queue',
                    render: (row) => (
                      <div className={KEY_VALUE_STACK_CLASS}>
                        <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.queueSize)}</span>
                        <span className={TABLE_SUBTLE_CLASS}>
                          {typeof row.queueUtilizationPct === 'number'
                            ? `${formatPercent(row.queueUtilizationPct)} utilized`
                            : 'queued now'}
                          {typeof row.queuedBytes === 'number' ? ` · ${formatBytes(row.queuedBytes)}` : ''}
                        </span>
                      </div>
                    ),
                  },
                  { key: 'sent', header: 'Sent', render: (row) => <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.sent)}</span> },
                  { key: 'dropped', header: 'Dropped', render: (row) => <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.dropped)}</span> },
                ]}
                rows={outputs}
                getRowKey={(row) => `${row.channel}-${row.kind}-${row.id}`}
              />
            )}
          </div>

          {/* Add destination form — inline below inventory, only when showForm */}
          {showForm && (
            <div className="mt-6 border-t border-[var(--border-subtle)] pt-6">

              {/* Form header */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-5">
                <div>
                  <p className="m-0 text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                    New destination
                  </p>
                  <h2 className="m-0 mt-1 text-[1.05rem] font-[620] leading-[1.2] tracking-[-0.025em] text-[var(--text)]">
                    {draftTypeLabel} destination
                  </h2>
                </div>
                <Button tone="ghost" onClick={closeDraft}>Back</Button>
              </div>

              {/* Two-column form grid */}
              <div className="grid gap-x-8 gap-y-5 min-[960px]:grid-cols-2">

                {/* Left: Configuration */}
                <div className="grid content-start gap-4">
                  <p className="m-0 text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                    Configuration
                  </p>
                  <FormField label="Destination type">
                    <SelectInput value={draft.type} onChange={(event) => setDraftValue('type', event.currentTarget.value as AddDestinationType)}>
                      <option value="http">HTTP destination</option>
                      <option value="otlp">OTLP destination</option>
                      <option value="sinks">Sink destination</option>
                    </SelectInput>
                  </FormField>
                  <FormField label="Destination ID">
                    <TextInput value={draft.id} onChange={(event) => setDraftValue('id', event.currentTarget.value)} />
                  </FormField>
                  <FormField label="Reusable template">
                    <TextInput value={draft.template} onChange={(event) => setDraftValue('template', event.currentTarget.value)} />
                  </FormField>
                  {draft.type !== 'sinks' ? (
                    <FormField label="Destination URL">
                      <TextInput value={draft.url} onChange={(event) => setDraftValue('url', event.currentTarget.value)} />
                    </FormField>
                  ) : null}
                  {draft.type === 'http' ? (
                    <FormField label="HTTP profile">
                      <TextInput value={draft.profile} onChange={(event) => setDraftValue('profile', event.currentTarget.value)} placeholder="generic / datadog / elastic / loki / splunk-hec" />
                    </FormField>
                  ) : null}
                  {draft.type === 'sinks' ? (
                    <>
                      <FormField label="Sink type">
                        <TextInput value={draft.sinkType} onChange={(event) => setDraftValue('sinkType', event.currentTarget.value)} placeholder="buffered-http" />
                      </FormField>
                      <FormField label="Sink profile">
                        <TextInput value={draft.sinkProfile} onChange={(event) => setDraftValue('sinkProfile', event.currentTarget.value)} />
                      </FormField>
                    </>
                  ) : null}
                  {draft.type === 'otlp' ? (
                    <>
                      <FormField label="Protocol">
                        <SelectInput value={draft.otlpProtocol} onChange={(event) => setDraftValue('otlpProtocol', event.currentTarget.value)}>
                          <option value="http/json">OTLP/HTTP JSON</option>
                        </SelectInput>
                      </FormField>
                      <FormField label="Compression">
                        <SelectInput value={draft.otlpCompression} onChange={(event) => setDraftValue('otlpCompression', event.currentTarget.value)}>
                          <option value="">Runtime default</option>
                          <option value="none">none</option>
                          <option value="gzip">gzip</option>
                        </SelectInput>
                      </FormField>
                      <FormField label="Scope name">
                        <TextInput value={draft.otlpScopeName} onChange={(event) => setDraftValue('otlpScopeName', event.currentTarget.value)} />
                      </FormField>
                      <FormField label="Scope version">
                        <TextInput value={draft.otlpScopeVersion} onChange={(event) => setDraftValue('otlpScopeVersion', event.currentTarget.value)} />
                      </FormField>
                      <FormField label="OTLP resource attributes">
                        <TextArea
                          className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                          rows={5}
                          value={draft.otlpResourceAttributes}
                          onChange={(event) => setDraftValue('otlpResourceAttributes', event.currentTarget.value)}
                          placeholder='{"service.name":"orders-api","deployment.environment":"prod"}'
                        />
                      </FormField>
                    </>
                  ) : null}
                </div>

                {/* Right: Routing & auth */}
                <div className="grid content-start gap-4">
                  <p className="m-0 text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                    Routing
                  </p>
                  <FormField label="Channels" hint="Comma-separated — e.g. default,audit">
                    <TextInput value={draft.routingChannels} onChange={(event) => setDraftValue('routingChannels', event.currentTarget.value)} placeholder="default,audit" />
                  </FormField>
                  <FormField label="Event types" hint="Comma-separated">
                    <TextInput value={draft.routingEvents} onChange={(event) => setDraftValue('routingEvents', event.currentTarget.value)} placeholder="http.response,http.error" />
                  </FormField>
                  <FormField label="Levels" hint="Comma-separated">
                    <TextInput value={draft.routingLevels} onChange={(event) => setDraftValue('routingLevels', event.currentTarget.value)} placeholder="info,error" />
                  </FormField>
                  <FormField label="Outcomes" hint="Comma-separated">
                    <TextInput value={draft.routingOutcomes} onChange={(event) => setDraftValue('routingOutcomes', event.currentTarget.value)} placeholder="success,failure" />
                  </FormField>
                  <p className="m-0 mt-1 text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                    Auth
                  </p>
                  <FormField label="Auth JSON" hint="Optional auth object matching the logging transport-auth shape.">
                    <TextArea
                      className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                      rows={5}
                      value={draft.authJson}
                      onChange={(event) => setDraftValue('authJson', event.currentTarget.value)}
                      placeholder='{"type":"bearer","tokenEnv":"DD_API_KEY"}'
                    />
                  </FormField>
                  {draft.type === 'sinks' ? (
                    <FormField label="Sink config JSON">
                      <TextArea
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={6}
                        value={draft.sinkConfigJson}
                        onChange={(event) => setDraftValue('sinkConfigJson', event.currentTarget.value)}
                        placeholder='{"url":"https://logs.example","auth":{"type":"bearer","tokenEnv":"LOG_TOKEN"}}'
                      />
                    </FormField>
                  ) : null}
                  <p className="m-0 mt-1 text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                    Change
                  </p>
                  <FormField label="Change summary">
                    <TextInput value={draft.changeSummary} onChange={(event) => setDraftValue('changeSummary', event.currentTarget.value)} placeholder="Added Datadog remote destination" />
                  </FormField>
                </div>
              </div>

              {/* Merged config preview — only when toggled */}
              {showPreview && (
                <div className="mt-5">
                  <ConfigViewer
                    title="Merged config"
                    meta="JSON"
                    value={preview && !preview.error ? JSON.stringify(preview.nextConfig, null, 2) : undefined}
                    error={preview?.error}
                    empty="Fill in the destination details to preview the merged config."
                  />
                </div>
              )}

              {/* Action row */}
              <div className={cn(BUTTON_ROW_CLASS, 'mt-5 border-t border-[var(--border-subtle)] pt-4')}>
                <Button busy={applyMutation.isPending} tone="primary" disabled={!preview || !!preview.error} onClick={applyDraft}>
                  Apply destination
                </Button>
                <Button
                  disabled={!preview || !!preview.error}
                  onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.nextConfig as never, 'aetheros-output-draft.yaml') : undefined}
                >
                  Export YAML
                </Button>
                <Button tone="ghost" onClick={() => setShowPreview((v) => !v)}>
                  {showPreview ? 'Hide preview' : 'Preview merged config'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    />
  );
}
