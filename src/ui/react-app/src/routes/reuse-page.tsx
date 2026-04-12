import { Children, cloneElement, isValidElement, useMemo, useState, type JSX, type ReactElement, type ReactNode } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import {
  Button,
  ConfigViewer,
  EmptyState,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { readApiErrorMessage } from '../lib/api.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';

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
  const remoteDefaults = useMemo(
    () => (config?.remoteDefaults as Record<string, unknown> | undefined) ?? {},
    [config?.remoteDefaults],
  );
  const remoteSinkDefaults = useMemo(
    () => (remoteDefaults.sinks as Record<string, unknown> | undefined) ?? {},
    [remoteDefaults],
  );
  const templateOutputs = useMemo(
    () => ((config?.templates as Record<string, unknown> | undefined)?.outputs as Record<string, unknown> | undefined) ?? {},
    [config?.templates],
  );
  const httpTemplates = useMemo(
    () => (templateOutputs.http as Record<string, unknown> | undefined) ?? {},
    [templateOutputs],
  );
  const otlpTemplates = useMemo(
    () => (templateOutputs.otlp as Record<string, unknown> | undefined) ?? {},
    [templateOutputs],
  );
  const sinkTemplates = useMemo(
    () => (templateOutputs.sinks as Record<string, unknown> | undefined) ?? {},
    [templateOutputs],
  );
  const deliveryTemplates = useMemo(
    () => ((config?.templates as Record<string, unknown> | undefined)?.delivery as Record<string, unknown> | undefined) ?? {},
    [config?.templates],
  );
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
      pushToast(readApiErrorMessage(response.body) ?? 'Failed to apply reusable config', 'error');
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
      pushToast(readApiErrorMessage(response.body) ?? 'Failed to remove reusable config', 'error');
    }
  };

  return (
    <OperationsPageTemplate
      header={(
        <PageHeader
          {...withHelpId({
            title: 'Shared templates',
            subtitle: 'Remote defaults, output templates, and delivery policies.',
          }, 'templates-defaults')}
        />
      )}
      workspace={(
        <div className="grid gap-0">

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                Template library
              </p>
              {totalReusableEntries > 0 && (
                <p className="mt-0.5 text-[0.82rem] text-[var(--text-muted)]">
                  {totalReusableEntries} definition{totalReusableEntries !== 1 ? 's' : ''}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {activePanel && <Button tone="ghost" onClick={closeActivePanel}>Close panel</Button>}
              <Button tone="primary" onClick={() => openNewDraft()}>Create asset</Button>
            </div>
          </div>

          {/* Draft panel (inline, only when activePanel === 'draft') */}
          {activePanel === 'draft' && (
            <div className="mt-5 border-b border-[var(--border-subtle)] pb-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">Draft</p>
                  <h2 className="m-0 mt-0.5 text-[0.95rem] font-[600] leading-[1.25] tracking-[-0.02em] text-[var(--text)]">
                    {draft.name.trim() || draftKindLabel}
                  </h2>
                </div>
                <Button tone="ghost" onClick={closeActivePanel}>Back to library</Button>
              </div>
              <div className="grid gap-x-8 gap-y-5 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                {/* Left: fields */}
                <div className="grid content-start gap-4">
                  <FormField label="Kind">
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
                  </FormField>
                  <FormField label="Name / type" hint="Required for sink defaults and named templates.">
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
                  <FormField label="Config JSON">
                    <TextArea
                      className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                      rows={14}
                      value={draft.json}
                      onChange={(event) => setDraftValue('json', event.currentTarget.value)}
                      placeholder='{"headers":{"x-env":"prod"},"timeoutMs":2000}'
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
                <Button busy={applyMutation.isPending} tone="primary" disabled={!preview || !!preview.error} onClick={applyDraft}>
                  Apply
                </Button>
                <Button
                  disabled={!preview || !!preview.error}
                  onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'aetheros-reuse-draft.yaml') : undefined}
                >
                  Export YAML
                </Button>
              </div>
            </div>
          )}

          {/* Review panel (inline, only when activePanel === 'review') */}
          {activePanel === 'review' && reviewTarget && (
            <div className="mt-5 border-b border-[var(--border-subtle)] pb-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">{reviewTarget.kindLabel}</p>
                  <h2 className="m-0 mt-0.5 text-[0.95rem] font-[600] leading-[1.25] tracking-[-0.02em] text-[var(--text)]">{reviewTarget.title}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <Button tone="primary" onClick={() => openDraftFromItem(reviewTarget)}>Edit</Button>
                  <Button tone="danger" onClick={() => void handleDelete(reviewTarget)}>Remove</Button>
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

          {/* Library (always visible) */}
          {!config ? (
            <EmptyState
              actions={pluginQuery.isError ? <Button onClick={() => void pluginQuery.refetch()}>Retry</Button> : undefined}
              title={pluginQuery.isLoading ? 'Loading templates.' : 'Config unavailable.'}
              message="Aetheros has not exposed a logging config snapshot yet."
              tone={pluginQuery.isLoading ? 'loading' : 'error'}
            />
          ) : activePanel === null && totalReusableEntries === 0 ? (
            <div className="py-12 text-center">
              <p className="text-[0.95rem] font-[500] text-[var(--text)]">No templates yet</p>
              <p className="mt-1 text-[0.84rem] text-[var(--text-muted)]">Create remote defaults or templates to share delivery config across outputs.</p>
              <div className="mt-4 flex justify-center">
                <Button tone="primary" onClick={() => openNewDraft()}>Create first asset</Button>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid gap-0">
              {librarySections.map((section) => (
                <section key={section.key} className="border-t border-[var(--border-subtle)] py-5 first:border-t-0 first:pt-0">
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <div>
                      <p className="m-0 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">{section.title}</p>
                      {section.count > 0 && <p className="mt-0.5 text-[0.8rem] text-[var(--text-muted)]">{section.count} configured</p>}
                    </div>
                  </div>
                  {section.items.length === 0 ? (
                    <p className="text-[0.84rem] text-[var(--text-muted)]">{section.emptyMessage}</p>
                  ) : (
                    <div>
                      {section.items.map((item) => (
                        <div key={item.key} className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] py-3 first:border-t-0 first:pt-0">
                          <div className="min-w-0">
                            <p className="m-0 text-[0.88rem] font-[500] text-[var(--text)] truncate">{item.title}</p>
                            <p className="m-0 mt-0.5 text-[0.73rem] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">{item.kindLabel}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <Button onClick={() => openDraftFromItem(item)}>Edit</Button>
                            <Button tone="ghost" onClick={() => openReviewForItem(item)}>View JSON</Button>
                            <Button tone="danger" onClick={() => void handleDelete(item)}>Remove</Button>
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
