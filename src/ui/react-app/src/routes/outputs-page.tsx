import { useMemo, useState } from 'react';
import type { LoggingPluginDetailResponse } from '../../../../shared/api-types.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseCommaList, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Badge, Button, Card, DataTable, HealthBadge, Notice, PageHeader, SelectInput, TextArea, TextInput, Field } from '../components/ui.js';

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
      queue: `${destination.queueSize}/${destination.queueCapacity}`,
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
      queue: `${destination.queueSize}/${destination.queueCapacity}`,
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
        queue: `${destination.queueSize}/${destination.queueCapacity}`,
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
      protocol: draft.otlpProtocol.trim() ? 'http/json' : undefined,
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
        title="Outputs"
        subtitle="Remote HTTP, OTLP, and sink-backed destinations across both logging channels."
        actions={(
          <Button tone="primary" onClick={() => setShowForm((current) => !current)}>
            {showForm ? 'Close draft' : 'Add destination'}
          </Button>
        )}
      />

      <Card title="Current destinations">
        <DataTable
          columns={[
            { key: 'id', header: 'ID', render: (row) => row.id },
            { key: 'channel', header: 'Channel', render: (row) => <Badge tone="info">{row.channel}</Badge> },
            { key: 'kind', header: 'Kind', render: (row) => row.kind },
            { key: 'url', header: 'URL / Endpoint', render: (row) => row.url },
            { key: 'profile', header: 'Profile', render: (row) => row.profile },
            { key: 'health', header: 'Health', render: (row) => <HealthBadge value={row.health} /> },
            { key: 'queue', header: 'Queue', render: (row) => row.queue },
            { key: 'sent', header: 'Sent', render: (row) => row.sent },
            { key: 'dropped', header: 'Dropped', render: (row) => row.dropped },
          ]}
          rows={outputs}
          getRowKey={(row) => `${row.channel}-${row.kind}-${row.id}`}
          emptyMessage={pluginQuery.isLoading ? 'Loading destination runtime.' : 'No remote outputs configured.'}
        />
      </Card>

      {showForm ? (
        <Card title="Add destination draft" subtitle="Preview the full logging config before apply.">
          {preview?.error ? <Notice tone="danger">{preview.error}</Notice> : null}

          <div className="form-grid">
            <Field label="Destination type">
              <SelectInput value={draft.type} onChange={(event) => setDraft((current) => ({ ...current, type: event.currentTarget.value as AddDestinationType }))}>
                <option value="http">HTTP destination</option>
                <option value="otlp">OTLP destination</option>
                <option value="sinks">Sink destination</option>
              </SelectInput>
            </Field>
            <Field label="Destination ID">
              <TextInput value={draft.id} onChange={(event) => setDraft((current) => ({ ...current, id: event.currentTarget.value }))} />
            </Field>
            <Field label="Reusable template">
              <TextInput value={draft.template} onChange={(event) => setDraft((current) => ({ ...current, template: event.currentTarget.value }))} />
            </Field>
            {draft.type !== 'sinks' ? (
              <Field label="Destination URL">
                <TextInput value={draft.url} onChange={(event) => setDraft((current) => ({ ...current, url: event.currentTarget.value }))} />
              </Field>
            ) : null}
            {draft.type === 'http' ? (
              <Field label="HTTP profile">
                <TextInput value={draft.profile} onChange={(event) => setDraft((current) => ({ ...current, profile: event.currentTarget.value }))} placeholder="generic / datadog / elastic / loki / splunk-hec" />
              </Field>
            ) : null}
            {draft.type === 'otlp' ? (
              <>
                <Field label="Protocol">
                  <SelectInput value={draft.otlpProtocol} onChange={(event) => setDraft((current) => ({ ...current, otlpProtocol: event.currentTarget.value }))}>
                    <option value="http/json">OTLP/HTTP JSON</option>
                  </SelectInput>
                </Field>
                <Field label="Compression">
                  <SelectInput value={draft.otlpCompression} onChange={(event) => setDraft((current) => ({ ...current, otlpCompression: event.currentTarget.value }))}>
                    <option value="">Runtime default</option>
                    <option value="none">none</option>
                    <option value="gzip">gzip</option>
                  </SelectInput>
                </Field>
                <Field label="Scope name">
                  <TextInput value={draft.otlpScopeName} onChange={(event) => setDraft((current) => ({ ...current, otlpScopeName: event.currentTarget.value }))} />
                </Field>
                <Field label="Scope version">
                  <TextInput value={draft.otlpScopeVersion} onChange={(event) => setDraft((current) => ({ ...current, otlpScopeVersion: event.currentTarget.value }))} />
                </Field>
              </>
            ) : null}
            {draft.type === 'sinks' ? (
              <>
                <Field label="Sink type">
                  <TextInput value={draft.sinkType} onChange={(event) => setDraft((current) => ({ ...current, sinkType: event.currentTarget.value }))} placeholder="buffered-http" />
                </Field>
                <Field label="Sink profile">
                  <TextInput value={draft.sinkProfile} onChange={(event) => setDraft((current) => ({ ...current, sinkProfile: event.currentTarget.value }))} />
                </Field>
              </>
            ) : null}
          </div>

          <div className="form-grid">
            <Field label="Auth JSON" hint="Optional auth object that matches the logging transport-auth shape.">
              <TextArea value={draft.authJson} rows={5} onChange={(event) => setDraft((current) => ({ ...current, authJson: event.currentTarget.value }))} placeholder='{"type":"bearer","tokenEnv":"DD_API_KEY"}' />
            </Field>
            {draft.type === 'otlp' ? (
              <Field label="OTLP resource attributes JSON">
                <TextArea value={draft.otlpResourceAttributes} rows={5} onChange={(event) => setDraft((current) => ({ ...current, otlpResourceAttributes: event.currentTarget.value }))} placeholder='{"service.name":"orders-api","deployment.environment":"prod"}' />
              </Field>
            ) : null}
            {draft.type === 'sinks' ? (
              <Field label="Sink config JSON">
                <TextArea value={draft.sinkConfigJson} rows={6} onChange={(event) => setDraft((current) => ({ ...current, sinkConfigJson: event.currentTarget.value }))} placeholder='{"url":"https://logs.example","auth":{"type":"bearer","tokenEnv":"LOG_TOKEN"}}' />
              </Field>
            ) : null}
          </div>

          <div className="form-grid">
            <Field label="Routing channels">
              <TextInput value={draft.routingChannels} onChange={(event) => setDraft((current) => ({ ...current, routingChannels: event.currentTarget.value }))} placeholder="http, audit" />
            </Field>
            <Field label="Routing events">
              <TextInput value={draft.routingEvents} onChange={(event) => setDraft((current) => ({ ...current, routingEvents: event.currentTarget.value }))} placeholder="http.response, http.error" />
            </Field>
            <Field label="Routing levels">
              <TextInput value={draft.routingLevels} onChange={(event) => setDraft((current) => ({ ...current, routingLevels: event.currentTarget.value }))} placeholder="warn, error" />
            </Field>
            <Field label="Routing outcomes">
              <TextInput value={draft.routingOutcomes} onChange={(event) => setDraft((current) => ({ ...current, routingOutcomes: event.currentTarget.value }))} placeholder="success, failure" />
            </Field>
          </div>

          <Field label="Change summary">
            <TextInput value={draft.changeSummary} onChange={(event) => setDraft((current) => ({ ...current, changeSummary: event.currentTarget.value }))} placeholder="Explain what this destination adds" />
          </Field>

          <div className="button-row">
            <Button tone="primary" disabled={applyMutation.isPending} onClick={applyDraft}>
              Apply destination
            </Button>
            <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.nextConfig, 'plugcore-output-draft.yaml') : undefined}>
              Export YAML
            </Button>
          </div>

          {preview ? (
            <Card title="Preview">
              <pre className="code-block"><code>{JSON.stringify(preview.nextConfig, null, 2)}</code></pre>
            </Card>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
