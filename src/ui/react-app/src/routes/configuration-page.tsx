import { useEffect, useState } from 'react';
import { useDeleteRuleMutation, useLoggingPluginQuery, useRulesQuery } from '../hooks/use-operator-data.js';
import { useApplyLoggingConfigMutation, useCreateRuleMutation, useRollbackLoggingConfigMutation, useTestRuleMutation, useUpdateRuleMutation } from '../hooks/use-operator-data.js';
import { api } from '../lib/api.js';
import { cloneLoggingConfig, downloadLoggingConfig, parseJsonText } from '../lib/logging-config.js';
import { formatRelativeTime, formatTime } from '../lib/format.js';
import { useConfigHistoryQuery } from '../hooks/use-operator-data.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Badge, Button, Card, CodeBlock, DataTable, Field, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';

interface RuleDraft {
  mode: 'create' | 'update';
  id: string;
  enabled: boolean;
  path: string;
  methods: string;
  clientIp: string;
  headersJson: string;
  configJson: string;
  deliveryJson: string;
}

const DEFAULT_RULE_DRAFT: RuleDraft = {
  mode: 'create',
  id: '',
  enabled: true,
  path: '',
  methods: '',
  clientIp: '',
  headersJson: '',
  configJson: '',
  deliveryJson: '',
};

function buildRulePayload(draft: RuleDraft) {
  const headers = parseJsonText<Record<string, string>>(draft.headersJson, 'Rule headers JSON');
  if (!headers.ok) {
    return { error: headers.error };
  }
  const config = parseJsonText<Record<string, unknown>>(draft.configJson, 'Rule config JSON');
  if (!config.ok) {
    return { error: config.error };
  }
  const delivery = parseJsonText<Record<string, unknown>>(draft.deliveryJson, 'Rule delivery JSON');
  if (!delivery.ok) {
    return { error: delivery.error };
  }

  return {
    payload: {
      id: draft.id || undefined,
      enabled: draft.enabled,
      plugin: 'logging',
      match: {
        path: draft.path || undefined,
        methods: draft.methods.split(',').map((entry) => entry.trim()).filter(Boolean),
        clientIp: draft.clientIp || undefined,
        headers: headers.value,
      },
      config: config.value,
      delivery: delivery.value,
    },
  };
}

