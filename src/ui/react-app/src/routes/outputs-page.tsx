import { useMemo, useState } from 'react';
import type { LoggingPluginDetailResponse } from '../../../../shared/api-types.js';
import { AuthoringGuide, AuthoringLeadBand, AuthoringSection, AuthoringStatStrip } from '../components/authoring.js';
import { AuthoringPageTemplate } from '../components/page-templates.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { cn, formatNumber } from '../lib/format.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseCommaList, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  EMPHASIS_CODE_BLOCK_CLASS,
  EYEBROW_CLASS,
  KEY_VALUE_STACK_CLASS,
  MONO_TEXT_CLASS,
  SECTION_TITLE_CLASS,
  SURFACE_CARD_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';
import {
  Button,
  ButtonLink,
  Card,
  CodeBlock,
  DataTable,
  DisclosureSection,
  EmptyState,
  Field,
  HealthBadge,
  KeyValueList,
  Notice,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
  WorkflowHandoff,
} from '../components/ui.js';

type AddDestinationType = 'http' | 'otlp' | 'sinks';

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

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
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

function collectOutputs(plugin: LoggingPluginDetailResponse | undefined) {
  const runtime = plugin?.runtime;
  if (!runtime?.channels) {
    return [];
  }

  return (['default', 'audit'] as const).flatMap((channelName) => {
    const channel = runtime.channels[channelName];
    if (!channel) {
      return [];
    }

    const httpRows = channel.remote.http.destinations.map((destination) => ({
      channel: channelName,
      kind: 'HTTP',
      id: destination.id ?? destination.url ?? '-',
      url: destination.url ?? '-',
      profile: destination.profile ?? '-',
      health: destination.health,
      queueSize: destination.queueSize,
      queueCapacity: destination.queueCapacity,
      sent: destination.sentEvents,
      dropped: destination.droppedEvents,
    }));

    const otlpRows = channel.remote.otlp.destinations.map((destination) => ({
      channel: channelName,
      kind: 'OTLP',
      id: destination.id ?? destination.url ?? '-',
      url: destination.url ?? '-',
      profile: destination.protocol ?? '-',
      health: destination.health,
      queueSize: destination.queueSize,
      queueCapacity: destination.queueCapacity,
      sent: destination.sentEvents,
      dropped: destination.droppedEvents,
    }));

    const sinkRows = channel.remote.sinks.flatMap((sink) => (
      sink.destinations.map((destination) => ({
        channel: channelName,
        kind: `Sink:${sink.type}`,
        id: destination.id ?? destination.url ?? sink.id,
        url: destination.url ?? '-',
        profile: sink.profile ?? '-',
        health: destination.health,
        queueSize: destination.queueSize,
        queueCapacity: destination.queueCapacity,
        sent: destination.sentEvents,
        dropped: destination.droppedEvents,
      }))
    ));

    return [...httpRows, ...otlpRows, ...sinkRows];
  });
}

function buildDraftConfig(
  config: LoggingPluginDetailResponse['config'],
  draft: AddDestinationDraft,
): { nextConfig: LoggingPluginDetailResponse['config']; error?: string } {
  const nextConfig = cloneLoggingConfig(config);
  if (!nextConfig.outputs) {
    nextConfig.outputs = {};
  }

  const authResult = parseJsonText<Record<string, unknown>>(draft.authJson, 'Auth JSON');
  if (!authResult.ok) {
    return { nextConfig, error: authResult.error };
  }

  const sinkConfigResult = parseJsonText<Record<string, unknown>>(draft.sinkConfigJson, 'Sink config JSON');
  if (!sinkConfigResult.ok) {
    return { nextConfig, error: sinkConfigResult.error };
  }

  const routing = {
    channels: parseCommaList(draft.routingChannels),
    events: parseCommaList(draft.routingEvents),
    levels: parseCommaList(draft.routingLevels),
    outcomes: parseCommaList(draft.routingOutcomes),
  };

  const hasRouting = Object.values(routing).some((entry) => Array.isArray(entry) && entry.length > 0);
  const base = {
    id: draft.id.trim() || undefined,
    template: draft.template.trim() || undefined,
    auth: authResult.value,
    routing: hasRouting ? routing : undefined,
  };

  if (draft.type === 'http') {
    if (!nextConfig.outputs.http) {
      nextConfig.outputs.http = [];
    }

    nextConfig.outputs.http.push({
      ...base,
      url: draft.url.trim() || undefined,
      profile: draft.profile.trim() || undefined,
    });
  } else if (draft.type === 'otlp') {
    if (!nextConfig.outputs.otlp) {
      nextConfig.outputs.otlp = [];
    }

    const resourceAttributesResult = parseJsonText<Record<string, string | number | boolean>>(
      draft.otlpResourceAttributes,
      'OTLP resource attributes JSON',
    );
    if (!resourceAttributesResult.ok) {
      return { nextConfig, error: resourceAttributesResult.error };
    }

    nextConfig.outputs.otlp.push({
      ...base,
      url: draft.url.trim() || undefined,
      protocol: draft.otlpProtocol.trim() || undefined,
      compression: draft.otlpCompression.trim() || undefined,
      resourceAttributes: resourceAttributesResult.value,
      scopeName: draft.otlpScopeName.trim() || undefined,
      scopeVersion: draft.otlpScopeVersion.trim() || undefined,
    });
  } else {
    if (!nextConfig.outputs.sinks) {
      nextConfig.outputs.sinks = [];
    }

    nextConfig.outputs.sinks.push({
      ...base,
      type: draft.sinkType.trim() || undefined,
      profile: draft.sinkProfile.trim() || undefined,
      config: sinkConfigResult.value,
    });
  }

  return { nextConfig };
}

