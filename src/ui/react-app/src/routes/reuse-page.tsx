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

type ReuseKind =
  | 'remote-http-default'
  | 'remote-otlp-default'
  | 'remote-sink-default'
  | 'template-http'
  | 'template-otlp'
  | 'template-sink'
  | 'delivery-template';

interface ReuseDraft {
  kind: ReuseKind;
  name: string;
  json: string;
  changeSummary: string;
}

interface ReuseLibraryItem {
  key: string;
  title: string;
  name: string;
  detail: string;
  actionKind: ReuseKind;
  kindLabel: string;
  value: Record<string, unknown>;
}

interface ReuseLibrarySection {
  key: string;
  title: string;
  summary: string;
  count: number;
  emptyMessage: string;
  items: ReuseLibraryItem[];
}

const DEFAULT_DRAFT: ReuseDraft = {
  kind: 'template-http',
  name: '',
  json: '',
  changeSummary: '',
};

const LIBRARY_CARD_CLASS = `${SURFACE_CARD_CLASS} min-w-0 [&_[data-slot=card-content]]:gap-6`;
const ACTIVE_CARD_CLASS = LIBRARY_CARD_CLASS;
const ACTIVE_HEADER_CLASS = 'grid gap-3 border-b border-[var(--border-subtle)] pb-4';
const LIBRARY_HEADER_CLASS = 'flex flex-wrap items-start justify-between gap-4';
const LIBRARY_COPY_CLASS = 'grid min-w-0 gap-2';
const LIBRARY_SECTION_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0';
const LIBRARY_ROW_CLASS = 'grid gap-3 border-t border-[var(--border-subtle)] py-4 first:border-t-0 first:pt-0';
const LIBRARY_ROW_HEADER_CLASS = 'flex flex-wrap items-start justify-between gap-4';
const LIBRARY_ROW_TITLE_CLASS = 'flex flex-wrap items-center gap-2';
const LIBRARY_ROW_ACTIONS_CLASS = `${BUTTON_ROW_CLASS} items-start justify-start min-[960px]:justify-end`;
const PREVIEW_SECTION_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4';

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

function countEntries(value: Record<string, unknown> | undefined): number {
  return Object.keys(value ?? {}).length;
}

function isReuseDraftPristine(draft: ReuseDraft): boolean {
  return !draft.name.trim() && !draft.json.trim() && !draft.changeSummary.trim();
}

function requiresReuseDraftName(kind: ReuseKind): boolean {
  return kind !== 'remote-http-default' && kind !== 'remote-otlp-default';
}

function getReuseKindLabel(kind: ReuseKind): string {
  switch (kind) {
    case 'remote-http-default':
      return 'Remote default: HTTP';
    case 'remote-otlp-default':
      return 'Remote default: OTLP';
    case 'remote-sink-default':
      return 'Remote default: sink type';
    case 'template-http':
      return 'Template: HTTP output';
    case 'template-otlp':
      return 'Template: OTLP output';
    case 'template-sink':
      return 'Template: sink output';
    case 'delivery-template':
      return 'Template: delivery';
  }
}

