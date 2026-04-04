import { useMemo, useState } from 'react';
import { AuthoringGuide, AuthoringLeadBand, AuthoringSection } from '../components/authoring.js';
import { AuthoringPageTemplate } from '../components/page-templates.js';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { cn } from '../lib/format.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  EMPHASIS_CODE_BLOCK_CLASS,
  EYEBROW_CLASS,
  SURFACE_CARD_CLASS,
} from '../lib/ui-classnames.js';
import { Button, Card, CodeBlock, DisclosureSection, EmptyState, Field, KeyValueList, Notice, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';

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
const REVIEW_DISCLOSURE_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4';

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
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
  const remoteSinkDefaults = (remoteDefaults.sinks as Record<string, unknown> | undefined) ?? {};
  const templateOutputs = ((config?.templates as Record<string, unknown> | undefined)?.outputs as Record<string, unknown> | undefined) ?? {};
  const httpTemplates = (templateOutputs.http as Record<string, unknown> | undefined) ?? {};
  const otlpTemplates = (templateOutputs.otlp as Record<string, unknown> | undefined) ?? {};
  const sinkTemplates = (templateOutputs.sinks as Record<string, unknown> | undefined) ?? {};
  const deliveryTemplates = ((config?.templates as Record<string, unknown> | undefined)?.delivery as Record<string, unknown> | undefined) ?? {};
  const remoteDefaultCount = Number(Boolean(remoteDefaults.http)) + Number(Boolean(remoteDefaults.otlp)) + countEntries(remoteSinkDefaults);
  const outputTemplateCount = countEntries(httpTemplates) + countEntries(otlpTemplates) + countEntries(sinkTemplates);
  const totalReusableEntries = remoteDefaultCount + outputTemplateCount + countEntries(deliveryTemplates);
  const draftKindLabel = getReuseKindLabel(draft.kind);
  const previewStatus = preview?.error
    ? 'Needs fixes'
    : preview
      ? 'Ready to review'
      : 'Waiting for draft input';
  const deleteRows = [
    ...(remoteDefaults.http ? [{
      key: 'remote-default-http',
      kind: 'Remote default',
      actionKind: 'remote-http-default' as ReuseKind,
      name: 'http',
      detail: 'Shared HTTP defaults applied before per-destination overrides.',
    }] : []),
    ...(remoteDefaults.otlp ? [{
      key: 'remote-default-otlp',
      kind: 'Remote default',
      actionKind: 'remote-otlp-default' as ReuseKind,
      name: 'otlp',
      detail: 'Shared OTLP defaults applied before per-destination overrides.',
    }] : []),
    ...Object.keys(remoteSinkDefaults).map((name) => ({
      key: `remote-sink-${name}`,
      kind: 'Remote sink default',
      actionKind: 'remote-sink-default' as ReuseKind,
      name,
      detail: 'Shared sink-type defaults available to downstream sink definitions.',
    })),
    ...Object.keys(deliveryTemplates).map((name) => ({
      key: `delivery-${name}`,
      kind: 'Delivery template',
      actionKind: 'delivery-template' as ReuseKind,
      name,
      detail: 'Shared queue, retry, and spillover defaults for delivery policy.',
    })),
    ...Object.keys(httpTemplates).map((name) => ({
      key: `http-${name}`,
      kind: 'HTTP output template',
      actionKind: 'template-http' as ReuseKind,
      name,
      detail: 'Reusable HTTP destination template.',
    })),
    ...Object.keys(otlpTemplates).map((name) => ({
      key: `otlp-${name}`,
      kind: 'OTLP output template',
      actionKind: 'template-otlp' as ReuseKind,
      name,
      detail: 'Reusable OTLP destination template.',
    })),
    ...Object.keys(sinkTemplates).map((name) => ({
      key: `sink-${name}`,
      kind: 'Sink output template',
      actionKind: 'template-sink' as ReuseKind,
      name,
      detail: 'Reusable sink-backed destination template.',
    })),
  ];
  const librarySections = [
    {
      key: 'remote-defaults',
      title: 'Remote defaults',
      summary: 'Shared HTTP, OTLP, and sink defaults resolved before any concrete destination overrides.',
      count: remoteDefaultCount,
      items: [
        ...(remoteDefaults.http ? [{ key: 'remote-http', name: 'http', detail: 'HTTP remote default' }] : []),
        ...(remoteDefaults.otlp ? [{ key: 'remote-otlp', name: 'otlp', detail: 'OTLP remote default' }] : []),
        ...Object.keys(remoteSinkDefaults).map((name) => ({
          key: `remote-sink-default-${name}`,
          name,
          detail: 'Sink-type remote default',
        })),
      ],
      previewValue: remoteDefaults,
    },
    {
      key: 'output-templates',
      title: 'Output templates',
      summary: 'Named HTTP, OTLP, and sink templates downstream authors can resolve into concrete outputs.',
      count: outputTemplateCount,
      items: [
        ...Object.keys(httpTemplates).map((name) => ({
          key: `template-http-${name}`,
          name,
          detail: 'HTTP output template',
        })),
        ...Object.keys(otlpTemplates).map((name) => ({
          key: `template-otlp-${name}`,
          name,
          detail: 'OTLP output template',
        })),
        ...Object.keys(sinkTemplates).map((name) => ({
          key: `template-sink-${name}`,
          name,
          detail: 'Sink output template',
        })),
      ],
      previewValue: templateOutputs,
    },
    {
      key: 'delivery-templates',
      title: 'Delivery templates',
      summary: 'Shared queue, retry, and spillover defaults that keep delivery posture consistent across channels.',
      count: countEntries(deliveryTemplates),
      items: Object.keys(deliveryTemplates).map((name) => ({
        key: `delivery-template-${name}`,
        name,
        detail: 'Delivery template',
      })),
      previewValue: deliveryTemplates,
    },
  ];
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

  const draftCard = (
    <Card
      {...withHelpId({
        title: 'Create or update reusable config',
        subtitle: 'Move one shared default or template from a narrow draft into the reusable library without letting raw JSON dominate the page.',
        className: SURFACE_CARD_CLASS,
      }, 'templates-defaults')}
    >
      <section className="grid items-start gap-4 border-b border-[var(--border-subtle)] pb-4 min-[960px]:grid-cols-[minmax(0,1.15fr)_minmax(14rem,0.85fr)]">
        <div className="min-w-0">
          <p className={EYEBROW_CLASS}>Reusable asset draft</p>
          <h3>Shape one shared definition before it joins the reusable library</h3>
          <p className={BODY_TEXT_CLASS}>
            Keep the current draft primary here. The live library moves below as supporting reference so operators can
            compare scope and naming without bouncing between competing JSON blocks.
          </p>
        </div>
        <div className="min-w-0">
          <p className={EYEBROW_CLASS}>Draft scope</p>
          <KeyValueList
            entries={[
              { label: 'Selected kind', value: draftKindLabel },
              { label: 'Definition name', value: draft.name.trim() || 'Not set yet' },
              { label: 'Merge model', value: 'Live config + one reusable draft' },
            ]}
          />
        </div>
      </section>

      <div className="grid min-w-0 gap-4">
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

        <DisclosureSection
          className={REVIEW_DISCLOSURE_CLASS}
          defaultOpen={Boolean(preview?.error)}
          meta={previewStatus}
          openLabel="Show merged config preview"
          closeLabel="Hide merged config preview"
          summary="Review the merged config that will be applied through config history."
          title="Preview"
        >
          {preview?.error ? (
            <Notice tone="danger">{preview.error}</Notice>
          ) : preview ? (
            <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={JSON.stringify(preview.config, null, 2)} />
          ) : (
            <Notice tone="info">Fill in the reusable definition to generate a merged config preview here before you apply it.</Notice>
          )}
        </DisclosureSection>
      </div>

      <div className={cn(BUTTON_ROW_CLASS, 'pt-2')}>
        <Button busy={applyMutation.isPending} tone="primary" disabled={!preview || !!preview.error} onClick={applyDraft}>
          Apply reusable config
        </Button>
        <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'plugcore-reuse-draft.yaml') : undefined}>
          Export YAML
        </Button>
      </div>
    </Card>
  );

  const libraryCard = (
    <Card
      {...withHelpId({
        title: 'Reusable library',
        subtitle: 'Review the live defaults and templates as supporting reference while the active draft stays in the main workspace above.',
        className: SURFACE_CARD_CLASS,
      }, 'templates-defaults')}
    >
      {totalReusableEntries === 0 ? (
        <EmptyState
          title="No reusable definitions live yet."
          message="Create a shared default or template above to start building a reusable library for outputs and delivery policy."
        />
      ) : (
        <div className="grid gap-4">
          {librarySections.map((section) => (
            <section key={section.key} className="grid gap-4 border-t border-[var(--border-subtle)] py-4 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="grid min-w-0 gap-2">
                  <h3>{section.title}</h3>
                  <p className={BODY_TEXT_CLASS}>{section.summary}</p>
                </div>
                <div className="grid min-w-0 gap-1 text-left min-[960px]:justify-items-end min-[960px]:text-right">
                  <p className={EYEBROW_CLASS}>{section.count} live</p>
                  <p className={BODY_TEXT_CLASS}>Supporting reference</p>
                </div>
              </div>

              {section.items.length > 0 ? (
                <div className="grid gap-2">
                  {section.items.map((item) => (
                    <div key={item.key} className="flex flex-wrap items-start justify-between gap-4 border-t border-[var(--border-subtle)] py-3 first:border-t-0 first:pt-0">
                      <div className="grid min-w-0 gap-2">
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
                className="grid gap-4 border-t border-[var(--border-subtle)] pt-4"
                defaultOpen={false}
                openLabel="Show resolved JSON"
                closeLabel="Hide resolved JSON"
                meta={`${section.count} live`}
                summary="Open the raw JSON only when you need to verify exact shape or copy a definition into a new draft."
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

          <section className="grid gap-4 border-t border-[var(--border-subtle)] py-4 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="grid min-w-0 gap-2">
                <h3>Remove definitions</h3>
                <p className={BODY_TEXT_CLASS}>
                  Trim the live reusable library by name without giving deletions equal weight to the main authoring draft.
                </p>
              </div>
              <div className="grid min-w-0 gap-1 text-left min-[960px]:justify-items-end min-[960px]:text-right">
                <p className={EYEBROW_CLASS}>{deleteRows.length} removable</p>
                <p className={BODY_TEXT_CLASS}>Use with care</p>
              </div>
            </div>

            {deleteRows.length > 0 ? (
              <div className="grid gap-2">
                {deleteRows.map((row) => (
                  <div key={row.key} className="flex flex-wrap items-start justify-between gap-4 border-t border-[var(--border-subtle)] py-3 first:border-t-0 first:pt-0">
                    <div className="grid min-w-0 gap-2">
                      <strong>{row.name}</strong>
                      <p className={BODY_TEXT_CLASS}>{row.kind}. {row.detail}</p>
                    </div>
                    <Button tone="danger" onClick={() => handleDelete(row.actionKind, row.name)}>Remove</Button>
                  </div>
                ))}
              </div>
            ) : (
              <Notice tone="info">No reusable entries are available for removal yet.</Notice>
            )}
          </section>
        </div>
      )}
    </Card>
  );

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
          title="Build one shared default or template at a time"
          summary="Keep the current reusable draft in one dominant workspace, then use the library below as supporting evidence instead of letting every JSON block compete for attention."
          stats={[
            {
              label: 'Remote defaults',
              value: remoteDefaultCount,
              detail: 'Shared HTTP, OTLP, and sink defaults the runtime resolves before explicit per-destination overrides.',
            },
            {
              label: 'Output templates',
              value: outputTemplateCount,
              detail: 'Named HTTP, OTLP, and sink templates available to guided destination workflows.',
            },
            {
              label: 'Delivery templates',
              value: countEntries(deliveryTemplates),
              detail: 'Shared queue, retry, and spillover defaults operators can reuse consistently.',
            },
          ]}
          sideEyebrow="Current draft"
          sideTitle="Keep the reusable story narrow"
          sideSummary="Type, name, and merged-config evidence should all describe one reusable asset before it lands in the shared library."
          sideFacts={[
            { label: 'Selected kind', value: draftKindLabel },
            { label: 'Definition name', value: draft.name.trim() || 'Not set yet' },
            { label: 'Preview status', value: previewStatus },
            { label: 'Library footprint', value: totalReusableEntries > 0 ? `${totalReusableEntries} live definitions` : 'Library is still empty' },
          ]}
        />
      )}
      mainClassName="grid gap-4"
      main={!config ? (
        <EmptyState
          actions={pluginQuery.isError ? <Button onClick={() => void pluginQuery.refetch()}>Retry loading reusable config</Button> : undefined}
          title={pluginQuery.isLoading ? 'Loading reusable config.' : 'Logging config unavailable.'}
          message="PlugCore has not exposed a logging config snapshot yet."
          tone={pluginQuery.isLoading ? 'loading' : 'error'}
        />
      ) : draftCard}
      rail={config ? (
        <AuthoringGuide
          eyebrow="Apply Path"
          title="Draft reusable config"
          summary="Build one reusable definition at a time, review one merged config, then commit it through the same config-history path used by the rest of the authoring UI."
          className="border-t-0 px-[var(--route-content-inline)] py-4"
          collapsible
          defaultOpen={false}
          openLabel="Show reusable-config guide"
          closeLabel="Hide reusable-config guide"
          facts={[
            { label: 'Selected kind', value: draftKindLabel },
            { label: 'Definition name', value: draft.name.trim() || 'Not set yet' },
            { label: 'Preview status', value: previewStatus },
            { label: 'Revision note', value: draft.changeSummary.trim() || 'Uses default apply summary' },
            { label: 'Library scope', value: totalReusableEntries > 0 ? `${totalReusableEntries} live definitions` : 'No live definitions yet' },
          ]}
        >
          {preview?.error ? (
            <Notice tone="danger">{preview.error}</Notice>
          ) : preview ? (
            <Notice tone="info">Review the merged config inside the draft workspace before you apply or export it.</Notice>
          ) : (
            <Notice tone="info">
              Keep shared defaults and templates intentionally narrow so operators can still understand what each
              reusable asset is responsible for at a glance.
            </Notice>
          )}
        </AuthoringGuide>
      ) : undefined}
      sections={config ? libraryCard : undefined}
    />
  );
}