export function OutputsPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const { pushToast } = useOperatorUiState();
  const [draft, setDraft] = useState<AddDestinationDraft>(createInitialDraft());
  const [showForm, setShowForm] = useState(false);

  const outputs = useMemo(() => collectOutputs(pluginQuery.data), [pluginQuery.data]);
  const preview = useMemo(() => {
    if (!pluginQuery.data?.config) {
      return null;
    }

    return buildDraftConfig(pluginQuery.data.config, draft);
  }, [draft, pluginQuery.data?.config]);
  const runtimeLoading = pluginQuery.isLoading && !pluginQuery.data?.runtime?.channels;
  const runtimeUnavailable = pluginQuery.isError && !pluginQuery.data?.runtime?.channels;
  const configLoading = pluginQuery.isLoading && !pluginQuery.data?.config;
  const configUnavailable = pluginQuery.isError && !pluginQuery.data?.config;
  const totalDestinations = outputs.length;
  const healthyDestinations = outputs.filter((output) => output.health === 'healthy').length;
  const destinationsNeedingAttention = outputs.filter((output) => output.health !== 'healthy').length;
  const channelsRepresented = new Set(outputs.map((output) => output.channel)).size;
  const draftTypeLabel = getDestinationTypeLabel(draft.type);
  const previewStatus = preview?.error
    ? 'Needs fixes'
    : preview
      ? 'Ready to review'
      : 'Waiting for live config';
  const setDraftValue = <Key extends keyof AddDestinationDraft>(key: Key, value: AddDestinationDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const openDraft = (type?: AddDestinationType) => {
    setShowForm(true);
    if (type) {
      setDraft((current) => ({ ...current, type }));
    }
  };
  const showHeaderDraftAction = showForm || outputs.length > 0;
  const showGuideDraftActions = showForm || outputs.length > 0;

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
      setShowForm(false);
      setDraft(createInitialDraft());
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to apply destination', 'error');
    }
  };

  const destinationGuide = (
    <AuthoringGuide
      className="border-t-0 px-[var(--route-content-inline)] py-4"
      eyebrow="Authoring"
      title="Add a destination"
      summary="Start from the transport you need, then keep auth and routing as small as possible."
      collapsible
      defaultOpen={false}
      openLabel="Show authoring guide"
      closeLabel="Hide authoring guide"
      facts={[
        { label: 'Selected draft', value: draftTypeLabel },
        {
          label: 'Preview state',
          value: preview?.error ? 'fix local draft errors first' : preview ? 'merged config ready to review' : 'waiting for live config',
        },
        { label: 'Change record', value: draft.changeSummary.trim() || 'Uses default apply summary' },
      ]}
      actions={(
        showGuideDraftActions ? (
          <>
            <Button tone={showForm && draft.type === 'http' ? 'primary' : 'default'} onClick={() => openDraft('http')}>Start HTTP draft</Button>
            <Button tone={showForm && draft.type === 'otlp' ? 'primary' : 'outline'} onClick={() => openDraft('otlp')}>Start OTLP draft</Button>
            <Button tone={showForm && draft.type === 'sinks' ? 'primary' : 'outline'} onClick={() => openDraft('sinks')}>Start sink draft</Button>
          </>
        ) : undefined
      )}
    >
      <Notice tone="info">
        Opening a draft never patches the runtime directly. It previews a full merged logging config and applies through config history once you confirm it.
      </Notice>
      <p className={BODY_TEXT_CLASS}>
        {showForm
          ? 'Keep the table for live truth and this panel for authoring. That split makes sparse setups feel intentional instead of empty, and busy setups easier to scan.'
          : 'Keep the current-destination view as the live truth, then open one draft only when you are ready to change routing.'}
      </p>
    </AuthoringGuide>
  );

  const draftGuide = (
    <AuthoringGuide
      className="border-t-0 px-[var(--route-content-inline)] py-4"
      eyebrow="Apply path"
      title="Apply destination draft"
      summary="Keep the draft narrow, review one merged config, then commit it through config history once it reads clearly."
      collapsible
      defaultOpen={false}
      openLabel="Show destination apply guide"
      closeLabel="Hide destination apply guide"
      facts={[
        { label: 'Selected transport', value: draftTypeLabel },
        { label: 'Preview state', value: previewStatus },
        { label: 'Live destinations', value: formatNumber(totalDestinations) },
        { label: 'Apply note', value: draft.changeSummary.trim() || 'Uses default apply summary' },
      ]}
    >
      {preview?.error ? (
        <Notice tone="danger">{preview.error}</Notice>
      ) : preview ? (
        <Notice tone="info">Review the merged config below before you apply or export this destination draft.</Notice>
      ) : (
        <p className={BODY_TEXT_CLASS}>
          Fill in the transport basics first, then open the merged config preview when you are ready to review.
        </p>
      )}
    </AuthoringGuide>
  );

  const inventoryCard = (
    <Card
      {...withHelpId({
        title: showForm ? 'Live destination inventory' : 'Current destinations',
        subtitle: showForm
          ? 'Keep the runtime table close while you draft so you can compare the current topology against the proposed change.'
          : 'The runtime table below mirrors the live destination managers exposed by the logging plugin.',
        className: SURFACE_CARD_CLASS,
      }, 'destination-workflows')}
    >
      {!pluginQuery.data?.runtime?.channels ? (
        <EmptyState
          actions={runtimeUnavailable ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading destinations</Button> : undefined}
          title={runtimeLoading ? 'Loading destination runtime.' : 'Destination runtime unavailable.'}
          message={runtimeLoading
            ? 'Gathering health, queue depth, and delivery counts for your remote destinations.'
            : 'PlugCore could not load current destination health. Check the admin API and retry.'}
          tone={runtimeLoading ? 'loading' : 'error'}
        />
      ) : outputs.length === 0 ? (
        <div className="grid gap-4">
          <EmptyState
            title="No remote outputs configured."
            message="Add an HTTP, OTLP, or sink destination to start shipping logs out of process."
          />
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
                  <span className={TABLE_PRIMARY_CLASS}>{formatNumber(row.queueSize)} / {formatNumber(row.queueCapacity)}</span>
                  <span className={TABLE_SUBTLE_CLASS}>queued now / capacity</span>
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
      <AuthoringStatStrip
        className="border-t border-[var(--border-subtle)] pt-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]"
        stats={[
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
        ]}
      />
    </Card>
  );

  const draftCard = (
    <Card
      {...withHelpId({
        title: 'Add destination draft',
        subtitle: 'Move one transport draft from endpoint details to merged-config review without losing the live destination context.',
        className: SURFACE_CARD_CLASS,
      }, 'destination-workflows')}
    >
      {configLoading ? (
        <Notice tone="info">Loading the current logging config before building this destination draft.</Notice>
      ) : null}
      {configUnavailable ? (
        <Notice tone="danger">
          PlugCore could not load the current logging config. Retry before adding a destination so the preview stays accurate.
          <div className={BUTTON_ROW_CLASS}>
            <Button onClick={() => void pluginQuery.refetch()}>Retry loading config</Button>
          </div>
        </Notice>
      ) : null}
      {preview?.error ? <Notice tone="danger">{preview.error}</Notice> : null}

      <section className="grid items-start gap-4 border-b border-[var(--border-subtle)] pb-4 min-[960px]:grid-cols-[minmax(0,1.15fr)_minmax(14rem,0.85fr)]">
        <div className="min-w-0">
          <p className={EYEBROW_CLASS}>Draft in progress</p>
          <h3 className={SECTION_TITLE_CLASS}>Build one {draftTypeLabel.toLowerCase()} destination, then compare it to the live inventory</h3>
          <p className={BODY_TEXT_CLASS}>
            Keep the destination draft focused here. The runtime table moves below as supporting truth so the page no longer asks you to parse two equally loud workspaces at once.
          </p>
        </div>
        <div className="min-w-0">
          <p className={EYEBROW_CLASS}>Before you apply</p>
          <KeyValueList
            entries={[
              { label: 'Selected transport', value: draftTypeLabel },
              { label: 'Review state', value: previewStatus },
              { label: 'Merge model', value: 'Live config + one destination draft' },
            ]}
          />
        </div>
      </section>

      <div className="grid min-w-0 gap-4">
        <AuthoringSection
          title="Destination basics"
          summary="Start with the transport, endpoint, and template so operators can see the topology before the details."
        >
          <Field {...withHelpId({ label: 'Destination type' }, 'destination-workflows')}>
            <SelectInput value={draft.type} onChange={(event) => setDraftValue('type', event.currentTarget.value as AddDestinationType)}>
              <option value="http">HTTP destination</option>
              <option value="otlp">OTLP destination</option>
              <option value="sinks">Sink destination</option>
            </SelectInput>
          </Field>
          <Field {...withHelpId({ label: 'Destination ID' }, 'destination-workflows')}>
            <TextInput value={draft.id} onChange={(event) => setDraftValue('id', event.currentTarget.value)} />
          </Field>
          <Field {...withHelpId({ label: 'Reusable template' }, 'templates-defaults')}>
            <TextInput value={draft.template} onChange={(event) => setDraftValue('template', event.currentTarget.value)} />
          </Field>
          {draft.type !== 'sinks' ? (
            <Field {...withHelpId({ label: 'Destination URL' }, 'destination-workflows')}>
              <TextInput value={draft.url} onChange={(event) => setDraftValue('url', event.currentTarget.value)} />
            </Field>
          ) : null}
          {draft.type === 'http' ? (
            <Field {...withHelpId({ label: 'HTTP profile' }, 'destination-workflows')}>
              <TextInput value={draft.profile} onChange={(event) => setDraftValue('profile', event.currentTarget.value)} placeholder="generic / datadog / elastic / loki / splunk-hec" />
            </Field>
          ) : null}
          {draft.type === 'sinks' ? (
            <>
              <Field {...withHelpId({ label: 'Sink type' }, 'destination-workflows')}>
                <TextInput value={draft.sinkType} onChange={(event) => setDraftValue('sinkType', event.currentTarget.value)} placeholder="buffered-http" />
              </Field>
              <Field {...withHelpId({ label: 'Sink profile' }, 'destination-workflows')}>
                <TextInput value={draft.sinkProfile} onChange={(event) => setDraftValue('sinkProfile', event.currentTarget.value)} />
              </Field>
            </>
          ) : null}
        </AuthoringSection>

        {draft.type === 'otlp' ? (
          <AuthoringSection
            title="OTLP transport details"
            summary="Keep the OTLP protocol and resource metadata together so collector-specific tweaks stay readable."
            collapsible
            defaultOpen={false}
            openLabel="Show OTLP details"
            closeLabel="Hide OTLP details"
          >
            <Field {...withHelpId({ label: 'Protocol' }, 'destination-workflows')}>
              <SelectInput value={draft.otlpProtocol} onChange={(event) => setDraftValue('otlpProtocol', event.currentTarget.value)}>
                <option value="http/json">OTLP/HTTP JSON</option>
              </SelectInput>
            </Field>
            <Field {...withHelpId({ label: 'Compression' }, 'destination-workflows')}>
              <SelectInput value={draft.otlpCompression} onChange={(event) => setDraftValue('otlpCompression', event.currentTarget.value)}>
                <option value="">Runtime default</option>
                <option value="none">none</option>
                <option value="gzip">gzip</option>
              </SelectInput>
            </Field>
            <Field {...withHelpId({ label: 'Scope name' }, 'destination-workflows')}>
              <TextInput value={draft.otlpScopeName} onChange={(event) => setDraftValue('otlpScopeName', event.currentTarget.value)} />
            </Field>
            <Field {...withHelpId({ label: 'Scope version' }, 'destination-workflows')}>
              <TextInput value={draft.otlpScopeVersion} onChange={(event) => setDraftValue('otlpScopeVersion', event.currentTarget.value)} />
            </Field>
            <Field {...withHelpId({ label: 'OTLP resource attributes JSON' }, 'destination-workflows')}>
              <TextArea value={draft.otlpResourceAttributes} rows={5} onChange={(event) => setDraftValue('otlpResourceAttributes', event.currentTarget.value)} placeholder='{"service.name":"orders-api","deployment.environment":"prod"}' />
            </Field>
          </AuthoringSection>
        ) : null}

        <AuthoringSection
          title={draft.type === 'sinks' ? 'Sink config and auth' : 'Auth and credentials'}
          summary={draft.type === 'sinks'
            ? 'Sink drafts keep their nested config JSON visible because that is where the concrete transport details live.'
            : 'Auth stays optional here. If you need it, keep it in the logging transport-auth shape so the server-side validator stays authoritative.'}
          layout="stack"
          collapsible
          defaultOpen={Boolean(draft.authJson.trim() || draft.sinkConfigJson.trim())}
          openLabel={draft.type === 'sinks' ? 'Show sink config and auth' : 'Show auth and credentials'}
          closeLabel={draft.type === 'sinks' ? 'Hide sink config and auth' : 'Hide auth and credentials'}
        >
          <Field
            {...withHelpId({
              label: 'Auth JSON',
              hint: 'Optional auth object that matches the logging transport-auth shape.',
            }, 'transport-auth')}
          >
            <TextArea value={draft.authJson} rows={5} onChange={(event) => setDraftValue('authJson', event.currentTarget.value)} placeholder='{"type":"bearer","tokenEnv":"DD_API_KEY"}' />
          </Field>

          {draft.type === 'sinks' ? (
            <Field {...withHelpId({ label: 'Sink config JSON' }, 'destination-workflows')}>
              <TextArea value={draft.sinkConfigJson} rows={6} onChange={(event) => setDraftValue('sinkConfigJson', event.currentTarget.value)} placeholder='{"url":"https://logs.example","auth":{"type":"bearer","tokenEnv":"LOG_TOKEN"}}' />
            </Field>
          ) : null}
        </AuthoringSection>

        <AuthoringSection
          title="Routing filters"
          summary="Only add filters if this destination should diverge from the default channel or event mix."
          collapsible
          defaultOpen={Boolean(
            draft.routingChannels.trim()
            || draft.routingEvents.trim()
            || draft.routingLevels.trim()
            || draft.routingOutcomes.trim(),
          )}
          openLabel="Show routing filters"
          closeLabel="Hide routing filters"
        >
          <Field {...withHelpId({ label: 'Channels (comma-separated)' }, 'destination-workflows')}>
            <TextInput value={draft.routingChannels} onChange={(event) => setDraftValue('routingChannels', event.currentTarget.value)} placeholder="default,audit" />
          </Field>
          <Field {...withHelpId({ label: 'Event types (comma-separated)' }, 'destination-workflows')}>
            <TextInput value={draft.routingEvents} onChange={(event) => setDraftValue('routingEvents', event.currentTarget.value)} placeholder="http.response,http.error" />
          </Field>
          <Field {...withHelpId({ label: 'Levels (comma-separated)' }, 'destination-workflows')}>
            <TextInput value={draft.routingLevels} onChange={(event) => setDraftValue('routingLevels', event.currentTarget.value)} placeholder="info,error" />
          </Field>
          <Field {...withHelpId({ label: 'Outcomes (comma-separated)' }, 'destination-workflows')}>
            <TextInput value={draft.routingOutcomes} onChange={(event) => setDraftValue('routingOutcomes', event.currentTarget.value)} placeholder="success,failure" />
          </Field>
          <Field {...withHelpId({ label: 'Change summary' }, 'destination-workflows')}>
            <TextInput value={draft.changeSummary} onChange={(event) => setDraftValue('changeSummary', event.currentTarget.value)} placeholder="Added Datadog remote destination" />
          </Field>
        </AuthoringSection>

        <DisclosureSection
          className="authoring-review-disclosure outputs-review-disclosure"
          defaultOpen={Boolean(preview?.error)}
          meta={previewStatus}
          openLabel="Show merged config preview"
          closeLabel="Hide merged config preview"
          summary="PlugCore builds the full logging config with this draft merged in before it writes anything to config history."
          title="Review the merged config"
        >
          {preview && !preview.error ? (
            <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={JSON.stringify(preview.nextConfig, null, 2)} />
          ) : (
            <Notice tone="info">Fill in the destination details to generate the merged config preview here before you apply it.</Notice>
          )}
        </DisclosureSection>
      </div>

      <div className={cn(BUTTON_ROW_CLASS, 'pt-2')}>
        <Button busy={applyMutation.isPending} tone="primary" disabled={!preview || !!preview.error} onClick={applyDraft}>
          Apply destination
        </Button>
        <Button onClick={() => setShowForm(false)}>Close draft</Button>
        <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.nextConfig as never, 'plugcore-output-draft.yaml') : undefined}>
          Export YAML
        </Button>
      </div>
    </Card>
  );

  return (
    <AuthoringPageTemplate
      header={(
        <PageHeader
          {...withHelpId({
            title: 'Outputs',
            subtitle: 'Remote HTTP, OTLP, and sink-backed destinations across both logging channels.',
            description: (
              <p>
                Runtime destination health comes from the live logging plugin, while draft applies still flow
                through the same merged config-history path used everywhere else in the operator UI.
              </p>
            ),
            actions: showHeaderDraftAction ? (
              <Button tone="primary" disabled={configLoading || configUnavailable} onClick={() => setShowForm((current) => !current)}>
                {configLoading ? 'Loading config...' : showForm ? 'Close draft' : 'Add destination'}
              </Button>
            ) : undefined,
          }, 'destination-workflows')}
        />
      )}
      lead={showForm ? (
        <AuthoringLeadBand
          eyebrow="Destination draft"
          title={`Shape one ${draftTypeLabel.toLowerCase()} destination before it joins the live topology`}
          summary="Use the authoring workspace to define the transport, then compare it against the live destination inventory below instead of juggling two equally loud surfaces."
          stats={[
            {
              label: 'Selected transport',
              value: draftTypeLabel,
              detail: 'Switch the draft type in Destination basics if you need a different transport.',
            },
            {
              label: 'Preview state',
              value: previewStatus,
              detail: preview?.error ? 'Resolve the draft issues before you apply.' : 'Keep raw config as supporting evidence, not the main surface.',
            },
            {
              label: 'Live destinations',
              value: formatNumber(totalDestinations),
              detail: totalDestinations > 0 ? 'Compare this draft against the runtime inventory below.' : 'This draft will define the first remote delivery path.',
            },
          ]}
          sideEyebrow="What to verify now"
          sideTitle="Keep one change under review"
          sideSummary="Transport, auth, routing, and merged-config evidence should all point to the same destination story before you apply."
          sideFacts={[
            { label: 'Change record', value: draft.changeSummary.trim() || 'Uses default apply summary' },
            { label: 'Inventory posture', value: totalDestinations > 0 ? `${formatNumber(destinationsNeedingAttention)} need attention` : 'No live destinations yet' },
          ]}
        />
      ) : outputs.length === 0 ? (
        <WorkflowHandoff
          className="bg-transparent px-0"
          eyebrow="Start here"
          title="Create the first remote destination"
          summary="Pick the transport that matches the system you want to send logs to first, then add channel policy once the remote path exists."
          detail="All three paths still apply through config history, so even your first destination stays reviewable and reversible."
          actions={(
            <>
              <Button tone="primary" onClick={() => openDraft('http')}>Add HTTP destination</Button>
              <Button tone="outline" onClick={() => openDraft('otlp')}>Add OTLP destination</Button>
              <Button tone="outline" onClick={() => openDraft('sinks')}>Add sink destination</Button>
            </>
          )}
        />
      ) : (
        <WorkflowHandoff
          className="bg-transparent px-0"
          eyebrow="Next move"
          title="Destinations are configured. Set channel policy next"
          summary="Use Channel policy to decide how default and audit traffic should flow across these destinations before you tune delivery controls."
          detail={destinationsNeedingAttention > 0
            ? `${formatNumber(totalDestinations)} destination(s) are configured across ${formatNumber(channelsRepresented)} channel(s), and ${formatNumber(destinationsNeedingAttention)} currently need attention in the live table below.`
            : `${formatNumber(totalDestinations)} destination(s) are configured across ${formatNumber(channelsRepresented)} channel(s), and the live table below shows their current health and queue posture.`}
          actions={(
            <>
              <ButtonLink to="/channels" tone="primary">
                Open Channel policy
              </ButtonLink>
              <ButtonLink to="/delivery">
                Open Delivery
              </ButtonLink>
            </>
          )}
        />
      )}
      bodyClassName="grid items-start gap-4 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),var(--support-rail-max))]"
      mainClassName="grid gap-4"
      main={showForm ? draftCard : inventoryCard}
      rail={showForm ? draftGuide : destinationGuide}
      sections={showForm ? inventoryCard : undefined}
    />
  );
}
