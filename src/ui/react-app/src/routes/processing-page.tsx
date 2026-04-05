import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { AuthoringGuide, AuthoringLeadBand, AuthoringSection } from '../components/authoring.js';
import { AuthoringPageTemplate } from '../components/page-templates.js';
import {
  Button,
  Card,
  CodeBlock,
  EmptyState,
  Field,
  Notice,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { api, recentEventsQueryOptions } from '../lib/api.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  EYEBROW_CLASS,
  INLINE_META_CLASS,
  MUTED_COPY_CLASS,
  SECTION_TITLE_CLASS,
  SURFACE_CARD_CLASS,
} from '../lib/ui-classnames.js';

type ProcessingKind = 'enrichment-profile' | 'processor-template' | 'redaction-profile' | 'masking-profile';

interface ProcessingDraft {
  kind: ProcessingKind;
  name: string;
  json: string;
  changeSummary: string;
}

interface ProcessingLibraryItem {
  key: string;
  title: string;
  name: string;
  detail: string;
  kind: ProcessingKind;
  kindLabel: string;
  value: Record<string, unknown>;
}

interface ProcessingLibrarySection {
  key: string;
  title: string;
  summary: string;
  count: number;
  emptyMessage: string;
  items: ProcessingLibraryItem[];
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

const ACTIVE_CARD_CLASS = `${SURFACE_CARD_CLASS} min-w-0 [&_[data-slot=card-content]]:gap-6`;
const ACTIVE_HEADER_CLASS = 'grid gap-3 border-b border-[var(--border-subtle)] pb-4';
const LIBRARY_HEADER_CLASS = 'flex flex-wrap items-start justify-between gap-4';
const LIBRARY_COPY_CLASS = 'grid min-w-0 gap-2';
const LIBRARY_SECTION_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0';
const LIBRARY_ROW_CLASS = 'grid gap-3 border-t border-[var(--border-subtle)] py-4 first:border-t-0 first:pt-0';
const LIBRARY_ROW_HEADER_CLASS = 'flex flex-wrap items-start justify-between gap-4';
const LIBRARY_ROW_TITLE_CLASS = 'flex flex-wrap items-center gap-2';
const LIBRARY_ROW_ACTIONS_CLASS = `${BUTTON_ROW_CLASS} items-start justify-start min-[960px]:justify-end`;
const PREVIEW_SECTION_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4';
const PREVIEW_GRID_CLASS = 'grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]';

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

function countEntries(value: Record<string, unknown> | undefined): number {
  return Object.keys(value ?? {}).length;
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

function createProcessingDraftFromItem(item: ProcessingLibraryItem): ProcessingDraft {
  return {
    kind: item.kind,
    name: item.name,
    json: JSON.stringify(item.value, null, 2),
    changeSummary: `Updated ${item.title}`,
  };
}

export function ProcessingPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const recentEventsQuery = useQuery(recentEventsQueryOptions(40));
  const applyMutation = useApplyLoggingConfigMutation();
  const { pushToast } = useOperatorUiState();
  const [draft, setDraft] = useState<ProcessingDraft>(DEFAULT_PROCESSING_DRAFT);
  const [activePanel, setActivePanel] = useState<'draft' | 'review' | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ProcessingLibraryItem | null>(null);
  const [showPrivacyPreview, setShowPrivacyPreview] = useState(false);
  const [privacySource, setPrivacySource] = useState<'recent' | 'sample'>('sample');
  const [privacySeq, setPrivacySeq] = useState('');
  const [privacySample, setPrivacySample] = useState<PrivacySampleDraft>(DEFAULT_PRIVACY_SAMPLE);

  const config = pluginQuery.data?.config as Record<string, unknown> | undefined;
  const preview = useMemo(() => (config ? applyProcessingDraft(config, draft) : null), [config, draft]);
  const templates = (config?.templates as Record<string, unknown> | undefined) ?? {};
  const enrichmentProfiles = (templates.enrichmentProfiles as Record<string, unknown> | undefined) ?? {};
  const processorTemplates = (templates.processors as Record<string, unknown> | undefined) ?? {};
  const redactionProfiles = (templates.redactionProfiles as Record<string, unknown> | undefined) ?? {};
  const maskingProfiles = (templates.maskingProfiles as Record<string, unknown> | undefined) ?? {};
  const enrichmentProfileCount = countEntries(enrichmentProfiles);
  const processorTemplateCount = countEntries(processorTemplates);
  const privacyProfileCount = countEntries(redactionProfiles) + countEntries(maskingProfiles);
  const totalProcessingAssets = enrichmentProfileCount + processorTemplateCount + privacyProfileCount;

  const processingLibrarySections = useMemo<ProcessingLibrarySection[]>(() => [
    {
      key: 'enrichment',
      title: 'Enrichment profiles',
      summary: 'Static fields and shared context operators can attach without duplicating them across channels.',
      count: enrichmentProfileCount,
      emptyMessage: 'No enrichment profiles are configured yet.',
      items: Object.keys(enrichmentProfiles).map((name) => ({
        key: `enrichment-${name}`,
        title: name,
        name,
        detail: 'Reusable enrichment profile.',
        kind: 'enrichment-profile' as ProcessingKind,
        kindLabel: getProcessingKindLabel('enrichment-profile'),
        value: enrichmentProfiles[name] as Record<string, unknown>,
      })),
    },
    {
      key: 'processors',
      title: 'Processor templates',
      summary: 'Reusable processor chains the runtime can resolve into the effective enrichment pipeline.',
      count: processorTemplateCount,
      emptyMessage: 'No processor templates are configured yet.',
      items: Object.keys(processorTemplates).map((name) => ({
        key: `processor-${name}`,
        title: name,
        name,
        detail: 'Reusable processor template.',
        kind: 'processor-template' as ProcessingKind,
        kindLabel: getProcessingKindLabel('processor-template'),
        value: processorTemplates[name] as Record<string, unknown>,
      })),
    },
    {
      key: 'privacy',
      title: 'Privacy profiles',
      summary: 'Redaction and masking assets that protect data before it leaves the sidecar.',
      count: privacyProfileCount,
      emptyMessage: 'No privacy profiles are configured yet.',
      items: [
        ...Object.keys(redactionProfiles).map((name) => ({
          key: `redaction-${name}`,
          title: name,
          name,
          detail: 'Reusable redaction profile.',
          kind: 'redaction-profile' as ProcessingKind,
          kindLabel: getProcessingKindLabel('redaction-profile'),
          value: redactionProfiles[name] as Record<string, unknown>,
        })),
        ...Object.keys(maskingProfiles).map((name) => ({
          key: `masking-${name}`,
          title: name,
          name,
          detail: 'Reusable masking profile.',
          kind: 'masking-profile' as ProcessingKind,
          kindLabel: getProcessingKindLabel('masking-profile'),
          value: maskingProfiles[name] as Record<string, unknown>,
        })),
      ],
    },
  ], [enrichmentProfileCount, enrichmentProfiles, maskingProfiles, privacyProfileCount, processorTemplateCount, processorTemplates, redactionProfiles]);

  const draftKindLabel = getProcessingKindLabel(draft.kind);
  const draftPreviewStatus = preview?.error
    ? 'Needs fixes'
    : preview
      ? 'Ready to apply'
      : 'Waiting for draft input';
  const activeFocusLabel = activePanel === 'draft'
    ? 'Draft open'
    : activePanel === 'review'
      ? 'Review open'
      : showPrivacyPreview
        ? 'Privacy preview open'
        : 'Library only';
  const activeAssetLabel = activePanel === 'draft'
    ? draft.name.trim() || draftKindLabel
    : activePanel === 'review'
      ? reviewTarget?.title ?? 'No asset selected'
      : showPrivacyPreview
        ? privacySource === 'recent' ? 'Recent event preview' : 'Guided sample preview'
        : 'No asset selected';
  const activeConfigOverride = activePanel === 'draft' && preview && !preview.error
    ? preview.config
    : undefined;

  const setDraftValue = <Key extends keyof ProcessingDraft>(key: Key, value: ProcessingDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const setPrivacySampleValue = <Key extends keyof PrivacySampleDraft>(
    key: Key,
    value: PrivacySampleDraft[Key],
  ) => {
    setPrivacySample((current) => ({ ...current, [key]: value }));
  };

  const openNewDraft = (kind: ProcessingKind = DEFAULT_PROCESSING_DRAFT.kind) => {
    setDraft({ ...DEFAULT_PROCESSING_DRAFT, kind });
    setReviewTarget(null);
    setActivePanel('draft');
  };

  const openDraftFromItem = (item: ProcessingLibraryItem) => {
    setDraft(createProcessingDraftFromItem(item));
    setReviewTarget(null);
    setActivePanel('draft');
  };

  const openReviewForItem = (item: ProcessingLibraryItem) => {
    setReviewTarget(item);
    setActivePanel('review');
  };

  const closeActivePanel = () => {
    setActivePanel(null);
    setReviewTarget(null);
  };

  const closeAllPanels = () => {
    closeActivePanel();
    setShowPrivacyPreview(false);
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
      closeAllPanels();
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
          configOverride: activeConfigOverride,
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
        configOverride: activeConfigOverride,
      });
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Privacy preview failed', 'error');
    },
    onSuccess: () => {
      pushToast('Privacy preview ready.', 'success');
    },
  });

  const draftCard = activePanel === 'draft' ? (
    <Card
      {...withHelpId({
        title: 'Create or update processing assets',
        subtitle: 'Open one focused processing draft only when you are actively changing an enrichment, processor, redaction, or masking asset.',
        className: ACTIVE_CARD_CLASS,
      }, 'enrichment-profiles')}
    >
      <div className={ACTIVE_HEADER_CLASS}>
        <div>
          <p className={EYEBROW_CLASS}>Active draft</p>
          <h2 className={SECTION_TITLE_CLASS}>Keep one processing asset in focus</h2>
          <p className={MUTED_COPY_CLASS}>
            Start from the live library, then open a draft only for the asset you are naming, shaping, and validating
            through config history.
          </p>
        </div>
      </div>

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

      {!isProcessingDraftPristine(draft) ? (
        <section className={PREVIEW_SECTION_CLASS}>
          <div className={LIBRARY_COPY_CLASS}>
            <p className={EYEBROW_CLASS}>Merged review</p>
            <h3 className={SECTION_TITLE_CLASS}>Check the resolved processing config before you apply it</h3>
            <p className={BODY_TEXT_CLASS}>
              Keep the merged preview secondary to the draft. Review it once the reusable asset itself reads clearly.
            </p>
          </div>
          {preview?.error ? (
            <Notice tone="danger">{preview.error}</Notice>
          ) : preview ? (
            <CodeBlock language="json" value={JSON.stringify(preview.config, null, 2)} />
          ) : null}
        </section>
      ) : null}

      <div className={BUTTON_ROW_CLASS}>
        <Button busy={applyMutation.isPending} tone="primary" disabled={!preview || !!preview.error} onClick={applyDraft}>
          Apply processing config
        </Button>
        <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'plugcore-processing-draft.yaml') : undefined}>
          Export YAML
        </Button>
        <Button onClick={() => setShowPrivacyPreview((current) => !current)}>
          {showPrivacyPreview ? 'Hide privacy preview' : 'Open privacy preview'}
        </Button>
        <Button onClick={closeActivePanel}>Back to library</Button>
      </div>
    </Card>
  ) : null;

  const reviewCard = activePanel === 'review' && reviewTarget ? (
    <Card
      {...withHelpId({
        title: 'Review processing JSON',
        subtitle: 'Inspect one live processing asset before you branch a focused draft or run privacy checks against it.',
        className: ACTIVE_CARD_CLASS,
      }, getProcessingDraftHelpId(reviewTarget.kind))}
    >
      <div className={ACTIVE_HEADER_CLASS}>
        <div>
          <p className={EYEBROW_CLASS}>{reviewTarget.kindLabel}</p>
          <h2 className={SECTION_TITLE_CLASS}>{reviewTarget.title}</h2>
          <p className={MUTED_COPY_CLASS}>{reviewTarget.detail}</p>
        </div>
      </div>

      <CodeBlock language="json" value={JSON.stringify(reviewTarget.value, null, 2)} />

      <div className={BUTTON_ROW_CLASS}>
        <Button tone="primary" onClick={() => openDraftFromItem(reviewTarget)}>Edit draft</Button>
        <Button onClick={() => setShowPrivacyPreview(true)}>Open privacy preview</Button>
        <Button onClick={closeActivePanel}>Back to library</Button>
      </div>
    </Card>
  ) : null;

  const libraryCard = (
    <Card
      {...withHelpId({
        title: 'Processing library',
        subtitle: 'Scan the live enrichment, processor, and privacy assets first, then open focused editors or previews only for the asset you are actively changing.',
        className: ACTIVE_CARD_CLASS,
      }, 'enrichment-profiles')}
    >
      <div className={LIBRARY_HEADER_CLASS}>
        <div className={LIBRARY_COPY_CLASS}>
          <p className={EYEBROW_CLASS}>Library-first workflow</p>
          <h2 className={SECTION_TITLE_CLASS}>Start from the live transform inventory</h2>
          <p className={MUTED_COPY_CLASS}>
            Processing should read like a managed library, not a stack of blank editors. Compare the live assets first,
            then open the editor or privacy preview only when you are actively validating one change.
          </p>
        </div>
        <div className={BUTTON_ROW_CLASS}>
          <Button tone="primary" onClick={() => openNewDraft()}>
            Create processing asset
          </Button>
          <Button onClick={() => setShowPrivacyPreview((current) => !current)}>
            {showPrivacyPreview ? 'Hide privacy preview' : 'Open privacy preview'}
          </Button>
          {(activePanel || showPrivacyPreview) ? <Button onClick={closeAllPanels}>Close active panels</Button> : null}
        </div>
      </div>

      {totalProcessingAssets === 0 ? (
        <EmptyState
          actions={<Button tone="primary" onClick={() => openNewDraft()}>Create processing asset</Button>}
          title="No reusable processing assets live yet."
          message="Create an enrichment, processor, redaction, or masking asset when you are ready to add the first reusable building block."
        />
      ) : (
        <div className="grid gap-5">
          {processingLibrarySections.map((section) => (
            <section key={section.key} className={LIBRARY_SECTION_CLASS}>
              <div className={LIBRARY_HEADER_CLASS}>
                <div className={LIBRARY_COPY_CLASS}>
                  <p className={EYEBROW_CLASS}>{section.count} live</p>
                  <h3 className={SECTION_TITLE_CLASS}>{section.title}</h3>
                  <p className={BODY_TEXT_CLASS}>{section.summary}</p>
                </div>
              </div>

              {section.items.length > 0 ? (
                <div className="grid gap-2">
                  {section.items.map((item) => (
                    <article key={item.key} className={LIBRARY_ROW_CLASS}>
                      <div className={LIBRARY_ROW_HEADER_CLASS}>
                        <div className={LIBRARY_COPY_CLASS}>
                          <div className={LIBRARY_ROW_TITLE_CLASS}>
                            <h4 className={SECTION_TITLE_CLASS}>{item.title}</h4>
                            <span className={INLINE_META_CLASS}>{item.kindLabel}</span>
                          </div>
                          <p className={BODY_TEXT_CLASS}>{item.detail}</p>
                        </div>
                        <div className={LIBRARY_ROW_ACTIONS_CLASS}>
                          <Button onClick={() => openDraftFromItem(item)}>Edit draft</Button>
                          <Button tone="ghost" onClick={() => openReviewForItem(item)}>Review JSON</Button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <Notice tone="info">{section.emptyMessage}</Notice>
              )}
            </section>
          ))}
        </div>
      )}
    </Card>
  );

  const privacyPreviewCard = showPrivacyPreview ? (
    <Card
      {...withHelpId({
        title: 'Privacy preview',
        subtitle: 'Run a safe before/after comparison only when you are actively validating a processing change.',
        className: ACTIVE_CARD_CLASS,
      }, 'privacy-preview')}
    >
      <div className={ACTIVE_HEADER_CLASS}>
        <div>
          <p className={EYEBROW_CLASS}>Preview evidence</p>
          <h2 className={SECTION_TITLE_CLASS}>Compare one event before and after your privacy policy</h2>
          <p className={MUTED_COPY_CLASS}>
            Keep the preview off the page until you need it. When it is open, it should validate one concrete change,
            not compete with the full library scan.
          </p>
        </div>
        <div className="grid gap-3">
          <p className={EYEBROW_CLASS}>Preview mode</p>
          <p className={BODY_TEXT_CLASS}>
            {privacySource === 'recent' ? 'Recent event' : 'Guided sample'} {activeConfigOverride ? 'with current draft override' : 'using live config'}
          </p>
          <div className={BUTTON_ROW_CLASS}>
            <Button busy={privacyMutation.isPending} tone="primary" onClick={() => privacyMutation.mutate()}>
              {privacyMutation.isPending ? 'Running...' : 'Run privacy preview'}
            </Button>
            <Button onClick={() => setShowPrivacyPreview(false)}>Hide preview</Button>
          </div>
        </div>
      </div>

      {recentEventsQuery.isError ? (
        <Notice tone="warning">Recent events are unavailable right now. Switch to the guided sample to keep reviewing privacy behavior.</Notice>
      ) : null}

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
            summary="Keep request headers, response headers, and state in one place so you can quickly see which sources redaction and masking inspect."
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

      {privacyMutation.data ? (
        <div className={PREVIEW_GRID_CLASS}>
          <section className={PREVIEW_SECTION_CLASS}>
            <div className={LIBRARY_COPY_CLASS}>
              <h3 className={SECTION_TITLE_CLASS}>Before</h3>
            </div>
            <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.before, null, 2)} />
          </section>
          <section className={PREVIEW_SECTION_CLASS}>
            <div className={LIBRARY_COPY_CLASS}>
              <h3 className={SECTION_TITLE_CLASS}>After</h3>
            </div>
            <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.after, null, 2)} />
          </section>
          <section className={PREVIEW_SECTION_CLASS}>
            <div className={LIBRARY_COPY_CLASS}>
              <h3 className={SECTION_TITLE_CLASS}>Changes</h3>
            </div>
            <CodeBlock language="json" value={JSON.stringify(privacyMutation.data.changes, null, 2)} />
          </section>
        </div>
      ) : (
        <Notice tone="info">Run a privacy preview to compare the raw event, the protected event, and the exact field-level changes here.</Notice>
      )}
    </Card>
  ) : null;

  const rail = (activePanel || showPrivacyPreview) ? (
    <AuthoringGuide
      eyebrow="Current focus"
      title={activePanel === 'draft'
        ? 'Processing asset draft'
        : activePanel === 'review'
          ? 'Processing JSON review'
          : 'Privacy preview'}
      summary={activePanel === 'draft'
        ? 'Keep the draft narrow: one reusable asset, one merged review, and one config-history apply step.'
        : activePanel === 'review'
          ? 'Inspect the live JSON, then branch a focused draft only if you need to revise that specific processing asset.'
          : 'Compare one event before and after your privacy policy without leaving the route in an always-open preview state.'}
      className="border-t-0 px-[var(--route-content-inline)] py-4"
      facts={[
        { label: 'Active pane', value: activeFocusLabel },
        { label: 'Current asset', value: activeAssetLabel },
        { label: 'Selected kind', value: activePanel === 'draft' ? draftKindLabel : activePanel === 'review' ? reviewTarget?.kindLabel ?? 'Not set' : privacySource === 'recent' ? 'Recent event' : 'Guided sample' },
        { label: 'Preview status', value: activePanel === 'draft' ? draftPreviewStatus : showPrivacyPreview ? 'Preview on demand' : 'Library-first default' },
        { label: 'Library footprint', value: totalProcessingAssets > 0 ? `${totalProcessingAssets} live assets` : 'Library is still empty' },
      ]}
      actions={<Button onClick={closeAllPanels}>Close active panels</Button>}
    >
      {activePanel === 'draft' ? (
        preview?.error ? (
          <Notice tone="danger">{preview.error}</Notice>
        ) : (
          <Notice tone="info">Apply, export, and privacy preview stay tied to the active draft so the route keeps scanning like a library by default.</Notice>
        )
      ) : activePanel === 'review' ? (
        <Notice tone="info">Review raw JSON only for the asset you are actively inspecting. Keep the rest of the route library-first.</Notice>
      ) : (
        <Notice tone="info">Privacy preview only uses the draft override while the draft is actually open. Otherwise it falls back to the current live config.</Notice>
      )}
    </AuthoringGuide>
  ) : undefined;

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
          title="Run reusable transforms and privacy policy like a managed library"
          summary="Keep Processing scan-friendly by starting from the live asset inventory. Open focused editors and privacy comparison only when you are actively validating one change."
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
          sideEyebrow="Current focus"
          sideTitle="Only open heavy surfaces when needed"
          sideSummary="The library should stay primary. Editing, raw JSON review, and privacy preview only appear when you are actively working on one change."
          sideFacts={[
            { label: 'Active pane', value: activeFocusLabel },
            { label: 'Current asset', value: activeAssetLabel },
            { label: 'Preview status', value: activePanel === 'draft' ? draftPreviewStatus : showPrivacyPreview ? 'Preview on demand' : 'Library-first default' },
            { label: 'Privacy preview', value: showPrivacyPreview ? 'Open' : 'Hidden' },
          ]}
        />
      )}
      mainClassName="grid gap-6"
      main={!config ? (
        <EmptyState
          actions={pluginQuery.isError ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading processing config</Button> : undefined}
          title={pluginQuery.isLoading ? 'Loading processing config.' : 'Logging config unavailable.'}
          message="PlugCore has not exposed the current logging config yet."
          tone={pluginQuery.isLoading ? 'loading' : 'error'}
        />
      ) : (
        <>
          {draftCard}
          {reviewCard}
          {libraryCard}
          {privacyPreviewCard}
        </>
      )}
      rail={config ? rail : undefined}
    />
  );
}