function applyReuseDraft(
  config: Record<string, unknown>,
  draft: ReuseDraft,
): { config: Record<string, unknown>; error?: string } | null {
  if (isReuseDraftPristine(draft)) {
    return null;
  }

  const name = draft.name.trim();
  if (requiresReuseDraftName(draft.kind) && !name) {
    return {
      config,
      error: 'Provide a name or sink type before previewing this reusable config.',
    };
  }

  if (!draft.json.trim()) {
    return {
      config,
      error: 'Provide a reusable config JSON document before previewing or applying it.',
    };
  }

  const parsed = parseJsonText<Record<string, unknown>>(draft.json, 'Reusable config JSON');
  if (!parsed.ok) {
    return { config, error: parsed.error };
  }

  const next = cloneLoggingConfig(config as never) as Record<string, unknown>;
  next.remoteDefaults ??= {};
  next.templates ??= {};
  (next.templates as Record<string, unknown>).outputs ??= {};

  if (draft.kind === 'remote-http-default') {
    (next.remoteDefaults as Record<string, unknown>).http = parsed.value;
  } else if (draft.kind === 'remote-otlp-default') {
    (next.remoteDefaults as Record<string, unknown>).otlp = parsed.value;
  } else if (draft.kind === 'remote-sink-default') {
    ((next.remoteDefaults as Record<string, unknown>).sinks ??= {} as Record<string, unknown>);
    (((next.remoteDefaults as Record<string, unknown>).sinks) as Record<string, unknown>)[name] = parsed.value;
  } else if (draft.kind === 'template-http') {
    ((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).http ??= {} as Record<string, unknown>);
    (((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).http) as Record<string, unknown>)[name] = parsed.value;
  } else if (draft.kind === 'template-otlp') {
    ((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).otlp ??= {} as Record<string, unknown>);
    (((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).otlp) as Record<string, unknown>)[name] = parsed.value;
  } else if (draft.kind === 'template-sink') {
    ((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).sinks ??= {} as Record<string, unknown>);
    (((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).sinks) as Record<string, unknown>)[name] = parsed.value;
  } else {
    ((next.templates as Record<string, unknown>).delivery ??= {} as Record<string, unknown>);
    (((next.templates as Record<string, unknown>).delivery) as Record<string, unknown>)[name] = parsed.value;
  }

  return { config: next };
}

function deleteReuseEntry(config: Record<string, unknown>, kind: ReuseKind, name: string) {
  const next = cloneLoggingConfig(config as never) as Record<string, unknown>;
  if (kind === 'remote-http-default' && next.remoteDefaults) {
    delete (next.remoteDefaults as Record<string, unknown>).http;
  } else if (kind === 'remote-otlp-default' && next.remoteDefaults) {
    delete (next.remoteDefaults as Record<string, unknown>).otlp;
  } else if (kind === 'remote-sink-default' && next.remoteDefaults && (next.remoteDefaults as Record<string, unknown>).sinks) {
    delete (((next.remoteDefaults as Record<string, unknown>).sinks) as Record<string, unknown>)[name];
  } else if (kind === 'template-http' && next.templates && (next.templates as Record<string, unknown>).outputs) {
    delete (((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).http) as Record<string, unknown>)?.[name];
  } else if (kind === 'template-otlp' && next.templates && (next.templates as Record<string, unknown>).outputs) {
    delete (((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).otlp) as Record<string, unknown>)?.[name];
  } else if (kind === 'template-sink' && next.templates && (next.templates as Record<string, unknown>).outputs) {
    delete (((((next.templates as Record<string, unknown>).outputs) as Record<string, unknown>).sinks) as Record<string, unknown>)?.[name];
  } else if (kind === 'delivery-template' && next.templates) {
    delete (((next.templates as Record<string, unknown>).delivery) as Record<string, unknown>)?.[name];
  }
  return next;
}

function createReuseDraftFromItem(item: ReuseLibraryItem): ReuseDraft {
  return {
    kind: item.actionKind,
    name: requiresReuseDraftName(item.actionKind) ? item.name : '',
    json: JSON.stringify(item.value, null, 2),
    changeSummary: `Updated ${item.title}`,
  };
}

