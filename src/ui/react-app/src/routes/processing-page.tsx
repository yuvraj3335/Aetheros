import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { AuthoringGuide, AuthoringSection, AuthoringStatStrip } from '../components/authoring.js';
import { api, recentEventsQueryOptions } from '../lib/api.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Badge, Button, Card, CodeBlock, DisclosureSection, EmptyState, Field, Notice, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';

type ProcessingKind = 'enrichment-profile' | 'processor-template' | 'redaction-profile' | 'masking-profile';

interface ProcessingDraft {
  kind: ProcessingKind;
  name: string;
  json: string;
  changeSummary: string;
}

interface PrivacySampleDraft {
  eventType: string;
  channel: string;
  method: string;
  path: string;
  statusCode: string;
  requestHeaders: string;
  requestBody: string;
  responseHeaders: string;
  responseBody: string;
  state: string;
}

const DEFAULT_PROCESSING_DRAFT: ProcessingDraft = {
  kind: 'enrichment-profile',
  name: '',
  json: '',
  changeSummary: '',
};

const DEFAULT_PRIVACY_SAMPLE: PrivacySampleDraft = {
  eventType: 'http.response',
  channel: 'http',
  method: 'POST',
  path: '/checkout',
  statusCode: '200',
  requestHeaders: '{\n  "authorization": "Bearer secret-token"\n}',
  requestBody: '{\n  "email": "user@example.com",\n  "password": "super-secret"\n}',
  responseHeaders: '{\n  "content-type": "application/json"\n}',
  responseBody: '{\n  "ok": true,\n  "customerEmail": "user@example.com"\n}',
  state: '{\n  "_log.customerEmail": "user@example.com"\n}',
};

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

function getProcessingDraftHelpId(kind: ProcessingKind): string {
  if (kind === 'redaction-profile') {
    return 'redaction';
  }
  if (kind === 'masking-profile') {
    return 'masking';
  }
  return 'enrichment-profiles';
}

function isProcessingDraftPristine(draft: ProcessingDraft): boolean {
  return !draft.name.trim() && !draft.json.trim() && !draft.changeSummary.trim();
}

function applyProcessingDraft(
  config: Record<string, unknown>,
  draft: ProcessingDraft,
): { config: Record<string, unknown>; error?: string } | null {
  if (isProcessingDraftPristine(draft)) {
    return null;
  }

  const name = draft.name.trim();
  if (!name) {
    return {
      config,
      error: 'Provide a profile or template name before previewing this processing config.',
    };
  }

  if (!draft.json.trim()) {
    return {
      config,
      error: 'Provide a processing JSON document before previewing or applying it.',
    };
  }

  const parsed = parseJsonText<Record<string, unknown>>(draft.json, 'Processing JSON');
  if (!parsed.ok) {
    return { config, error: parsed.error };
  }

  const next = cloneLoggingConfig(config as never) as Record<string, unknown>;
  next.templates ??= {};

  if (draft.kind === 'enrichment-profile') {
    ((next.templates as Record<string, unknown>).enrichmentProfiles ??= {} as Record<string, unknown>);
    (((next.templates as Record<string, unknown>).enrichmentProfiles) as Record<string, unknown>)[name] = parsed.value;
  } else if (draft.kind === 'processor-template') {
    ((next.templates as Record<string, unknown>).processors ??= {} as Record<string, unknown>);
    (((next.templates as Record<string, unknown>).processors) as Record<string, unknown>)[name] = parsed.value;
  } else if (draft.kind === 'redaction-profile') {
    ((next.templates as Record<string, unknown>).redactionProfiles ??= {} as Record<string, unknown>);
    (((next.templates as Record<string, unknown>).redactionProfiles) as Record<string, unknown>)[name] = parsed.value;
  } else {
    ((next.templates as Record<string, unknown>).maskingProfiles ??= {} as Record<string, unknown>);
    (((next.templates as Record<string, unknown>).maskingProfiles) as Record<string, unknown>)[name] = parsed.value;
  }

  return { config: next };
}

