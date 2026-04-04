import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { AuthoringGuide, AuthoringLeadBand, AuthoringSection } from '../components/authoring.js';
import { AuthoringPageTemplate } from '../components/page-templates.js';
import { api, recentEventsQueryOptions } from '../lib/api.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  BODY_TEXT_CLASS,
  EMPHASIS_CODE_BLOCK_CLASS,
  EYEBROW_CLASS,
} from '../lib/ui-classnames.js';
import { Button, Card, CodeBlock, DisclosureSection, EmptyState, Field, KeyValueList, Notice, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';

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

const AUTHORING_WORKSPACE_CARD_CLASS =
  'border-0 bg-transparent shadow-none [&_[data-slot=card-header]]:px-[var(--route-content-inline)] [&_[data-slot=card-content]]:px-[var(--route-content-inline)]';
const AUTHORING_STAGE_CLASS =
  'grid items-start gap-4 border-b border-[var(--border-subtle)] pb-4 min-[960px]:grid-cols-[minmax(0,1.15fr)_minmax(14rem,0.85fr)]';
const PRIMARY_COLUMN_CLASS = 'grid min-w-0 gap-4';
const LIBRARY_SHELL_CLASS = 'grid gap-4';
const LIBRARY_ROW_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0';
const LIBRARY_ROW_HEAD_CLASS = 'flex flex-wrap items-start justify-between gap-4';
const LIBRARY_ROW_COPY_CLASS = 'min-w-0';
const LIBRARY_ROW_META_CLASS = 'grid justify-items-end gap-2 text-right';
const LIST_ROW_CLASS = 'flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] py-4 last:border-b-0';
const LIST_ROW_WRAP_CLASS = 'min-w-0';
const PREVIEW_SHELL_CLASS = 'grid gap-4';
const PREVIEW_DISCLOSURE_CLASS = 'border-t border-[var(--border-subtle)] pt-4';
const PREVIEW_EDITOR_CLASS = 'grid gap-4';
const PREVIEW_PANEL_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0';
const PREVIEW_PANEL_HEAD_CLASS = 'flex flex-wrap items-start justify-between gap-4';
const PREVIEW_GRID_CLASS = 'grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]';
const WORKFLOW_LAYOUT_CLASS =
  'grid items-start gap-4 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),var(--support-rail-max))]';
const WORKFLOW_ACTION_ROW_CLASS = 'flex flex-wrap items-center gap-2 pt-2 [&>*]:max-w-full';
const SECTIONS_STACK_CLASS = 'grid gap-4';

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

function getProcessingKindLabel(kind: ProcessingKind): string {
  switch (kind) {
    case 'enrichment-profile':
      return 'Enrichment profile';
    case 'processor-template':
      return 'Processor template';
    case 'redaction-profile':
      return 'Redaction profile';
    case 'masking-profile':
      return 'Masking profile';
  }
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
  const enrichmentProfileCount = countEntries(enrichmentProfiles);
  const processorTemplateCount = countEntries(processorTemplates);
  const privacyProfileCount = countEntries(redactionProfiles) + countEntries(maskingProfiles);
  const totalProcessingAssets = enrichmentProfileCount + processorTemplateCount + privacyProfileCount;
  const draftKindLabel = getProcessingKindLabel(draft.kind);
  const previewStatus = preview?.error
    ? 'Needs fixes'
    : preview
      ? 'Ready to review'
      : 'Waiting for draft input';
  const processingLibrarySections = [
    {
      key: 'enrichment',
      title: 'Enrichment profiles',
      summary: 'Static fields and shared context operators can attach without duplicating them across channels.',
      count: enrichmentProfileCount,
      items: Object.keys(enrichmentProfiles ?? {}).map((name) => ({
        key: `enrichment-${name}`,
        name,
        detail: 'Enrichment profile',
      })),
      previewValue: enrichmentProfiles ?? {},
    },
    {
      key: 'processors',
      title: 'Processor templates',
      summary: 'Reusable processor chains the runtime can resolve into the effective enrichment pipeline.',
      count: processorTemplateCount,
      items: Object.keys(processorTemplates ?? {}).map((name) => ({
        key: `processor-${name}`,
        name,
        detail: 'Processor template',
      })),
      previewValue: processorTemplates ?? {},
    },
    {
      key: 'privacy',
      title: 'Privacy profiles',
      summary: 'Redaction and masking assets that protect data before it leaves the sidecar.',
      count: privacyProfileCount,
      items: [
        ...Object.keys(redactionProfiles ?? {}).map((name) => ({
          key: `redaction-${name}`,
          name,
          detail: 'Redaction profile',
        })),
        ...Object.keys(maskingProfiles ?? {}).map((name) => ({
          key: `masking-${name}`,
          name,
          detail: 'Masking profile',
        })),
      ],
      previewValue: {
        redactionProfiles: redactionProfiles ?? {},
        maskingProfiles: maskingProfiles ?? {},
      },
    },
  ];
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

  const draftCard = (
    <Card
      {...withHelpId({
        title: 'Create or update processing assets',
        subtitle: 'Keep one reusable processing or privacy draft in focus, then use library and preview evidence as supporting surfaces below.',
        className: AUTHORING_WORKSPACE_CARD_CLASS,
      }, 'enrichment-profiles')}
    >
      <section className={AUTHORING_STAGE_CLASS}>
        <div className="min-w-0">
          <p className={EYEBROW_CLASS}>Processing asset draft</p>
          <h3>Build one reusable processing asset before it joins the live transform library</h3>
          <p className={BODY_TEXT_CLASS}>
            Keep enrichment, processor, and privacy authoring centered here. The library and privacy preview move below
            as supporting evidence so you can follow one asset from JSON to review without three parallel workspaces competing.
          </p>
        </div>
        <div className="min-w-0">
          <p className={EYEBROW_CLASS}>Draft scope</p>
          <KeyValueList
            entries={[
              { label: 'Selected asset', value: draftKindLabel },
              { label: 'Asset name', value: draft.name.trim() || 'Not set yet' },
              { label: 'Merge model', value: 'Live config + one processing draft' },
            ]}
          />
        </div>
      </section>

      <div className={PRIMARY_COLUMN_CLASS}>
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

        <DisclosureSection
          className={PREVIEW_DISCLOSURE_CLASS}
          defaultOpen={Boolean(preview?.error)}
          meta={previewStatus}
          openLabel="Show processing preview"
          closeLabel="Hide processing preview"
          summary="Review the merged processing config before you export YAML, apply it, or run the privacy preview."
          title="Preview"
        >
          {preview?.error ? (
            <Notice tone="danger">{preview.error}</Notice>
          ) : preview ? (
            <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={JSON.stringify(preview.config, null, 2)} />
          ) : (
            <Notice tone="info">Fill in the processing asset to generate a merged config preview here before you apply it.</Notice>
          )}
        </DisclosureSection>
      </div>

      <div className={WORKFLOW_ACTION_ROW_CLASS}>
        <Button busy={applyMutation.isPending} tone="primary" disabled={!preview || !!preview.error} onClick={applyDraft}>
          Apply processing config
        </Button>
        <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'plugcore-processing-draft.yaml') : undefined}>
          Export YAML
        </Button>
      </div>
    </Card>
  );

  const libraryCard = (
    <Card
      {...withHelpId({
        title: 'Processing library',
        subtitle: 'Review the live enrichment and privacy assets as supporting reference while the active draft and review stay above.',
        className: AUTHORING_WORKSPACE_CARD_CLASS,
      }, 'enrichment-profiles')}
    >
      {totalProcessingAssets === 0 ? (
        <EmptyState
          title="No reusable processing assets live yet."
          message="Create an enrichment, processor, redaction, or masking asset above to start building the transform library."
        />
      ) : (
        <div className={LIBRARY_SHELL_CLASS}>
          {processingLibrarySections.map((section) => (
            <section key={section.key} className={LIBRARY_ROW_CLASS}>
              <div className={LIBRARY_ROW_HEAD_CLASS}>
                <div className={LIBRARY_ROW_COPY_CLASS}>
                  <h3>{section.title}</h3>
                  <p className={BODY_TEXT_CLASS}>{section.summary}</p>
                </div>
                <div className={LIBRARY_ROW_META_CLASS}>
                  <p className={EYEBROW_CLASS}>{section.count} live</p>
                  <p className={BODY_TEXT_CLASS}>Supporting reference</p>
                </div>
              </div>

              {section.items.length > 0 ? (
                <div className="grid gap-2">
                  {section.items.map((item) => (
                    <div key={item.key} className={LIST_ROW_CLASS}>
                      <div className={LIST_ROW_WRAP_CLASS}>
                        <strong>{item.name}</strong>
                        <p className={BODY_TEXT_CLASS}>{item.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Notice tone="info">No {section.title.toLowerCase()} are configured yet.</Notice>
              )}

              <DisclosureSection
                className={PREVIEW_PANEL_CLASS}
                defaultOpen={false}
                openLabel="Show resolved JSON"
                closeLabel="Hide resolved JSON"
                meta={`${section.count} live`}
                summary="Open the raw JSON only when you need to verify exact runtime shape or seed a new draft."
                title="Resolved JSON"
              >
                {section.count > 0 ? (
                  <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={JSON.stringify(section.previewValue, null, 2)} />
                ) : (
                  <Notice tone="info">There is no live JSON to review for this library section yet.</Notice>
                )}
              </DisclosureSection>
            </section>
          ))}
        </div>
      )}
    </Card>
  );

  const privacyPreviewCard = (
    <Card
      {...withHelpId({
        title: 'Privacy preview',
        subtitle: 'Run a safe before/after preview after the draft reads clearly, without letting the preview editor compete equally with the main authoring workspace.',
        className: AUTHORING_WORKSPACE_CARD_CLASS,
      }, 'privacy-preview')}
    >
      <div className={PREVIEW_SHELL_CLASS}>
        <section className={AUTHORING_STAGE_CLASS}>
          <div className="min-w-0">
            <p className={EYEBROW_CLASS}>Preview evidence</p>
            <h3>Test one recent or guided event against the draft you are reviewing</h3>
            <p className={BODY_TEXT_CLASS}>
              The privacy preview stays secondary to the asset draft. Use it to confirm field-level behavior once the
              merged config already reads clearly in the authoring workspace above.
            </p>
          </div>
          <div className="min-w-0">
            <p className={EYEBROW_CLASS}>Preview mode</p>
            <KeyValueList
              entries={[
                { label: 'Source', value: privacySource === 'recent' ? 'Recent event' : 'Guided sample' },
                { label: 'Config override', value: preview && !preview.error ? 'Using current draft' : 'Using live config only' },
                { label: 'Recent events', value: recentEventsQuery.isError ? 'Unavailable' : 'Available' },
              ]}
            />
            <div className={WORKFLOW_ACTION_ROW_CLASS}>
              <Button busy={privacyMutation.isPending} tone="primary" onClick={() => privacyMutation.mutate()}>
                {privacyMutation.isPending ? 'Running...' : 'Run privacy preview'}
              </Button>
            </div>
          </div>
        </section>

        {recentEventsQuery.isError ? (
          <Notice tone="warning">Recent events are unavailable right now. Switch to the guided sample to keep reviewing privacy behavior.</Notice>
        ) : null}

        <DisclosureSection
          className={PREVIEW_DISCLOSURE_CLASS}
          defaultOpen={false}
          meta={privacySource === 'recent' ? 'Recent event mode' : 'Guided sample mode'}
          openLabel="Edit preview source"
          closeLabel="Hide preview source"
          summary="Choose whether the preview should start from a captured event or from a guided sample you can edit directly."
          title="Preview source and sample"
        >
          <div className={PREVIEW_EDITOR_CLASS}>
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
        </DisclosureSection>
      </div>

      {privacyMutation.data ? (
        <div className={PREVIEW_GRID_CLASS}>
          <section className={PREVIEW_PANEL_CLASS}>
            <div className={PREVIEW_PANEL_HEAD_CLASS}>
              <div>
                <h3>Before</h3>
              </div>
            </div>
            <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.before, null, 2)} />
          </section>
          <section className={PREVIEW_PANEL_CLASS}>
            <div className={PREVIEW_PANEL_HEAD_CLASS}>
              <div>
                <h3>After</h3>
              </div>
            </div>
            <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.after, null, 2)} />
          </section>
          <section className={PREVIEW_PANEL_CLASS}>
            <div className={PREVIEW_PANEL_HEAD_CLASS}>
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
  );

  return (
    <AuthoringPageTemplate
      header={(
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
      )}
      lead={(
        <AuthoringLeadBand
          eyebrow="Processing authoring"
          title="Author one reusable transform or privacy asset at a time"
          summary="Keep the active processing draft in one dominant workspace, then use the live library and privacy preview as supporting evidence after the merged config already reads clearly."
          stats={[
            {
              label: 'Enrichment profiles',
              value: enrichmentProfileCount,
              detail: 'Static fields and shared context operators can attach without duplicating them across channels.',
            },
            {
              label: 'Processor templates',
              value: processorTemplateCount,
              detail: 'Reusable processor chains the runtime can resolve into the effective enrichment pipeline.',
            },
            {
              label: 'Privacy profiles',
              value: privacyProfileCount,
              detail: 'Redaction and masking assets that keep the event stream safe before delivery leaves the sidecar.',
            },
          ]}
          sideEyebrow="Current draft"
          sideTitle="Keep the transform story traceable"
          sideSummary="Asset type, name, merged-config review, and privacy-preview evidence should all point to the same processing change before you apply it."
          sideFacts={[
            { label: 'Selected asset', value: draftKindLabel },
            { label: 'Asset name', value: draft.name.trim() || 'Not set yet' },
            { label: 'Preview status', value: previewStatus },
            { label: 'Library footprint', value: totalProcessingAssets > 0 ? `${totalProcessingAssets} live assets` : 'Library is still empty' },
          ]}
        />
      )}
      bodyClassName={WORKFLOW_LAYOUT_CLASS}
      mainClassName="grid gap-4"
      main={!config ? (
        <EmptyState
          actions={pluginQuery.isError ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading processing config</Button> : undefined}
          title={pluginQuery.isLoading ? 'Loading processing config.' : 'Logging config unavailable.'}
          message="PlugCore has not exposed the current logging config yet."
          tone={pluginQuery.isLoading ? 'loading' : 'error'}
        />
      ) : draftCard}
      rail={config ? (
        <AuthoringGuide
          eyebrow="Apply Path"
          title="Draft processing assets"
          summary="Build one reusable processing asset at a time, preview the merged logging config, then commit it through config history once it looks right."
          className="border-t-0"
          collapsible
          defaultOpen={false}
          openLabel="Show processing guide"
          closeLabel="Hide processing guide"
          facts={[
            { label: 'Selected kind', value: draftKindLabel },
            { label: 'Asset name', value: draft.name.trim() || 'Not set yet' },
            { label: 'Preview status', value: previewStatus },
            { label: 'Privacy preview', value: privacySource === 'recent' ? 'Recent event mode' : 'Guided sample mode' },
            { label: 'Library scope', value: totalProcessingAssets > 0 ? `${totalProcessingAssets} live assets` : 'No live assets yet' },
          ]}
        >
          {preview?.error ? (
            <Notice tone="danger">{preview.error}</Notice>
          ) : preview ? (
            <Notice tone="info">Review the merged processing config inside the draft workspace before you apply it.</Notice>
          ) : (
            <Notice tone="info">
              Keep reusable processors and privacy assets focused. Smaller building blocks make it easier to trace
              why a field appeared, disappeared, or changed in the final event stream.
            </Notice>
          )}
        </AuthoringGuide>
      ) : undefined}
      sections={config ? (
        <div className={SECTIONS_STACK_CLASS}>
          {libraryCard}
          {privacyPreviewCard}
        </div>
      ) : undefined}
    />
  );
}
