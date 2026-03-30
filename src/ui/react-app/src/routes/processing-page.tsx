import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { api, recentEventsQueryOptions } from '../lib/api.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Button, Card, CodeBlock, EmptyState, Field, Notice, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';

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
        }, 'enrichment-profiles')}
      />

      {!config ? (
        <EmptyState title={pluginQuery.isLoading ? 'Loading processing config.' : 'Logging config unavailable.'} message="PlugCore has not exposed the current logging config yet." />
      ) : (
        <>
          <div className="card-grid">
            <Card {...withHelpId({ title: 'Enrichment profiles' }, 'enrichment-profiles')}>
              <CodeBlock language="json" value={JSON.stringify((config.templates as Record<string, unknown> | undefined)?.enrichmentProfiles ?? {}, null, 2)} />
            </Card>
            <Card {...withHelpId({ title: 'Processor templates' }, 'enrichment-profiles')}>
              <CodeBlock language="json" value={JSON.stringify((config.templates as Record<string, unknown> | undefined)?.processors ?? {}, null, 2)} />
            </Card>
            <Card {...withHelpId({ title: 'Privacy profiles' }, 'redaction')}>
              <CodeBlock language="json" value={JSON.stringify({
                redactionProfiles: (config.templates as Record<string, unknown> | undefined)?.redactionProfiles ?? {},
                maskingProfiles: (config.templates as Record<string, unknown> | undefined)?.maskingProfiles ?? {},
              }, null, 2)} />
            </Card>
          </div>

          <Card {...withHelpId({ title: 'Create or update processing assets' }, 'enrichment-profiles')}>
            <div className="form-grid">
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
            </div>
            <Field {...withHelpId({ label: 'Template / profile JSON' }, getProcessingDraftHelpId(draft.kind))}>
              <TextArea
                rows={14}
                value={draft.json}
                onChange={(event) => setDraftValue('json', event.currentTarget.value)}
                placeholder='{"staticFields":{"team":"payments"}}'
              />
            </Field>
            <div className="button-row">
              <Button tone="primary" disabled={applyMutation.isPending || !preview || !!preview.error} onClick={applyDraft}>
                Apply processing config
              </Button>
              <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'plugcore-processing-draft.yaml') : undefined}>
                Export YAML
              </Button>
            </div>
            {preview?.error ? <Notice tone="danger">{preview.error}</Notice> : null}
            {preview && !preview.error ? (
              <Card {...withHelpId({ title: 'Preview' }, getProcessingDraftHelpId(draft.kind))}>
                <CodeBlock language="json" value={JSON.stringify(preview.config, null, 2)} />
              </Card>
            ) : null}
          </Card>

          <Card
            {...withHelpId({
              title: 'Privacy preview',
              subtitle: 'Run a safe before/after preview against a recent event or guided sample.',
            }, 'privacy-preview')}
          >
            <div className="form-grid">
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
            </div>

            {privacySource === 'sample' ? (
              <>
                <div className="form-grid">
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
                </div>
                <div className="form-grid">
                  <Field {...withHelpId({ label: 'Request headers JSON' }, 'privacy-preview')}>
                    <TextArea rows={4} value={privacySample.requestHeaders} onChange={(event) => setPrivacySampleValue('requestHeaders', event.currentTarget.value)} />
                  </Field>
                  <Field {...withHelpId({ label: 'Response headers JSON' }, 'privacy-preview')}>
                    <TextArea rows={4} value={privacySample.responseHeaders} onChange={(event) => setPrivacySampleValue('responseHeaders', event.currentTarget.value)} />
                  </Field>
                  <Field {...withHelpId({ label: 'State JSON' }, 'privacy-preview')}>
                    <TextArea rows={4} value={privacySample.state} onChange={(event) => setPrivacySampleValue('state', event.currentTarget.value)} />
                  </Field>
                </div>
                <div className="form-grid">
                  <Field {...withHelpId({ label: 'Request body' }, 'privacy-preview')}>
                    <TextArea rows={5} value={privacySample.requestBody} onChange={(event) => setPrivacySampleValue('requestBody', event.currentTarget.value)} />
                  </Field>
                  <Field {...withHelpId({ label: 'Response body' }, 'privacy-preview')}>
                    <TextArea rows={5} value={privacySample.responseBody} onChange={(event) => setPrivacySampleValue('responseBody', event.currentTarget.value)} />
                  </Field>
                </div>
              </>
            ) : null}

            <div className="button-row">
              <Button tone="primary" disabled={privacyMutation.isPending} onClick={() => privacyMutation.mutate()}>
                Run privacy preview
              </Button>
            </div>

            {privacyMutation.data ? (
              <div className="card-grid">
                <Card {...withHelpId({ title: 'Before' }, 'privacy-preview')}>
                  <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.before, null, 2)} />
                </Card>
                <Card {...withHelpId({ title: 'After' }, 'privacy-preview')}>
                  <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.after, null, 2)} />
                </Card>
                <Card {...withHelpId({ title: 'Changes' }, 'privacy-preview')}>
                  <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.changes, null, 2)} />
                </Card>
              </div>
            ) : null}
          </Card>
        </>
      )}
    </div>
  );
}
