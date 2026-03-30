import { useMemo, useState } from 'react';
import type { LoggingPluginDetailResponse } from '../../../../shared/api-types.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { formatNumber } from '../lib/format.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseCommaList, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Badge, Button, Card, DataTable, EmptyState, HealthBadge, Notice, PageHeader, SelectInput, TextArea, TextInput, Field } from '../components/ui.js';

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
  const setDraftValue = <Key extends keyof AddDestinationDraft>(key: Key, value: AddDestinationDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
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
      setShowForm(false);
      setDraft(createInitialDraft());
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to apply destination', 'error');
    }
  };

  return (
    <div className="page-layout">
      <PageHeader
        {...withHelpId({
          title: 'Outputs',
          subtitle: 'Remote HTTP, OTLP, and sink-backed destinations across both logging channels.',
          actions: (
            <Button tone="primary" disabled={configLoading || configUnavailable} onClick={() => setShowForm((current) => !current)}>
              {configLoading ? 'Loading config...' : showForm ? 'Close draft' : 'Add destination'}
            </Button>
          ),
        }, 'destination-workflows')}
      />

      <Card {...withHelpId({ title: 'Current destinations' }, 'destination-workflows')}>
        {!pluginQuery.data?.runtime?.channels ? (
          <>
            <EmptyState
              title={runtimeLoading ? 'Loading destination runtime.' : 'Destination runtime unavailable.'}
              message={runtimeLoading
                ? 'Gathering health, queue depth, and delivery counts for your remote destinations.'
                : 'PlugCore could not load current destination health. Check the admin API and retry.'}
            />
            {runtimeUnavailable ? (
              <div className="button-row">
                <Button onClick={() => void pluginQuery.refetch()}>Retry loading destinations</Button>
              </div>
            ) : null}
          </>
        ) : outputs.length === 0 ? (
          <EmptyState
            title="No remote outputs configured."
            message="Add an HTTP, OTLP, or sink destination to start shipping logs out of process."
          />
        ) : (
          <DataTable
            columns={[
              { key: 'id', header: 'ID', render: (row) => row.id },
              { key: 'channel', header: 'Channel', render: (row) => <Badge tone="info">{row.channel}</Badge> },
              { key: 'kind', header: 'Kind', render: (row) => row.kind },
              { key: 'url', header: 'URL / Endpoint', render: (row) => row.url },
              { key: 'profile', header: 'Profile', render: (row) => row.profile },
              { key: 'health', header: 'Health', render: (row) => <HealthBadge value={row.health} /> },
              {
                key: 'queue',
                header: 'Queue',
                render: (row) => `${formatNumber(row.queueSize)} / ${formatNumber(row.queueCapacity)}`,
              },
              { key: 'sent', header: 'Sent', render: (row) => formatNumber(row.sent) },
              { key: 'dropped', header: 'Dropped', render: (row) => formatNumber(row.dropped) },
            ]}
            rows={outputs}
            getRowKey={(row) => `${row.channel}-${row.kind}-${row.id}`}
          />
        )}
      </Card>

      {showForm ? (
        <Card
          {...withHelpId({
            title: 'Add destination draft',
            subtitle: 'Preview the full logging config before apply.',
          }, 'destination-workflows')}
        >
          {configLoading ? (
            <Notice tone="info">Loading the current logging config before building this destination draft.</Notice>
          ) : null}
          {configUnavailable ? (
            <Notice tone="danger">
              PlugCore could not load the current logging config. Retry before adding a destination so the preview stays accurate.
              <div className="button-row">
                <Button onClick={() => void pluginQuery.refetch()}>Retry loading config</Button>
              </div>
            </Notice>
          ) : null}
          {preview?.error ? <Notice tone="danger">{preview.error}</Notice> : null}

          <div className="form-grid">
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
            {draft.type === 'otlp' ? (
              <>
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
              </>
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
          </div>

          <div className="form-grid">
            <Field
              {...withHelpId({
                label: 'Auth JSON',
                hint: 'Optional auth object that matches the logging transport-auth shape.',
              }, 'transport-auth')}
            >
              <TextArea value={draft.authJson} rows={5} onChange={(event) => setDraftValue('authJson', event.currentTarget.value)} placeholder='{"type":"bearer","tokenEnv":"DD_API_KEY"}' />
            </Field>
            {draft.type === 'otlp' ? (
              <Field {...withHelpId({ label: 'OTLP resource attributes JSON' }, 'destination-workflows')}>
                <TextArea value={draft.otlpResourceAttributes} rows={5} onChange={(event) => setDraftValue('otlpResourceAttributes', event.currentTarget.value)} placeholder='{"service.name":"orders-api","deployment.environment":"prod"}' />
              </Field>
            ) : null}
            {draft.type === 'sinks' ? (
              <Field {...withHelpId({ label: 'Sink config JSON' }, 'destination-workflows')}>
                <TextArea value={draft.sinkConfigJson} rows={6} onChange={(event) => setDraftValue('sinkConfigJson', event.currentTarget.value)} placeholder='{"url":"https://logs.example","auth":{"type":"bearer","tokenEnv":"LOG_TOKEN"}}' />
              </Field>
            ) : null}
          </div>

          <div className="form-grid">
            <Field {...withHelpId({ label: 'Routing channels' }, 'channel-routing')}>
              <TextInput value={draft.routingChannels} onChange={(event) => setDraftValue('routingChannels', event.currentTarget.value)} placeholder="http, audit" />
            </Field>
            <Field {...withHelpId({ label: 'Routing events' }, 'event-routing')}>
              <TextInput value={draft.routingEvents} onChange={(event) => setDraftValue('routingEvents', event.currentTarget.value)} placeholder="http.response, http.error" />
            </Field>
            <Field {...withHelpId({ label: 'Routing levels' }, 'level-routing')}>
              <TextInput value={draft.routingLevels} onChange={(event) => setDraftValue('routingLevels', event.currentTarget.value)} placeholder="warn, error" />
            </Field>
            <Field {...withHelpId({ label: 'Routing outcomes' }, 'outcome-routing')}>
              <TextInput value={draft.routingOutcomes} onChange={(event) => setDraftValue('routingOutcomes', event.currentTarget.value)} placeholder="success, failure" />
            </Field>
          </div>

          <Field {...withHelpId({ label: 'Change summary' }, 'destination-workflows')}>
            <TextInput value={draft.changeSummary} onChange={(event) => setDraftValue('changeSummary', event.currentTarget.value)} placeholder="Explain what this destination adds" />
          </Field>

          <div className="button-row">
            <Button tone="primary" disabled={applyMutation.isPending || configLoading || configUnavailable} onClick={applyDraft}>
              Apply destination
            </Button>
            <Button disabled={!preview || !!preview.error || configLoading || configUnavailable} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.nextConfig, 'plugcore-output-draft.yaml') : undefined}>
              Export YAML
            </Button>
          </div>

          {preview ? (
            <Card {...withHelpId({ title: 'Preview' }, 'destination-workflows')}>
              <pre className="code-block"><code>{JSON.stringify(preview.nextConfig, null, 2)}</code></pre>
            </Card>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
