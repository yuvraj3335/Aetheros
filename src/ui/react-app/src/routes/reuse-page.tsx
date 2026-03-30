import { useMemo, useState } from 'react';
import { useApplyLoggingConfigMutation, useLoggingPluginQuery } from '../hooks/use-operator-data.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Button, Card, CodeBlock, EmptyState, Field, Notice, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';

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

export function ReusePage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const { pushToast } = useOperatorUiState();
  const [draft, setDraft] = useState<ReuseDraft>(DEFAULT_DRAFT);

  const config = pluginQuery.data?.config as Record<string, unknown> | undefined;
  const preview = useMemo(() => (config ? applyReuseDraft(config, draft) : null), [config, draft]);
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
        }, 'templates-defaults')}
      />

      {!config ? (
        <EmptyState title={pluginQuery.isLoading ? 'Loading reusable config.' : 'Logging config unavailable.'} message="PlugCore has not exposed a logging config snapshot yet." />
      ) : (
        <>
          <div className="card-grid">
            <Card {...withHelpId({ title: 'Remote defaults' }, 'templates-defaults')}>
              <CodeBlock language="json" value={JSON.stringify(config.remoteDefaults ?? {}, null, 2)} />
            </Card>
            <Card {...withHelpId({ title: 'Output templates' }, 'templates-defaults')}>
              <CodeBlock language="json" value={JSON.stringify((config.templates as Record<string, unknown> | undefined)?.outputs ?? {}, null, 2)} />
            </Card>
            <Card {...withHelpId({ title: 'Delivery templates' }, 'templates-defaults')}>
              <CodeBlock language="json" value={JSON.stringify((config.templates as Record<string, unknown> | undefined)?.delivery ?? {}, null, 2)} />
            </Card>
          </div>

          <Card {...withHelpId({ title: 'Create or update reusable config' }, 'templates-defaults')}>
            <div className="form-grid">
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
            </div>
            <Field {...withHelpId({ label: 'Reusable config JSON' }, 'templates-defaults')}>
              <TextArea
                rows={14}
                value={draft.json}
                onChange={(event) => setDraftValue('json', event.currentTarget.value)}
                placeholder='{"headers":{"x-env":"prod"},"timeoutMs":2000}'
              />
            </Field>

            <div className="button-row">
              <Button tone="primary" disabled={applyMutation.isPending || !preview || !!preview.error} onClick={applyDraft}>
                Apply reusable config
              </Button>
              <Button disabled={!preview || !!preview.error} onClick={() => preview && !preview.error ? downloadLoggingConfig(preview.config as never, 'plugcore-reuse-draft.yaml') : undefined}>
                Export YAML
              </Button>
            </div>

            {preview?.error ? <Notice tone="danger">{preview.error}</Notice> : null}

            {preview && !preview.error ? (
              <Card {...withHelpId({ title: 'Preview' }, 'templates-defaults')}>
                <CodeBlock language="json" value={JSON.stringify(preview.config, null, 2)} />
              </Card>
            ) : null}
          </Card>

          <Card
            {...withHelpId({
              title: 'Quick deletes',
              subtitle: 'Remove a reusable definition by name from the current config.',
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
