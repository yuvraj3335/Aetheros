import { useMemo, useState } from 'react';
import { AuthoringGuide, AuthoringSection, AuthoringStatStrip } from '../components/authoring.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Badge, Button, Card, CodeBlock, DisclosureSection, EmptyState, Field, Notice, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';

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

const DEFAULT_DRAFT: ReuseDraft = {
  kind: 'template-http',
  name: '',
  json: '',
  changeSummary: '',
};

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

function isReuseDraftPristine(draft: ReuseDraft): boolean {
  return !draft.name.trim() && !draft.json.trim() && !draft.changeSummary.trim();
}

function requiresReuseDraftName(kind: ReuseKind): boolean {
  return kind !== 'remote-http-default' && kind !== 'remote-otlp-default';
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

function countEntries(value: Record<string, unknown> | undefined): number {
  return Object.keys(value ?? {}).length;
}

export function ReusePage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const { pushToast } = useOperatorUiState();
  const [draft, setDraft] = useState<ReuseDraft>(DEFAULT_DRAFT);

  const config = pluginQuery.data?.config as Record<string, unknown> | undefined;
  const preview = useMemo(() => (config ? applyReuseDraft(config, draft) : null), [config, draft]);
  const remoteDefaults = (config?.remoteDefaults as Record<string, unknown> | undefined) ?? {};
  const templateOutputs = ((config?.templates as Record<string, unknown> | undefined)?.outputs as Record<string, unknown> | undefined) ?? {};
  const deliveryTemplates = ((config?.templates as Record<string, unknown> | undefined)?.delivery as Record<string, unknown> | undefined) ?? {};
  const outputTemplateCount = Object.values(templateOutputs).reduce((total, entry) => (
    total + countEntries(entry as Record<string, unknown> | undefined)
  ), 0);
  const setDraftValue = <Key extends keyof ReuseDraft>(key: Key, value: ReuseDraft[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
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
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to apply reusable config', 'error');
    }
  };

  const handleDelete = async (kind: ReuseKind, name: string) => {
    if (!config) {
      return;
    }
    const nextConfig = deleteReuseEntry(config, kind, name);
    const response = await applyMutation.mutateAsync({
      actor: 'operator-ui',
      changeSummary: `Removed reusable config ${name || kind}`,
      config: nextConfig,
    });

    if (response.ok) {
      pushToast('Reusable config removed.', 'success');
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to remove reusable config', 'error');
    }
  };

  return (
    <div className="page-layout">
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

      {!config ? (
        <EmptyState
          actions={pluginQuery.isError ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading reusable config</Button> : undefined}
          title={pluginQuery.isLoading ? 'Loading reusable config.' : 'Logging config unavailable.'}
          message="PlugCore has not exposed a logging config snapshot yet."
          tone={pluginQuery.isLoading ? 'loading' : 'error'}
        />
      ) : (
        <>
          <Card {...withHelpId({ title: 'Create or update reusable config', className: 'reuse-draft-card authoring-workspace-card authoring-primary-workspace' }, 'templates-defaults')}>
            <div className="authoring-workflow-grid">
              <div className="authoring-section-stack authoring-primary-column">
                <AuthoringSection
                  title="Definition details"
                  summary="Choose the reusable asset type first, then name it clearly so outputs and delivery policies can reference it without guesswork."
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
                      hint: 'Required for sink defaults and named templates.',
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
              </div>

              <AuthoringGuide
                className="authoring-sidebar-rail authoring-support-rail"
                eyebrow="Preview"
                title="Review the merged config"
                summary="The preview shows the full logging config after this reusable definition is merged into the live runtime snapshot."
                collapsible
                defaultOpen={false}
                openLabel="Show merged config preview"
                closeLabel="Hide merged config preview"
                facts={[
                  { label: 'Apply readiness', value: preview?.error ? 'Fix draft issues first' : preview ? 'Preview available' : 'Waiting for JSON' },
                  { label: 'Live base config', value: 'Loaded from /plugins/logging' },
                  { label: 'Export', value: preview && !preview.error ? 'YAML ready' : 'Unavailable until preview succeeds' },
                ]}
                actions={(
                  <>
                    <Button busy={applyMutation.isPending} tone="primary" disabled={!preview || !!preview.error} onClick={applyDraft}>
                      Apply reusable config
                    </Button>
                    <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'plugcore-reuse-draft.yaml') : undefined}>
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
                    <p className="table-subtle">Review the merged config that will be applied through config history.</p>
                  </div>
                </div>
                <CodeBlock language="json" value={JSON.stringify(preview.config, null, 2)} />
              </section>
            ) : (
              <Notice tone="info">Fill in the reusable definition to generate a merged config preview here before you apply it.</Notice>
            )}
          </Card>

          <div className="authoring-workflow-grid">
            <Card
              {...withHelpId({
                title: 'Reusable library',
                subtitle: 'Review the live defaults and templates first, then open a focused draft when you need to change one.',
                className: 'authoring-surface-card reuse-library-card authoring-workspace-card',
              }, 'templates-defaults')}
            >
              <AuthoringStatStrip
                stats={[
                  {
                    label: 'Remote defaults',
                    value: countEntries(remoteDefaults),
                    detail: 'Shared HTTP, OTLP, and sink defaults the runtime can fan out into concrete outputs.',
                  },
                  {
                    label: 'Output templates',
                    value: outputTemplateCount,
                    detail: 'Named output building blocks currently available to guided destination workflows.',
                  },
                  {
                    label: 'Delivery templates',
                    value: countEntries(deliveryTemplates),
                    detail: 'Shared queue, retry, and spillover defaults operators can apply consistently.',
                  },
                ]}
              />

              <div className="authoring-preview-stack">
                <DisclosureSection
                  className="authoring-preview-panel"
                  defaultOpen={false}
                  openLabel="Show remote defaults"
                  closeLabel="Hide remote defaults"
                  summary="Live shared defaults resolved by outputs before explicit per-destination overrides."
                  title="Remote defaults"
                >
                  <CodeBlock language="json" value={JSON.stringify(remoteDefaults, null, 2)} />
                </DisclosureSection>
                <DisclosureSection
                  className="authoring-preview-panel"
                  defaultOpen={false}
                  openLabel="Show output templates"
                  closeLabel="Hide output templates"
                  summary="Named HTTP, OTLP, and sink templates currently available to workflow authors."
                  title="Output templates"
                >
                  <CodeBlock language="json" value={JSON.stringify(templateOutputs, null, 2)} />
                </DisclosureSection>
                <DisclosureSection
                  className="authoring-preview-panel"
                  defaultOpen={false}
                  openLabel="Show delivery templates"
                  closeLabel="Hide delivery templates"
                  summary="Shared delivery defaults used to keep queue, retry, and spillover posture consistent."
                  title="Delivery templates"
                >
                  <CodeBlock language="json" value={JSON.stringify(deliveryTemplates, null, 2)} />
                </DisclosureSection>
              </div>
            </Card>

            <AuthoringGuide
              eyebrow="Apply Path"
              title="Draft reusable config"
              summary="Build one reusable definition at a time, preview the merged logging config, then commit it through the same config-history path used by the rest of the authoring UI."
              className="authoring-sidebar-rail authoring-support-rail"
              collapsible
              defaultOpen={false}
              openLabel="Show reusable-config guide"
              closeLabel="Hide reusable-config guide"
              facts={[
                { label: 'Selected kind', value: draft.kind.replaceAll('-', ' ') },
                { label: 'Definition name', value: draft.name.trim() || 'Not set yet' },
                { label: 'Preview status', value: preview?.error ? 'Needs fixes' : preview ? 'Ready to review' : 'Waiting for draft input' },
                { label: 'Revision note', value: draft.changeSummary.trim() || 'Uses default apply summary' },
              ]}
            >
              {preview?.error ? (
                <Notice tone="danger">{preview.error}</Notice>
              ) : (
                <Notice tone="info">
                  Keep shared defaults and templates intentionally narrow so operators can still understand what each
                  reusable asset is responsible for at a glance.
                </Notice>
              )}
            </AuthoringGuide>
          </div>

          <Card
            {...withHelpId({
              title: 'Quick deletes',
              subtitle: 'Remove a reusable definition by name from the current config.',
              className: 'reuse-delete-card authoring-workspace-card',
            }, 'templates-defaults')}
          >
            <div className="stack-list">
              {Object.keys((config.templates as Record<string, unknown> | undefined)?.delivery as Record<string, unknown> ?? {}).map((name) => (
                <div key={`delivery-${name}`} className="list-row">
                  <div>
                    <strong>{name}</strong>
                    <p className="muted-copy">Delivery template</p>
                  </div>
                  <Button tone="danger" onClick={() => handleDelete('delivery-template', name)}>Delete</Button>
                </div>
              ))}
              {Object.keys((((config.templates as Record<string, unknown> | undefined)?.outputs as Record<string, unknown> | undefined)?.http as Record<string, unknown> | undefined) ?? {}).map((name) => (
                <div key={`http-${name}`} className="list-row">
                  <div>
                    <strong>{name}</strong>
                    <p className="muted-copy">HTTP output template</p>
                  </div>
                  <Button tone="danger" onClick={() => handleDelete('template-http', name)}>Delete</Button>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