export function ReusePage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const { pushToast } = useOperatorUiState();
  const [draft, setDraft] = useState<ReuseDraft>(DEFAULT_DRAFT);
  const [activePanel, setActivePanel] = useState<'draft' | 'review' | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReuseLibraryItem | null>(null);

  const config = pluginQuery.data?.config as Record<string, unknown> | undefined;
  const preview = useMemo(() => (config ? applyReuseDraft(config, draft) : null), [config, draft]);
  const remoteDefaults = (config?.remoteDefaults as Record<string, unknown> | undefined) ?? {};
  const remoteSinkDefaults = (remoteDefaults.sinks as Record<string, unknown> | undefined) ?? {};
  const templateOutputs = ((config?.templates as Record<string, unknown> | undefined)?.outputs as Record<string, unknown> | undefined) ?? {};
  const httpTemplates = (templateOutputs.http as Record<string, unknown> | undefined) ?? {};
  const otlpTemplates = (templateOutputs.otlp as Record<string, unknown> | undefined) ?? {};
  const sinkTemplates = (templateOutputs.sinks as Record<string, unknown> | undefined) ?? {};
  const deliveryTemplates = ((config?.templates as Record<string, unknown> | undefined)?.delivery as Record<string, unknown> | undefined) ?? {};
  const remoteDefaultCount = Number(Boolean(remoteDefaults.http)) + Number(Boolean(remoteDefaults.otlp)) + countEntries(remoteSinkDefaults);
  const outputTemplateCount = countEntries(httpTemplates) + countEntries(otlpTemplates) + countEntries(sinkTemplates);
  const totalReusableEntries = remoteDefaultCount + outputTemplateCount + countEntries(deliveryTemplates);

  const librarySections = useMemo<ReuseLibrarySection[]>(() => [
    {
      key: 'remote-defaults',
      title: 'Remote defaults',
      summary: 'Shared HTTP, OTLP, and sink defaults that the runtime resolves before destination-specific overrides.',
      count: remoteDefaultCount,
      emptyMessage: 'No remote defaults are configured yet.',
      items: [
        ...(remoteDefaults.http ? [{
          key: 'remote-default-http',
          title: 'HTTP default',
          name: 'http',
          detail: 'Shared HTTP request defaults that every downstream destination can inherit.',
          actionKind: 'remote-http-default' as ReuseKind,
          kindLabel: getReuseKindLabel('remote-http-default'),
          value: remoteDefaults.http as Record<string, unknown>,
        }] : []),
        ...(remoteDefaults.otlp ? [{
          key: 'remote-default-otlp',
          title: 'OTLP default',
          name: 'otlp',
          detail: 'Shared OTLP delivery posture resolved before per-output overrides.',
          actionKind: 'remote-otlp-default' as ReuseKind,
          kindLabel: getReuseKindLabel('remote-otlp-default'),
          value: remoteDefaults.otlp as Record<string, unknown>,
        }] : []),
        ...Object.keys(remoteSinkDefaults).map((name) => ({
          key: `remote-sink-default-${name}`,
          title: name,
          name,
          detail: 'Sink-type remote defaults available to downstream sink-backed outputs.',
          actionKind: 'remote-sink-default' as ReuseKind,
          kindLabel: getReuseKindLabel('remote-sink-default'),
          value: remoteSinkDefaults[name] as Record<string, unknown>,
        })),
      ],
    },
    {
      key: 'output-templates',
      title: 'Output templates',
      summary: 'Named HTTP, OTLP, and sink templates that guided destination workflows can resolve into concrete outputs.',
      count: outputTemplateCount,
      emptyMessage: 'No output templates are configured yet.',
      items: [
        ...Object.keys(httpTemplates).map((name) => ({
          key: `template-http-${name}`,
          title: name,
          name,
          detail: 'Reusable HTTP output template.',
          actionKind: 'template-http' as ReuseKind,
          kindLabel: getReuseKindLabel('template-http'),
          value: httpTemplates[name] as Record<string, unknown>,
        })),
        ...Object.keys(otlpTemplates).map((name) => ({
          key: `template-otlp-${name}`,
          title: name,
          name,
          detail: 'Reusable OTLP output template.',
          actionKind: 'template-otlp' as ReuseKind,
          kindLabel: getReuseKindLabel('template-otlp'),
          value: otlpTemplates[name] as Record<string, unknown>,
        })),
        ...Object.keys(sinkTemplates).map((name) => ({
          key: `template-sink-${name}`,
          title: name,
          name,
          detail: 'Reusable sink-backed output template.',
          actionKind: 'template-sink' as ReuseKind,
          kindLabel: getReuseKindLabel('template-sink'),
          value: sinkTemplates[name] as Record<string, unknown>,
        })),
      ],
    },
    {
      key: 'delivery-templates',
      title: 'Delivery templates',
      summary: 'Shared queue, retry, and spillover defaults that keep delivery posture consistent across channels.',
      count: countEntries(deliveryTemplates),
      emptyMessage: 'No delivery templates are configured yet.',
      items: Object.keys(deliveryTemplates).map((name) => ({
        key: `delivery-template-${name}`,
        title: name,
        name,
        detail: 'Reusable delivery policy template.',
        actionKind: 'delivery-template' as ReuseKind,
        kindLabel: getReuseKindLabel('delivery-template'),
        value: deliveryTemplates[name] as Record<string, unknown>,
      })),
    },
  ], [deliveryTemplates, httpTemplates, otlpTemplates, outputTemplateCount, remoteDefaultCount, remoteDefaults.http, remoteDefaults.otlp, remoteSinkDefaults, sinkTemplates]);

  const draftKindLabel = getReuseKindLabel(draft.kind);
  const draftPreviewStatus = preview?.error
    ? 'Needs fixes'
    : preview
      ? 'Ready to apply'
      : 'Waiting for draft input';
  const activeFocusLabel = activePanel === 'draft'
    ? 'Draft open'
    : activePanel === 'review'
      ? 'Review open'
      : 'Library only';
  const activeAssetLabel = activePanel === 'draft'
    ? draft.name.trim() || draftKindLabel
    : reviewTarget?.title ?? 'No asset selected';

  const setDraftValue = <Key extends keyof ReuseDraft>(key: Key, value: ReuseDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const openNewDraft = (kind: ReuseKind = DEFAULT_DRAFT.kind) => {
    setDraft({ ...DEFAULT_DRAFT, kind });
    setReviewTarget(null);
    setActivePanel('draft');
  };

  const openDraftFromItem = (item: ReuseLibraryItem) => {
    setDraft(createReuseDraftFromItem(item));
    setReviewTarget(null);
    setActivePanel('draft');
  };

  const openReviewForItem = (item: ReuseLibraryItem) => {
    setReviewTarget(item);
    setActivePanel('review');
  };

  const closeActivePanel = () => {
    setActivePanel(null);
    setReviewTarget(null);
  };

  const applyDraft = async () => {
    if (!preview || preview.error) {
      pushToast(preview?.error ?? 'Fill in the reusable config draft before applying it.', 'error');
      return;
    }

    const response = await applyMutation.mutateAsync({
      actor: 'operator-ui',
      changeSummary: draft.changeSummary.trim() || 'Updated reusable destination config',
      config: preview.config,
    });

    if (response.ok) {
      pushToast('Reusable config applied.', 'success');
      setDraft(DEFAULT_DRAFT);
      closeActivePanel();
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to apply reusable config', 'error');
    }
  };

  const handleDelete = async (item: ReuseLibraryItem) => {
    if (!config) {
      return;
    }

    const nextConfig = deleteReuseEntry(config, item.actionKind, item.name);
    const response = await applyMutation.mutateAsync({
      actor: 'operator-ui',
      changeSummary: `Removed reusable config ${item.title}`,
      config: nextConfig,
    });

    if (response.ok) {
      pushToast('Reusable config removed.', 'success');
      if (reviewTarget?.key === item.key) {
        closeActivePanel();
      }
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to remove reusable config', 'error');
    }
  };

  const draftCard = activePanel === 'draft' ? (
    <Card
      {...withHelpId({
        title: 'Create or update reusable config',
        subtitle: 'Open one focused shared-definition draft only when you are actively changing a default or template.',
        className: ACTIVE_CARD_CLASS,
      }, 'templates-defaults')}
    >
      <div className={ACTIVE_HEADER_CLASS}>
        <div>
          <p className={EYEBROW_CLASS}>Active draft</p>
          <h2 className={SECTION_TITLE_CLASS}>Keep one shared definition in focus</h2>
          <p className={MUTED_COPY_CLASS}>
            Start from the live library, then open a draft only for the asset you are naming, shaping, and applying
            through config history.
          </p>
        </div>
      </div>

      <AuthoringSection
        title="Definition details"
        summary="Choose the shared asset type first, then name it clearly so outputs and delivery policy can resolve it without guesswork."
      >
        <Field {...withHelpId({ label: 'Kind' }, 'templates-defaults')}>
          <SelectInput
            value={draft.kind}
            onChange={(event) => setDraftValue('kind', event.currentTarget.value as ReuseKind)}
          >
            <option value="remote-http-default">Remote default: HTTP</option>
            <option value="remote-otlp-default">Remote default: OTLP</option>
            <option value="remote-sink-default">Remote default: sink type</option>
            <option value="template-http">Template: HTTP output</option>
            <option value="template-otlp">Template: OTLP output</option>
            <option value="template-sink">Template: sink output</option>
            <option value="delivery-template">Template: delivery</option>
          </SelectInput>
        </Field>
        <Field
          {...withHelpId({
            label: 'Name / type',
            hint: 'Required for sink defaults and every named template.',
          }, 'templates-defaults')}
        >
          <TextInput value={draft.name} onChange={(event) => setDraftValue('name', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Change summary' }, 'templates-defaults')}>
          <TextInput value={draft.changeSummary} onChange={(event) => setDraftValue('changeSummary', event.currentTarget.value)} />
        </Field>
      </AuthoringSection>

      <AuthoringSection
        title="Reusable config JSON"
        summary="Paste the exact remote-default, output-template, or delivery-template payload you want the runtime to resolve."
        layout="stack"
      >
        <Field {...withHelpId({ label: 'Reusable config JSON' }, 'templates-defaults')}>
          <TextArea
            rows={14}
            value={draft.json}
            onChange={(event) => setDraftValue('json', event.currentTarget.value)}
            placeholder='{"headers":{"x-env":"prod"},"timeoutMs":2000}'
          />
        </Field>
      </AuthoringSection>

      {!isReuseDraftPristine(draft) ? (
        <section className={PREVIEW_SECTION_CLASS}>
          <div className={LIBRARY_COPY_CLASS}>
            <p className={EYEBROW_CLASS}>Merged review</p>
            <h3 className={SECTION_TITLE_CLASS}>Check the resolved config before you apply it</h3>
            <p className={BODY_TEXT_CLASS}>
              Keep the merged preview secondary to the draft. Review it once the reusable definition itself reads clearly.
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
          Apply reusable config
        </Button>
        <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'plugcore-reuse-draft.yaml') : undefined}>
          Export YAML
        </Button>
        <Button onClick={closeActivePanel}>Back to library</Button>
      </div>
    </Card>
  ) : null;

  const reviewCard = activePanel === 'review' && reviewTarget ? (
    <Card
      {...withHelpId({
        title: 'Review reusable JSON',
        subtitle: 'Inspect one live shared definition before you branch a new draft or remove it.',
        className: ACTIVE_CARD_CLASS,
      }, 'templates-defaults')}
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
        <Button tone="danger" onClick={() => void handleDelete(reviewTarget)}>Remove</Button>
        <Button onClick={closeActivePanel}>Back to library</Button>
      </div>
    </Card>
  ) : null;

  const libraryCard = (
    <Card
      {...withHelpId({
        title: 'Reusable library',
        subtitle: 'Scan the live shared defaults and templates first, then open a focused draft only for the asset you want to change.',
        className: LIBRARY_CARD_CLASS,
      }, 'templates-defaults')}
    >
      <div className={LIBRARY_HEADER_CLASS}>
        <div className={LIBRARY_COPY_CLASS}>
          <p className={EYEBROW_CLASS}>Library-first workflow</p>
          <h2 className={SECTION_TITLE_CLASS}>Start from the definitions that already exist</h2>
          <p className={MUTED_COPY_CLASS}>
            Reuse should read like a managed inventory, not a blank JSON form. Compare the live defaults and templates,
            then open the editor only when you are actively revising one asset.
          </p>
        </div>
        <div className={BUTTON_ROW_CLASS}>
          <Button tone="primary" onClick={() => openNewDraft()}>
            Create reusable asset
          </Button>
          {activePanel ? <Button onClick={closeActivePanel}>Close active panel</Button> : null}
        </div>
      </div>

      {totalReusableEntries === 0 ? (
        <EmptyState
          actions={<Button tone="primary" onClick={() => openNewDraft()}>Create reusable asset</Button>}
          title="No reusable definitions live yet."
          message="Create a shared default or template when you are ready to add the first reusable building block."
        />
      ) : (
        <div className="grid gap-5">
          {librarySections.map((section) => (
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
                          <Button tone="danger" onClick={() => void handleDelete(item)}>Remove</Button>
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

  const rail = activePanel ? (
    <AuthoringGuide
      eyebrow="Current focus"
      title={activePanel === 'draft' ? 'Reusable asset draft' : 'Reusable JSON review'}
      summary={activePanel === 'draft'
        ? 'Keep the draft narrow: one reusable asset, one merged preview, one config-history apply step.'
        : 'Inspect the live JSON, then branch a focused draft only if you need to revise that specific shared definition.'}
      className="border-t-0 px-[var(--route-content-inline)] py-4"
      facts={[
        { label: 'Active pane', value: activeFocusLabel },
        { label: 'Current asset', value: activeAssetLabel },
        { label: 'Selected kind', value: activePanel === 'draft' ? draftKindLabel : reviewTarget?.kindLabel ?? 'Not set' },
        { label: 'Preview status', value: activePanel === 'draft' ? draftPreviewStatus : 'Live JSON review' },
        { label: 'Library footprint', value: totalReusableEntries > 0 ? `${totalReusableEntries} live definitions` : 'Library is still empty' },
      ]}
      actions={<Button onClick={closeActivePanel}>Close active panel</Button>}
    >
      {activePanel === 'draft' ? (
        preview?.error ? (
          <Notice tone="danger">{preview.error}</Notice>
        ) : (
          <Notice tone="info">Apply and export stay on the active draft so the library itself keeps scanning like an inventory.</Notice>
        )
      ) : (
        <Notice tone="info">Review raw JSON only for the definition you are actively inspecting. Keep the rest of the route library-first.</Notice>
      )}
    </AuthoringGuide>
  ) : undefined;

  return (
    <AuthoringPageTemplate
      header={(
        <PageHeader
          {...withHelpId({
            title: 'Reusable Config',
            subtitle: 'Manage remote defaults plus reusable HTTP, OTLP, sink, and delivery templates without leaving the UI.',
            description: (
              <p>
                These shared definitions feed the live template-resolution path used by outputs and rules, but every
                edit still applies through config history so the authoring trail stays reviewable.
              </p>
            ),
          }, 'templates-defaults')}
        />
      )}
      lead={(
        <AuthoringLeadBand
          eyebrow="Reusable authoring"
          title="Run shared defaults and templates like a managed library"
          summary="Keep Reuse scan-friendly by starting from the live inventory. Open a focused draft or raw JSON review only when you are actively changing one shared definition."
          stats={[
            {
              label: 'Remote defaults',
              value: remoteDefaultCount,
              detail: 'Shared HTTP, OTLP, and sink defaults resolved before explicit per-destination overrides.',
            },
            {
              label: 'Output templates',
              value: outputTemplateCount,
              detail: 'Named HTTP, OTLP, and sink templates available to guided destination workflows.',
            },
            {
              label: 'Delivery templates',
              value: countEntries(deliveryTemplates),
              detail: 'Shared queue, retry, and spillover posture operators can reuse consistently.',
            },
          ]}
          sideEyebrow="Current focus"
          sideTitle="Only open heavy surfaces when needed"
          sideSummary="The library should stay primary. Editing and raw JSON review only appear when you are actively working on one asset."
          sideFacts={[
            { label: 'Active pane', value: activeFocusLabel },
            { label: 'Current asset', value: activeAssetLabel },
            { label: 'Preview status', value: activePanel === 'draft' ? draftPreviewStatus : 'Library-first default' },
            { label: 'Library footprint', value: totalReusableEntries > 0 ? `${totalReusableEntries} live definitions` : 'Library is still empty' },
          ]}
        />
      )}
      mainClassName="grid gap-6"
      main={!config ? (
        <EmptyState
          actions={pluginQuery.isError ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading reusable config</Button> : undefined}
          title={pluginQuery.isLoading ? 'Loading reusable config.' : 'Logging config unavailable.'}
          message="PlugCore has not exposed a logging config snapshot yet."
          tone={pluginQuery.isLoading ? 'loading' : 'error'}
        />
      ) : (
        <>
          {draftCard}
          {reviewCard}
          {libraryCard}
        </>
      )}
      rail={config ? rail : undefined}
    />
  );
}