function countEntries(value: Record<string, unknown> | undefined): number {
  return Object.keys(value ?? {}).length;
}

export function ProcessingPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const recentEventsQuery = useQuery(recentEventsQueryOptions(40));
  const applyMutation = useApplyLoggingConfigMutation();
  const { pushToast } = useOperatorUiState();
  const [draft, setDraft] = useState<ProcessingDraft>(DEFAULT_PROCESSING_DRAFT);
  const [privacySource, setPrivacySource] = useState<'recent' | 'sample'>('sample');
  const [privacySeq, setPrivacySeq] = useState('');
  const [privacySample, setPrivacySample] = useState<PrivacySampleDraft>(DEFAULT_PRIVACY_SAMPLE);

  const config = pluginQuery.data?.config as Record<string, unknown> | undefined;
  const preview = useMemo(() => (config ? applyProcessingDraft(config, draft) : null), [config, draft]);
  const templates = (config?.templates as Record<string, unknown> | undefined) ?? {};
  const enrichmentProfiles = templates.enrichmentProfiles as Record<string, unknown> | undefined;
  const processorTemplates = templates.processors as Record<string, unknown> | undefined;
  const redactionProfiles = templates.redactionProfiles as Record<string, unknown> | undefined;
  const maskingProfiles = templates.maskingProfiles as Record<string, unknown> | undefined;
  const setDraftValue = <Key extends keyof ProcessingDraft>(key: Key, value: ProcessingDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };
  const setPrivacySampleValue = <Key extends keyof PrivacySampleDraft>(
    key: Key,
    value: PrivacySampleDraft[Key],
  ) => {
    setPrivacySample((current) => ({ ...current, [key]: value }));
  };

  const applyDraft = async () => {
    if (!preview || preview.error) {
      pushToast(preview?.error ?? 'Fill in the processing draft before applying it.', 'error');
      return;
    }
    const response = await applyMutation.mutateAsync({
      actor: 'operator-ui',
      changeSummary: draft.changeSummary.trim() || 'Updated processing templates',
      config: preview.config,
    });
    if (response.ok) {
      pushToast('Processing config applied.', 'success');
      setDraft(DEFAULT_PROCESSING_DRAFT);
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to apply processing config', 'error');
    }
  };

  const privacyMutation = useMutation({
    mutationFn: async () => {
      if (privacySource === 'recent') {
        if (!privacySeq) {
          throw new Error('Choose a recent event for privacy preview');
        }
        return await api.previewPrivacy({
          source: { type: 'recent', seq: Number(privacySeq) },
          configOverride: preview && !preview.error ? preview.config : undefined,
        });
      }

      return await api.previewPrivacy({
        source: {
          type: 'sample',
          sample: {
            eventType: privacySample.eventType as 'http.request' | 'http.response' | 'http.error',
            channel: privacySample.channel === 'audit' ? 'audit' : 'http',
            request: {
              method: privacySample.method,
              path: privacySample.path,
              headers: JSON.parse(privacySample.requestHeaders || '{}'),
              body: privacySample.requestBody,
            },
            response: privacySample.eventType === 'http.request' ? undefined : {
              statusCode: privacySample.statusCode ? Number(privacySample.statusCode) : undefined,
              headers: JSON.parse(privacySample.responseHeaders || '{}'),
              body: privacySample.responseBody,
            },
            state: JSON.parse(privacySample.state || '{}'),
          },
        },
        configOverride: preview && !preview.error ? preview.config : undefined,
      });
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Privacy preview failed', 'error');
    },
    onSuccess: () => {
      pushToast('Privacy preview ready.', 'success');
    },
  });

  return (
    <div className="page-layout">
      <PageHeader
        {...withHelpId({
          title: 'Processing',
          subtitle: 'Manage enrichment profiles, processor templates, privacy profiles, and safe before/after preview workflows.',
          description: (
            <p>
              Processing assets shape events before they reach delivery. This page keeps reusable transforms,
              redaction policy, and preview tooling in one calmer authoring surface without bypassing server-side
              validation.
            </p>
          ),
        }, 'enrichment-profiles')}
      />

      {!config ? (
        <EmptyState
          actions={pluginQuery.isError ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading processing config</Button> : undefined}
          title={pluginQuery.isLoading ? 'Loading processing config.' : 'Logging config unavailable.'}
          message="PlugCore has not exposed the current logging config yet."
          tone={pluginQuery.isLoading ? 'loading' : 'error'}
        />
      ) : (
        <>
          <Card {...withHelpId({ title: 'Create or update processing assets', className: 'processing-draft-card authoring-workspace-card authoring-primary-workspace' }, 'enrichment-profiles')}>
            <div className="authoring-workflow-grid">
              <div className="authoring-section-stack authoring-primary-column">
                <AuthoringSection
                  title="Asset details"
                  summary="Choose whether you are editing enrichment, processors, redaction, or masking, then name the reusable asset clearly before you define its JSON."
                >
                  <Field {...withHelpId({ label: 'Kind' }, getProcessingDraftHelpId(draft.kind))}>
                    <SelectInput
                      value={draft.kind}
                      onChange={(event) => setDraftValue('kind', event.currentTarget.value as ProcessingKind)}
                    >
                      <option value="enrichment-profile">Enrichment profile</option>
                      <option value="processor-template">Processor template</option>
                      <option value="redaction-profile">Redaction profile</option>
                      <option value="masking-profile">Masking profile</option>
                    </SelectInput>
                  </Field>
                  <Field {...withHelpId({ label: 'Name' }, getProcessingDraftHelpId(draft.kind))}>
                    <TextInput value={draft.name} onChange={(event) => setDraftValue('name', event.currentTarget.value)} />
                  </Field>
                  <Field {...withHelpId({ label: 'Change summary' }, getProcessingDraftHelpId(draft.kind))}>
                    <TextInput value={draft.changeSummary} onChange={(event) => setDraftValue('changeSummary', event.currentTarget.value)} />
                  </Field>
                </AuthoringSection>

                <AuthoringSection
                  title="Template / profile JSON"
                  summary="Paste the exact reusable processing or privacy payload you want the runtime to resolve."
                  layout="stack"
                >
                  <Field {...withHelpId({ label: 'Template / profile JSON' }, getProcessingDraftHelpId(draft.kind))}>
                    <TextArea
                      rows={14}
                      value={draft.json}
                      onChange={(event) => setDraftValue('json', event.currentTarget.value)}
                      placeholder='{"staticFields":{"team":"payments"}}'
                    />
                  </Field>
                </AuthoringSection>
              </div>

              <AuthoringGuide
                className="authoring-sidebar-rail authoring-support-rail"
                eyebrow="Preview"
                title="Review the merged processing config"
                summary="The preview shows the full logging config after the current enrichment or privacy asset is merged into the live runtime snapshot."
                collapsible
                defaultOpen={false}
                openLabel="Show processing preview"
                closeLabel="Hide processing preview"
                facts={[
                  { label: 'Apply readiness', value: preview?.error ? 'Fix draft issues first' : preview ? 'Preview available' : 'Waiting for JSON' },
                  { label: 'Live base config', value: 'Loaded from /plugins/logging' },
                  { label: 'Export', value: preview && !preview.error ? 'YAML ready' : 'Unavailable until preview succeeds' },
                ]}
                actions={(
                  <>
                    <Button busy={applyMutation.isPending} tone="primary" disabled={!preview || !!preview.error} onClick={applyDraft}>
                      Apply processing config
                    </Button>
                    <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'plugcore-processing-draft.yaml') : undefined}>
                      Export YAML
                    </Button>
                  </>
                )}
              >
                {preview && !preview.error ? <Badge tone="success">Preview ready</Badge> : <Badge tone="info">Waiting for valid draft</Badge>}
              </AuthoringGuide>
            </div>

            {preview?.error ? (
              <Notice tone="danger">{preview.error}</Notice>
            ) : preview ? (
              <section className="authoring-preview-panel">
                <div className="authoring-preview-panel-head">
                  <div>
                    <h3>Preview</h3>
                    <p className="table-subtle">Review the merged processing config before you export YAML or apply it.</p>
                  </div>
                </div>
                <CodeBlock language="json" value={JSON.stringify(preview.config, null, 2)} />
              </section>
            ) : (
              <Notice tone="info">Fill in the processing asset to generate a merged config preview here before you apply it.</Notice>
            )}
          </Card>

          <div className="authoring-workflow-grid">
            <Card
              {...withHelpId({
                title: 'Processing library',
                subtitle: 'Review the live enrichment and privacy assets before you open a new draft.',
                className: 'authoring-surface-card processing-library-card authoring-workspace-card',
              }, 'enrichment-profiles')}
            >
              <AuthoringStatStrip
                stats={[
                  {
                    label: 'Enrichment profiles',
                    value: countEntries(enrichmentProfiles),
                    detail: 'Static fields and shared context operators can attach without duplicating them across channels.',
                  },
                  {
                    label: 'Processor templates',
                    value: countEntries(processorTemplates),
                    detail: 'Reusable processor chains the runtime can resolve into the effective enrichment pipeline.',
                  },
                  {
                    label: 'Privacy profiles',
                    value: countEntries(redactionProfiles) + countEntries(maskingProfiles),
                    detail: 'Redaction and masking assets that keep the event stream safe before delivery leaves the sidecar.',
                  },
                ]}
              />

              <div className="authoring-preview-stack">
                <DisclosureSection
                  className="authoring-preview-panel"
                  defaultOpen={false}
                  openLabel="Show enrichment profiles"
                  closeLabel="Hide enrichment profiles"
                  summary="Shared context and static-field assets currently available to the runtime."
                  title="Enrichment profiles"
                >
                  <CodeBlock language="json" value={JSON.stringify(enrichmentProfiles ?? {}, null, 2)} />
                </DisclosureSection>
                <DisclosureSection
                  className="authoring-preview-panel"
                  defaultOpen={false}
                  openLabel="Show processor templates"
                  closeLabel="Hide processor templates"
                  summary="Reusable processor chains the runtime can resolve into the effective enrichment pipeline."
                  title="Processor templates"
                >
                  <CodeBlock language="json" value={JSON.stringify(processorTemplates ?? {}, null, 2)} />
                </DisclosureSection>
                <DisclosureSection
                  className="authoring-preview-panel"
                  defaultOpen={false}
                  openLabel="Show privacy profiles"
                  closeLabel="Hide privacy profiles"
                  summary="Redaction and masking assets that protect data before it leaves the sidecar."
                  title="Privacy profiles"
                >
                  <CodeBlock language="json" value={JSON.stringify({
                    redactionProfiles: redactionProfiles ?? {},
                    maskingProfiles: maskingProfiles ?? {},
                  }, null, 2)} />
                </DisclosureSection>
              </div>
            </Card>

            <AuthoringGuide
              eyebrow="Apply Path"
              title="Draft processing assets"
              summary="Build one reusable processing asset at a time, preview the merged logging config, then commit it through config history once it looks right."
              className="authoring-sidebar-rail authoring-support-rail"
              collapsible
              defaultOpen={false}
              openLabel="Show processing guide"
              closeLabel="Hide processing guide"
              facts={[
                { label: 'Selected kind', value: draft.kind.replaceAll('-', ' ') },
                { label: 'Asset name', value: draft.name.trim() || 'Not set yet' },
                { label: 'Preview status', value: preview?.error ? 'Needs fixes' : preview ? 'Ready to review' : 'Waiting for draft input' },
                { label: 'Privacy preview', value: privacySource === 'recent' ? 'Recent event mode' : 'Guided sample mode' },
              ]}
            >
              {preview?.error ? (
                <Notice tone="danger">{preview.error}</Notice>
              ) : (
                <Notice tone="info">
                  Keep reusable processors and privacy assets focused. Smaller building blocks make it easier to trace
                  why a field appeared, disappeared, or changed in the final event stream.
                </Notice>
              )}
            </AuthoringGuide>
          </div>

          <Card
            {...withHelpId({
              title: 'Privacy preview',
              subtitle: 'Run a safe before/after preview against a recent event or guided sample.',
              className: 'processing-preview-card authoring-workspace-card',
            }, 'privacy-preview')}
          >
            <div className="authoring-workflow-grid">
              <div className="authoring-section-stack authoring-primary-column">
                <AuthoringSection
                  title="Preview source"
                  summary="Choose whether the preview should start from a recent event already captured by PlugCore or from a guided sample you can edit directly."
                >
                  <Field {...withHelpId({ label: 'Source type' }, 'privacy-preview')}>
                    <SelectInput value={privacySource} onChange={(event) => setPrivacySource(event.currentTarget.value as 'recent' | 'sample')}>
                      <option value="sample">Guided sample</option>
                      <option value="recent">Recent event</option>
                    </SelectInput>
                  </Field>
                  {privacySource === 'recent' ? (
                    <Field {...withHelpId({ label: 'Recent event' }, 'privacy-preview')}>
                      <SelectInput value={privacySeq} onChange={(event) => setPrivacySeq(event.currentTarget.value)}>
                        <option value="">Choose an event</option>
                        {(recentEventsQuery.data?.events ?? []).map((entry) => (
                          <option key={entry.seq} value={String(entry.seq)}>
                            #{entry.seq} {entry.method} {entry.path} [{entry.eventType}]
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                  ) : null}
                </AuthoringSection>

                {privacySource === 'sample' ? (
                  <>
                    <AuthoringSection
                      title="Guided event shape"
                      summary="Set the high-level request or response details first so the preview has the same context your runtime policies expect."
                    >
                      <Field {...withHelpId({ label: 'Event type' }, 'privacy-preview')}>
                        <SelectInput
                          value={privacySample.eventType}
                          onChange={(event) => setPrivacySampleValue('eventType', event.currentTarget.value)}
                        >
                          <option value="http.request">http.request</option>
                          <option value="http.response">http.response</option>
                          <option value="http.error">http.error</option>
                        </SelectInput>
                      </Field>
                      <Field {...withHelpId({ label: 'Channel' }, 'privacy-preview')}>
                        <SelectInput
                          value={privacySample.channel}
                          onChange={(event) => setPrivacySampleValue('channel', event.currentTarget.value)}
                        >
                          <option value="http">default</option>
                          <option value="audit">audit</option>
                        </SelectInput>
                      </Field>
                      <Field {...withHelpId({ label: 'Method' }, 'privacy-preview')}>
                        <TextInput value={privacySample.method} onChange={(event) => setPrivacySampleValue('method', event.currentTarget.value)} />
                      </Field>
                      <Field {...withHelpId({ label: 'Path' }, 'privacy-preview')}>
                        <TextInput value={privacySample.path} onChange={(event) => setPrivacySampleValue('path', event.currentTarget.value)} />
                      </Field>
                    </AuthoringSection>

                    <AuthoringSection
                      title="Headers and state"
                      summary="Keep request headers, response headers, and state in one place so you can quickly see which sources redaction and masking will inspect."
                      collapsible
                      defaultOpen={false}
                      openLabel="Show headers and state"
                      closeLabel="Hide headers and state"
                    >
                      <Field {...withHelpId({ label: 'Request headers JSON' }, 'privacy-preview')}>
                        <TextArea rows={4} value={privacySample.requestHeaders} onChange={(event) => setPrivacySampleValue('requestHeaders', event.currentTarget.value)} />
                      </Field>
                      <Field {...withHelpId({ label: 'Response headers JSON' }, 'privacy-preview')}>
                        <TextArea rows={4} value={privacySample.responseHeaders} onChange={(event) => setPrivacySampleValue('responseHeaders', event.currentTarget.value)} />
                      </Field>
                      <Field {...withHelpId({ label: 'State JSON' }, 'privacy-preview')}>
                        <TextArea rows={4} value={privacySample.state} onChange={(event) => setPrivacySampleValue('state', event.currentTarget.value)} />
                      </Field>
                    </AuthoringSection>

                    <AuthoringSection
                      title="Bodies"
                      summary="Keep the request and response payloads readable so the before/after preview makes it obvious which values were redacted or masked."
                      collapsible
                      defaultOpen={false}
                      openLabel="Show bodies"
                      closeLabel="Hide bodies"
                    >
                      <Field {...withHelpId({ label: 'Request body' }, 'privacy-preview')}>
                        <TextArea rows={5} value={privacySample.requestBody} onChange={(event) => setPrivacySampleValue('requestBody', event.currentTarget.value)} />
                      </Field>
                      <Field {...withHelpId({ label: 'Response body' }, 'privacy-preview')}>
                        <TextArea rows={5} value={privacySample.responseBody} onChange={(event) => setPrivacySampleValue('responseBody', event.currentTarget.value)} />
                      </Field>
                    </AuthoringSection>
                  </>
                ) : null}
              </div>

              <AuthoringGuide
                className="authoring-sidebar-rail authoring-support-rail"
                eyebrow="Preview"
                title="Run the privacy pipeline"
                summary="This preview never mutates runtime state. It resolves the effective privacy config, applies it to a recent or sample event, and shows the before/after diff."
                collapsible
                defaultOpen={false}
                openLabel="Show privacy preview controls"
                closeLabel="Hide privacy preview controls"
                facts={[
                  { label: 'Source mode', value: privacySource === 'recent' ? 'Recent event buffer' : 'Guided sample' },
                  { label: 'Override config', value: preview && !preview.error ? 'Uses current draft preview' : 'Uses persisted config' },
                  { label: 'Recent events', value: recentEventsQuery.data?.events.length ?? 0 },
                ]}
                actions={(
                  <Button busy={privacyMutation.isPending} tone="primary" onClick={() => privacyMutation.mutate()}>
                    {privacyMutation.isPending ? 'Running...' : 'Run privacy preview'}
                  </Button>
                )}
              >
                {recentEventsQuery.isError ? (
                  <Notice tone="warning">Recent events are unavailable right now. Switch to the guided sample to keep reviewing privacy behavior.</Notice>
                ) : null}
              </AuthoringGuide>
            </div>

            {privacyMutation.data ? (
              <div className="authoring-preview-grid">
                <section className="authoring-preview-panel">
                  <div className="authoring-preview-panel-head">
                    <div>
                      <h3>Before</h3>
                    </div>
                  </div>
                  <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.before, null, 2)} />
                </section>
                <section className="authoring-preview-panel">
                  <div className="authoring-preview-panel-head">
                    <div>
                      <h3>After</h3>
                    </div>
                  </div>
                  <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.after, null, 2)} />
                </section>
                <section className="authoring-preview-panel">
                  <div className="authoring-preview-panel-head">
                    <div>
                      <h3>Changes</h3>
                    </div>
                  </div>
                  <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.changes, null, 2)} />
                </section>
              </div>
            ) : (
              <Notice tone="info">Run a privacy preview to compare the raw event, the protected event, and the exact field-level changes here.</Notice>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