export function ConfigurationPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const historyQuery = useConfigHistoryQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const rollbackMutation = useRollbackLoggingConfigMutation();
  const createRuleMutation = useCreateRuleMutation();
  const updateRuleMutation = useUpdateRuleMutation();
  const deleteRuleMutation = useDeleteRuleMutation();
  const testRuleMutation = useTestRuleMutation();
  const { pushToast } = useOperatorUiState();

  const [configText, setConfigText] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [selectedRevisionId, setSelectedRevisionId] = useState('');
  const [historyPayload, setHistoryPayload] = useState<Record<string, unknown> | null>(null);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft>(DEFAULT_RULE_DRAFT);

  const configLoaded = pluginQuery.data?.config;
  useEffect(() => {
    if (configLoaded && !configText) {
      setConfigText(JSON.stringify(configLoaded, null, 2));
    }
  }, [configLoaded, configText]);

  const applyConfig = async () => {
    const parsed = parseJsonText<Record<string, unknown>>(configText, 'Logging config JSON');
    if (!parsed.ok) {
      pushToast(parsed.error ?? 'Invalid config JSON', 'error');
      return;
    }

    const response = await applyMutation.mutateAsync({
      actor: 'operator-ui',
      changeSummary: changeSummary.trim() || 'Updated logging config from the Configuration page',
      config: parsed.value,
    });

    if (response.ok) {
      pushToast('Logging config applied.', 'success');
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to apply config', 'error');
    }
  };

  const previewSelectedRevision = async () => {
    if (!selectedRevisionId) {
      pushToast('Choose a revision first.', 'error');
      return;
    }
    const revision = await api.getConfigRevision(selectedRevisionId);
    setHistoryPayload(revision as unknown as Record<string, unknown>);
  };

  const previewDiff = async (from: string, to: string) => {
    const diff = await api.getConfigDiff(from, to);
    setHistoryPayload(diff as unknown as Record<string, unknown>);
  };

  const rollbackSelectedRevision = async () => {
    if (!selectedRevisionId) {
      pushToast('Choose a revision first.', 'error');
      return;
    }
    const response = await rollbackMutation.mutateAsync({
      revisionId: selectedRevisionId,
      body: {
        actor: 'operator-ui',
        changeSummary: `Rolled back to ${selectedRevisionId}`,
      },
    });
    if (response.ok) {
      pushToast('Rollback applied.', 'success');
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Rollback failed', 'error');
    }
  };

  const submitRule = async () => {
    const built = buildRulePayload(ruleDraft);
    if ('error' in built) {
      pushToast(built.error ?? 'Invalid rule payload', 'error');
      return;
    }

    const response = ruleDraft.mode === 'create'
      ? await createRuleMutation.mutateAsync(built.payload)
      : await updateRuleMutation.mutateAsync({ id: ruleDraft.id, body: built.payload });

    if (response.ok) {
      pushToast(`Rule ${ruleDraft.mode === 'create' ? 'created' : 'updated'}.`, 'success');
      setRuleDraft(DEFAULT_RULE_DRAFT);
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Rule update failed', 'error');
    }
  };

  return (
    <div className="page-layout">
      <PageHeader
        title="Configuration"
        subtitle="Edit the active logging config, manage rules, and inspect config history, diffs, and rollbacks."
      />

      <Card title="Logging config editor" subtitle="All edits still apply through config-history so changes remain auditable.">
        <Field label="Change summary">
          <TextInput value={changeSummary} onChange={(event) => setChangeSummary(event.currentTarget.value)} placeholder="Describe what this change does" />
        </Field>
        <Field label="Logging config JSON">
          <TextArea rows={18} value={configText} onChange={(event) => setConfigText(event.currentTarget.value)} />
        </Field>
        <div className="button-row">
          <Button tone="primary" disabled={applyMutation.isPending} onClick={applyConfig}>
            Apply config
          </Button>
          <Button onClick={() => configLoaded ? downloadLoggingConfig(cloneLoggingConfig(configLoaded), 'plugcore-config.yaml') : undefined}>
            Export YAML
          </Button>
        </div>
      </Card>

      <Card title="Rules" subtitle="Create, update, test, and delete route-level logging rules.">
        <DataTable
          columns={[
            { key: 'id', header: 'Rule', render: (row) => row.id ?? '(generated)' },
            { key: 'enabled', header: 'Enabled', render: (row) => <Badge tone={row.enabled === false ? 'warning' : 'success'}>{row.enabled === false ? 'disabled' : 'enabled'}</Badge> },
            { key: 'match', header: 'Match', render: (row) => JSON.stringify(row.match) },
            { key: 'matches', header: 'Matches', render: (row) => row.stats?.totalMatches ?? 0 },
            { key: 'last', header: 'Last match', render: (row) => row.stats?.lastMatchAt ? formatRelativeTime(row.stats.lastMatchAt) : 'Never' },
            {
              key: 'actions',
              header: 'Actions',
              render: (row) => (
                <div className="button-row">
                  <Button onClick={() => setRuleDraft({
                    mode: 'update',
                    id: row.id ?? '',
                    enabled: row.enabled !== false,
                    path: Array.isArray(row.match?.path) ? row.match.path.join(',') : String(row.match?.path ?? ''),
                    methods: row.match?.methods?.join(',') ?? '',
                    clientIp: Array.isArray(row.match?.clientIp) ? row.match.clientIp.join(',') : String(row.match?.clientIp ?? ''),
                    headersJson: JSON.stringify(row.match?.headers ?? {}, null, 2),
                    configJson: JSON.stringify(row.config ?? {}, null, 2),
                    deliveryJson: JSON.stringify(row.delivery ?? {}, null, 2),
                  })}>
                    Edit
                  </Button>
                  <Button onClick={async () => {
                    const response = await testRuleMutation.mutateAsync({
                      id: row.id,
                      match: row.match,
                      config: row.config,
                      delivery: row.delivery,
                      enabled: row.enabled,
                    });
                    if (response.ok) {
                      setHistoryPayload(response.body as unknown as Record<string, unknown>);
                    }
                  }}>
                    Test
                  </Button>
                  <Button tone="danger" onClick={async () => {
                    if (!row.id) return;
                    const response = await deleteRuleMutation.mutateAsync(row.id);
                    if (response.ok) {
                      pushToast('Rule deleted.', 'success');
                    } else {
                      pushToast(response.body && 'error' in response.body ? response.body.error : 'Delete failed', 'error');
                    }
                  }}>
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
          rows={rulesQuery.data ?? []}
          getRowKey={(row, index) => row.id ?? `rule-${index}`}
          emptyMessage="No rules configured."
        />

        <div className="form-grid">
          <Field label="Mode">
            <SelectInput value={ruleDraft.mode} onChange={(event) => setRuleDraft((current) => ({ ...current, mode: event.currentTarget.value as 'create' | 'update' }))}>
              <option value="create">Create</option>
              <option value="update">Update</option>
            </SelectInput>
          </Field>
          <Field label="Rule ID">
            <TextInput value={ruleDraft.id} onChange={(event) => setRuleDraft((current) => ({ ...current, id: event.currentTarget.value }))} />
          </Field>
          <Field label="Enabled">
            <SelectInput value={ruleDraft.enabled ? 'true' : 'false'} onChange={(event) => setRuleDraft((current) => ({ ...current, enabled: event.currentTarget.value === 'true' }))}>
              <option value="true">enabled</option>
              <option value="false">disabled</option>
            </SelectInput>
          </Field>
          <Field label="Path">
            <TextInput value={ruleDraft.path} onChange={(event) => setRuleDraft((current) => ({ ...current, path: event.currentTarget.value }))} placeholder="/checkout" />
          </Field>
          <Field label="Methods">
            <TextInput value={ruleDraft.methods} onChange={(event) => setRuleDraft((current) => ({ ...current, methods: event.currentTarget.value }))} placeholder="GET, POST" />
          </Field>
          <Field label="Client IP">
            <TextInput value={ruleDraft.clientIp} onChange={(event) => setRuleDraft((current) => ({ ...current, clientIp: event.currentTarget.value }))} placeholder="10.0.0.0/24" />
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Headers JSON">
            <TextArea rows={5} value={ruleDraft.headersJson} onChange={(event) => setRuleDraft((current) => ({ ...current, headersJson: event.currentTarget.value }))} />
          </Field>
          <Field label="Config override JSON">
            <TextArea rows={5} value={ruleDraft.configJson} onChange={(event) => setRuleDraft((current) => ({ ...current, configJson: event.currentTarget.value }))} />
          </Field>
          <Field label="Delivery JSON">
            <TextArea rows={5} value={ruleDraft.deliveryJson} onChange={(event) => setRuleDraft((current) => ({ ...current, deliveryJson: event.currentTarget.value }))} />
          </Field>
        </div>
        <div className="button-row">
          <Button tone="primary" disabled={createRuleMutation.isPending || updateRuleMutation.isPending} onClick={submitRule}>
            {ruleDraft.mode === 'create' ? 'Create rule' : 'Update rule'}
          </Button>
        </div>
      </Card>

      <Card title="Config history" subtitle="Inspect revisions, open sanitized snapshots and diffs, then roll back safely.">
        <div className="form-grid">
          <Field label="Selected revision">
            <SelectInput value={selectedRevisionId} onChange={(event) => setSelectedRevisionId(event.currentTarget.value)}>
              <option value="">Choose a revision</option>
              {(historyQuery.data?.revisions ?? []).map((revision) => (
                <option key={revision.id} value={revision.id}>
                  #{revision.sequence} {revision.id} {revision.isCurrent ? '(current)' : ''}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        <div className="button-row">
          <Button onClick={previewSelectedRevision}>View revision</Button>
          <Button onClick={() => {
            const revisions = historyQuery.data?.revisions ?? [];
            const selected = revisions.find((revision) => revision.id === selectedRevisionId);
            if (selected?.baseRevisionId) {
              void previewDiff(selected.baseRevisionId, selected.id);
            } else {
              pushToast('Selected revision has no previous baseline for diff.', 'error');
            }
          }}>
            View diff
          </Button>
          <Button tone="danger" disabled={rollbackMutation.isPending} onClick={rollbackSelectedRevision}>
            Roll back
          </Button>
        </div>

        <DataTable
          columns={[
            { key: 'id', header: 'Revision', render: (row) => <span className="mono-text">{row.id}</span> },
            { key: 'when', header: 'When', render: (row) => <span>{formatTime(row.createdAt)} · {formatRelativeTime(row.createdAt)}</span> },
            { key: 'source', header: 'Source', render: (row) => row.source },
            { key: 'summary', header: 'Summary', render: (row) => row.changeSummary || 'Updated configuration' },
            { key: 'changes', header: 'Changes', render: (row) => row.diffSummary?.total ?? 0 },
          ]}
          rows={historyQuery.data?.revisions ?? []}
          getRowKey={(row) => row.id}
          emptyMessage="No config revisions recorded yet."
        />

        {historyPayload ? (
          <Card title="Selected history payload">
            <CodeBlock language="json" value={JSON.stringify(historyPayload, null, 2)} />
          </Card>
        ) : null}
      </Card>
    </div>
  );
}
