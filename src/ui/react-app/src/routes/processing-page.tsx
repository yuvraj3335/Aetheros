import { useQuery } from '@tanstack/react-query';
import { Children, cloneElement, isValidElement, useEffect, useMemo, useRef, useState, type JSX, type ReactElement, type ReactNode } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import {
  Button,
  ConfigViewer,
  EmptyState,
  Field,
  Notice,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { api, readApiErrorMessage, recentEventsQueryOptions } from '../lib/api.js';
import { parseJsonObject, parseJsonStringRecord, safeJsonStringify } from '../lib/format.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import type { PrivacyPreviewRequest, PrivacyPreviewResponse } from '../types/api.js';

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

const PRIVACY_PREVIEW_DEBOUNCE_MS = 300;

interface PrivacyPreviewState {
  data: PrivacyPreviewResponse | null;
  error: string | null;
  isLoading: boolean;
}

interface PrivacyPreviewResultState {
  requestKey: string;
  data: PrivacyPreviewResponse | null;
  error: string | null;
}

const DEFAULT_PRIVACY_PREVIEW_STATE: PrivacyPreviewState = {
  data: null,
  error: null,
  isLoading: false,
};

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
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

function countEntries(value: Record<string, unknown> | undefined): number {
  return Object.keys(value ?? {}).length;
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

function parseOptionalStatusCode(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 100 || parsed > 599) {
    throw new Error('Status code must be a whole number between 100 and 599');
  }

  return parsed;
}

function getRequestErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function buildPrivacyPreviewRequest(input: {
  privacySource: 'recent' | 'sample';
  privacySeq: string;
  privacySample: PrivacySampleDraft;
  activeConfigOverride: Record<string, unknown> | undefined;
}): PrivacyPreviewRequest | null {
  const { activeConfigOverride, privacySample, privacySeq, privacySource } = input;

  if (privacySource === 'recent') {
    if (!privacySeq) {
      return null;
    }

    return {
      source: { type: 'recent', seq: Number(privacySeq) },
      configOverride: activeConfigOverride,
    };
  }

  return {
    source: {
      type: 'sample',
      sample: {
        eventType: privacySample.eventType as 'http.request' | 'http.response' | 'http.error',
        channel: privacySample.channel === 'audit' ? 'audit' : 'http',
        request: {
          method: privacySample.method,
          path: privacySample.path,
          headers: parseJsonStringRecord(privacySample.requestHeaders, 'Request headers JSON') ?? {},
          body: privacySample.requestBody,
        },
        response: privacySample.eventType === 'http.request'
          ? undefined
          : {
              statusCode: parseOptionalStatusCode(privacySample.statusCode),
              headers: parseJsonStringRecord(privacySample.responseHeaders, 'Response headers JSON') ?? {},
              body: privacySample.responseBody,
            },
        state: parseJsonObject<Record<string, unknown>>(privacySample.state, 'State JSON') ?? {},
      },
    },
    configOverride: activeConfigOverride,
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
  const [privacyPreviewResult, setPrivacyPreviewResult] = useState<PrivacyPreviewResultState | null>(null);
  const privacyPreviewAbortRef = useRef<AbortController | null>(null);

  const config = pluginQuery.data?.config as Record<string, unknown> | undefined;
  const preview = useMemo(() => (config ? applyProcessingDraft(config, draft) : null), [config, draft]);
  const templates = useMemo(
    () => (config?.templates as Record<string, unknown> | undefined) ?? {},
    [config?.templates],
  );
  const enrichmentProfiles = useMemo(
    () => (templates.enrichmentProfiles as Record<string, unknown> | undefined) ?? {},
    [templates],
  );
  const processorTemplates = useMemo(
    () => (templates.processors as Record<string, unknown> | undefined) ?? {},
    [templates],
  );
  const redactionProfiles = useMemo(
    () => (templates.redactionProfiles as Record<string, unknown> | undefined) ?? {},
    [templates],
  );
  const maskingProfiles = useMemo(
    () => (templates.maskingProfiles as Record<string, unknown> | undefined) ?? {},
    [templates],
  );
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
  const waitingForRecentPrivacyEvent = showPrivacyPreview && privacySource === 'recent' && !privacySeq;
  const privacyPreviewRequestState = useMemo(() => {
    if (!showPrivacyPreview) {
      return {
        error: null,
        request: null,
        requestKey: null,
      };
    }

    try {
      const request = buildPrivacyPreviewRequest({
        privacySource,
        privacySeq,
        privacySample,
        activeConfigOverride,
      });

      return {
        error: null,
        request,
        requestKey: request ? safeJsonStringify(request) : null,
      };
    } catch (error) {
      return {
        error: getRequestErrorMessage(error, 'Privacy preview failed'),
        request: null,
        requestKey: null,
      };
    }
  }, [activeConfigOverride, privacySample, privacySeq, privacySource, showPrivacyPreview]);
  const privacyPreview = useMemo<PrivacyPreviewState>(() => {
    if (!showPrivacyPreview) {
      return DEFAULT_PRIVACY_PREVIEW_STATE;
    }

    if (privacyPreviewRequestState.error) {
      return {
        data: null,
        error: privacyPreviewRequestState.error,
        isLoading: false,
      };
    }

    if (!privacyPreviewRequestState.request || !privacyPreviewRequestState.requestKey) {
      return DEFAULT_PRIVACY_PREVIEW_STATE;
    }

    const matchingResult = privacyPreviewResult?.requestKey === privacyPreviewRequestState.requestKey
      ? privacyPreviewResult
      : null;

    return {
      data: matchingResult?.data ?? null,
      error: matchingResult?.error ?? null,
      isLoading: matchingResult == null,
    };
  }, [privacyPreviewRequestState, privacyPreviewResult, showPrivacyPreview]);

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
      pushToast(readApiErrorMessage(response.body) ?? 'Failed to apply processing config', 'error');
    }
  };

  useEffect(() => {
    if (!privacyPreviewRequestState.request || !privacyPreviewRequestState.requestKey) {
      privacyPreviewAbortRef.current?.abort();
      privacyPreviewAbortRef.current = null;
      return;
    }

    const request = privacyPreviewRequestState.request;
    const requestKey = privacyPreviewRequestState.requestKey;
    const timeoutId = window.setTimeout(() => {
      const controller = new AbortController();
      privacyPreviewAbortRef.current = controller;

      setPrivacyPreviewResult((current) => (current?.requestKey === requestKey ? null : current));

      void api.previewPrivacy(request, { signal: controller.signal })
        .then((response) => {
          if (controller.signal.aborted) {
            return;
          }

          setPrivacyPreviewResult({
            requestKey,
            data: response,
            error: null,
          });
        })
        .catch((error) => {
          if (controller.signal.aborted) {
            return;
          }

          setPrivacyPreviewResult({
            requestKey,
            data: null,
            error: getRequestErrorMessage(error, 'Failed to load privacy preview'),
          });
        })
        .finally(() => {
          if (privacyPreviewAbortRef.current === controller) {
            privacyPreviewAbortRef.current = null;
          }
        });
    }, PRIVACY_PREVIEW_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
      privacyPreviewAbortRef.current?.abort();
      privacyPreviewAbortRef.current = null;
    };
  }, [privacyPreviewRequestState]);

  // Suppress unused-variable lint for computed labels used only in future rail
  void activeFocusLabel;
  void activeAssetLabel;
  void draftPreviewStatus;

  const notices = (
    <>
      {pluginQuery.isLoading ? (
        <Notice tone="info">Loading processing config&hellip;</Notice>
      ) : pluginQuery.isError ? (
        <Notice tone="danger">
          Could not load processing config.
          <div className="mt-2 flex flex-wrap gap-2">
            <Button onClick={() => void pluginQuery.refetch()}>Retry</Button>
          </div>
        </Notice>
      ) : null}
    </>
  );

  return (
    <OperationsPageTemplate
      header={(
        <PageHeader
          title="Processing"
          subtitle="Enrichment, processors, and privacy profiles."
        />
      )}
      notices={notices}
      workspace={(
        <div className="grid gap-0">

          {/* Toolbar row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                Processing library
              </p>
              {totalProcessingAssets > 0 && (
                <p className="mt-0.5 text-[0.82rem] text-[var(--text-muted)]">
                  {totalProcessingAssets} asset{totalProcessingAssets !== 1 ? 's' : ''}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                tone="ghost"
                onClick={() => setShowPrivacyPreview((current) => !current)}
              >
                {showPrivacyPreview ? 'Hide privacy preview' : 'Privacy preview'}
              </Button>
              <Button tone="primary" onClick={() => openNewDraft()}>
                Create asset
              </Button>
            </div>
          </div>

          {/* Draft panel (inline, only when activePanel === 'draft') */}
          {activePanel === 'draft' && (
            <div className="mt-5 border-b border-[var(--border-subtle)] pb-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-5">
                <div>
                  <p className="m-0 text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                    {draftKindLabel}
                  </p>
                  <h2 className="m-0 mt-1 text-[1.05rem] font-[620] leading-[1.2] tracking-[-0.025em] text-[var(--text)]">
                    {draft.name.trim() || 'New asset'}
                  </h2>
                </div>
                <Button tone="ghost" onClick={closeActivePanel}>Back</Button>
              </div>

              <div className="grid gap-x-8 gap-y-5 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                {/* Left: fields */}
                <div className="grid content-start gap-4">
                  <FormField label="Kind">
                    <SelectInput
                      value={draft.kind}
                      onChange={(event) => setDraftValue('kind', event.currentTarget.value as ProcessingKind)}
                    >
                      <option value="enrichment-profile">Enrichment profile</option>
                      <option value="processor-template">Processor template</option>
                      <option value="redaction-profile">Redaction profile</option>
                      <option value="masking-profile">Masking profile</option>
                    </SelectInput>
                  </FormField>
                  <FormField label="Name">
                    <TextInput
                      value={draft.name}
                      onChange={(event) => setDraftValue('name', event.currentTarget.value)}
                    />
                  </FormField>
                  <FormField label="Change summary">
                    <TextInput
                      value={draft.changeSummary}
                      onChange={(event) => setDraftValue('changeSummary', event.currentTarget.value)}
                    />
                  </FormField>
                  <FormField label="Template / profile JSON">
                    <TextArea
                      className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                      rows={14}
                      value={draft.json}
                      onChange={(event) => setDraftValue('json', event.currentTarget.value)}
                      placeholder='{"staticFields":{"team":"payments"}}'
                    />
                  </FormField>
                </div>

                {/* Right: merged preview */}
                <div className="grid content-start gap-3">
                  <ConfigViewer
                    title="Merged preview"
                    meta="JSON"
                    value={preview && !preview.error ? JSON.stringify(preview.config, null, 2) : undefined}
                    error={preview?.error}
                    empty="Fill in the draft to see a merged config preview."
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4">
                <Button
                  busy={applyMutation.isPending}
                  tone="primary"
                  disabled={!preview || !!preview.error}
                  onClick={() => void applyDraft()}
                >
                  Apply
                </Button>
                <Button
                  disabled={!preview || !!preview.error}
                  onClick={() => preview && !preview.error
                    ? downloadLoggingConfig(preview.config as never, 'aetheros-processing-draft.yaml')
                    : undefined}
                >
                  Export YAML
                </Button>
              </div>
            </div>
          )}

          {/* Review panel (inline, only when activePanel === 'review' && reviewTarget) */}
          {activePanel === 'review' && reviewTarget && (
            <div className="mt-5 border-b border-[var(--border-subtle)] pb-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                    {reviewTarget.kindLabel}
                  </p>
                  <h2 className="m-0 mt-0.5 text-[0.95rem] font-[600] leading-[1.25] tracking-[-0.02em] text-[var(--text)]">
                    {reviewTarget.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <Button tone="primary" onClick={() => openDraftFromItem(reviewTarget)}>Edit</Button>
                  <Button tone="ghost" onClick={closeActivePanel}>Close</Button>
                </div>
              </div>
              <div className="mt-4">
                <ConfigViewer
                  title={reviewTarget.title}
                  meta="JSON"
                  value={JSON.stringify(reviewTarget.value, null, 2)}
                />
              </div>
            </div>
          )}

          {/* Privacy preview (collapsed secondary panel below library) */}
          {showPrivacyPreview && (
            <div className="mt-5 border-b border-[var(--border-subtle)] pb-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                  Privacy preview
                </p>
                <Button tone="ghost" onClick={() => setShowPrivacyPreview(false)}>Close</Button>
              </div>

              <div className="mt-4 grid gap-4">
                {/* Source selector */}
                <div className="grid gap-3 min-[640px]:grid-cols-2">
                  <Field {...withHelpId({ label: 'Source' }, 'privacy-preview')}>
                    <SelectInput
                      value={privacySource}
                      onChange={(event) => setPrivacySource(event.currentTarget.value as 'recent' | 'sample')}
                    >
                      <option value="sample">Guided sample</option>
                      <option value="recent">Recent event</option>
                    </SelectInput>
                  </Field>
                  {privacySource === 'recent' && (
                    <Field {...withHelpId({ label: 'Event' }, 'privacy-preview')}>
                      <SelectInput
                        value={privacySeq}
                        onChange={(event) => setPrivacySeq(event.currentTarget.value)}
                      >
                        <option value="">Choose an event</option>
                        {(recentEventsQuery.data?.events ?? []).map((entry) => (
                          <option key={entry.seq} value={String(entry.seq)}>
                            #{entry.seq} {entry.method} {entry.path} [{entry.eventType}]
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                  )}
                </div>

                {/* Sample fields (only when source === 'sample') */}
                {privacySource === 'sample' && (
                  <div className="grid gap-3 min-[640px]:grid-cols-2">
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
                      <TextInput
                        value={privacySample.method}
                        onChange={(event) => setPrivacySampleValue('method', event.currentTarget.value)}
                      />
                    </Field>
                    <Field {...withHelpId({ label: 'Path' }, 'privacy-preview')}>
                      <TextInput
                        value={privacySample.path}
                        onChange={(event) => setPrivacySampleValue('path', event.currentTarget.value)}
                      />
                    </Field>
                    <Field {...withHelpId({ label: 'Status code' }, 'privacy-preview')}>
                      <TextInput
                        value={privacySample.statusCode}
                        onChange={(event) => setPrivacySampleValue('statusCode', event.currentTarget.value)}
                      />
                    </Field>
                    <Field {...withHelpId({ label: 'Request headers' }, 'privacy-preview')}>
                      <TextArea
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={3}
                        value={privacySample.requestHeaders}
                        onChange={(event) => setPrivacySampleValue('requestHeaders', event.currentTarget.value)}
                      />
                    </Field>
                    <Field {...withHelpId({ label: 'Request body' }, 'privacy-preview')}>
                      <TextArea
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={3}
                        value={privacySample.requestBody}
                        onChange={(event) => setPrivacySampleValue('requestBody', event.currentTarget.value)}
                      />
                    </Field>
                    <Field {...withHelpId({ label: 'Response headers' }, 'privacy-preview')}>
                      <TextArea
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={3}
                        value={privacySample.responseHeaders}
                        onChange={(event) => setPrivacySampleValue('responseHeaders', event.currentTarget.value)}
                      />
                    </Field>
                    <Field {...withHelpId({ label: 'Response body' }, 'privacy-preview')}>
                      <TextArea
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={3}
                        value={privacySample.responseBody}
                        onChange={(event) => setPrivacySampleValue('responseBody', event.currentTarget.value)}
                      />
                    </Field>
                    <Field {...withHelpId({ label: 'State' }, 'privacy-preview')}>
                      <TextArea
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={3}
                        value={privacySample.state}
                        onChange={(event) => setPrivacySampleValue('state', event.currentTarget.value)}
                      />
                    </Field>
                  </div>
                )}

                {privacyPreview.error ? (
                  <Notice tone="danger">{privacyPreview.error}</Notice>
                ) : privacyPreview.isLoading ? (
                  <Notice tone="info">Refreshing privacy preview&hellip;</Notice>
                ) : waitingForRecentPrivacyEvent ? (
                  <Notice tone="info">Choose a recent event to preview privacy changes.</Notice>
                ) : null}

                {/* Results */}
                {privacyPreview.data ? (
                  <div className="grid gap-4 min-[960px]:grid-cols-3">
                    <ConfigViewer title="Before" meta="JSON" value={JSON.stringify(privacyPreview.data.before, null, 2)} />
                    <ConfigViewer title="After" meta="JSON" value={JSON.stringify(privacyPreview.data.after, null, 2)} />
                    <ConfigViewer title="Changes" meta="JSON" value={JSON.stringify(privacyPreview.data.changes, null, 2)} />
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Library (always visible if config loaded) */}
          {!config ? (
            <div className="mt-5">
              <EmptyState
                actions={pluginQuery.isError
                  ? <Button onClick={() => void pluginQuery.refetch()}>Retry</Button>
                  : undefined}
                title={pluginQuery.isLoading ? 'Loading processing config.' : 'Config unavailable.'}
                message="Aetheros has not exposed a logging config snapshot yet."
                tone={pluginQuery.isLoading ? 'loading' : 'error'}
              />
            </div>
          ) : activePanel === null && totalProcessingAssets === 0 ? (
            <div className="py-12 text-center">
              <p className="text-[0.95rem] font-[500] text-[var(--text)]">No processing assets yet</p>
              <p className="mt-1 text-[0.84rem] text-[var(--text-muted)]">
                Create an enrichment, processor, redaction, or masking asset to get started.
              </p>
              <div className="mt-4 flex justify-center">
                <Button tone="primary" onClick={() => openNewDraft()}>Create first asset</Button>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid gap-0">
              {processingLibrarySections.map((section) => (
                <section
                  key={section.key}
                  className="border-t border-[var(--border-subtle)] py-5 first:border-t-0 first:pt-0"
                >
                  <div className="mb-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                        {section.title}
                      </p>
                      {section.count > 0 && (
                        <p className="mt-0.5 text-[0.8rem] text-[var(--text-muted)]">
                          {section.count} configured
                        </p>
                      )}
                    </div>
                  </div>

                  {section.items.length === 0 ? (
                    <p className="text-[0.84rem] text-[var(--text-muted)]">{section.emptyMessage}</p>
                  ) : (
                    <div>
                      {section.items.map((item) => (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] py-3 first:border-t-0 first:pt-0"
                        >
                          <div className="min-w-0">
                            <p className="m-0 text-[0.88rem] font-[500] text-[var(--text)] truncate">{item.title}</p>
                            <p className="m-0 mt-0.5 text-[0.73rem] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                              {item.kindLabel}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <Button onClick={() => openDraftFromItem(item)}>Edit</Button>
                            <Button tone="ghost" onClick={() => openReviewForItem(item)}>View JSON</Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}

        </div>
      )}
    />
  );
}
