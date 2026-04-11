import { useMemo, useState, type JSX } from 'react';
import {
  useCreateRuleMutation,
  useDeleteRuleMutation,
  useRulesQuery,
  useTestRuleMutation,
  useUpdateRuleMutation,
} from '../hooks/use-operator-data.js';
import { parseJsonText } from '../lib/logging-config.js';
import { cn, formatRelativeTime } from '../lib/format.js';
import { BUTTON_ROW_CLASS } from '../lib/ui-classnames.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import type {
  RuleCreateRequest,
  RulesResponse,
  RuleTestResponse,
  RuleUpdateRequest,
} from '../types/api.js';
import {
  Badge,
  Button,
  ConfigViewer,
  DataTable,
  Field,
  KeyValueList,
  Notice,
  SelectInput,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { ConfirmationDialog } from '../components/confirmation-dialog.js';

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

type RuleRow = RulesResponse[number];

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

  const basePayload = {
    enabled: draft.enabled,
    plugin: 'logging' as const,
    match: {
      path: draft.path || undefined,
      methods: draft.methods.split(',').map((entry) => entry.trim()).filter(Boolean),
      clientIp: draft.clientIp || undefined,
      headers: headers.value,
    },
    config: config.value,
    delivery: delivery.value,
  } satisfies RuleUpdateRequest;

  return {
    createPayload: {
      id: draft.id || undefined,
      ...basePayload,
    } satisfies RuleCreateRequest,
    updatePayload: basePayload,
  };
}

function buildRuleDraft(row: RuleRow): RuleDraft {
  return {
    mode: 'update',
    id: row.id ?? '',
    enabled: row.enabled !== false,
    path: Array.isArray(row.match?.path) ? row.match.path.join(',') : String(row.match?.path ?? ''),
    methods: row.match?.methods?.join(',') ?? '',
    clientIp: Array.isArray(row.match?.clientIp) ? row.match.clientIp.join(',') : String(row.match?.clientIp ?? ''),
    headersJson: JSON.stringify(row.match?.headers ?? {}, null, 2),
    configJson: JSON.stringify(row.config ?? {}, null, 2),
    deliveryJson: JSON.stringify(row.delivery ?? {}, null, 2),
  };
}

function buildRuleTestFacts(payload: RuleTestResponse): Array<{ label: string; value: string }> {
  return [
    { label: 'Events tested', value: String(payload.totalTested) },
    { label: 'Matched events', value: String(payload.matchedEvents.length) },
    { label: 'Output matches', value: String(payload.outputMatches?.length ?? 0) },
  ];
}

export function RulesWorkspace({ className }: { className?: string } = {}): JSX.Element {
  const rulesQuery = useRulesQuery();
  const createRuleMutation = useCreateRuleMutation();
  const updateRuleMutation = useUpdateRuleMutation();
  const deleteRuleMutation = useDeleteRuleMutation();
  const testRuleMutation = useTestRuleMutation();
  const { pushToast } = useOperatorUiState();

  const [ruleDraft, setRuleDraft] = useState<RuleDraft>(DEFAULT_RULE_DRAFT);
  const [ruleDeleteTarget, setRuleDeleteTarget] = useState<string | null>(null);
  const [ruleTestId, setRuleTestId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<RuleTestResponse | null>(null);

  const rulesLoading = rulesQuery.isLoading && !rulesQuery.data;
  const rulesUnavailable = rulesQuery.isError && !rulesQuery.data;
  const ruleUpdateRequiresId = ruleDraft.mode === 'update' && !ruleDraft.id.trim();
  const ruleHeadersValidation = useMemo(
    () => parseJsonText<Record<string, string>>(ruleDraft.headersJson, 'Rule headers JSON'),
    [ruleDraft.headersJson],
  );
  const ruleConfigValidation = useMemo(
    () => parseJsonText<Record<string, unknown>>(ruleDraft.configJson, 'Rule config JSON'),
    [ruleDraft.configJson],
  );
  const ruleDeliveryValidation = useMemo(
    () => parseJsonText<Record<string, unknown>>(ruleDraft.deliveryJson, 'Rule delivery JSON'),
    [ruleDraft.deliveryJson],
  );
  const ruleDraftHasErrors = ruleUpdateRequiresId
    || !ruleHeadersValidation.ok
    || !ruleConfigValidation.ok
    || !ruleDeliveryValidation.ok;

  const setRuleDraftValue = <Key extends keyof RuleDraft>(key: Key, value: RuleDraft[Key]) => {
    setRuleDraft((current) => ({ ...current, [key]: value }));
  };

  const deleteRuleById = async (id: string): Promise<void> => {
    const response = await deleteRuleMutation.mutateAsync(id);
    if (response.ok) {
      pushToast('Rule deleted.', 'success');
      return;
    }

    pushToast(response.body && 'error' in response.body ? response.body.error : 'Delete failed', 'error');
  };

  const submitRule = async () => {
    if (ruleDraftHasErrors) {
      pushToast('Fix the inline rule validation errors before saving.', 'error');
      return;
    }

    const built = buildRulePayload(ruleDraft);
    if ('error' in built) {
      pushToast(built.error ?? 'Invalid rule payload', 'error');
      return;
    }

    const response = ruleDraft.mode === 'create'
      ? await createRuleMutation.mutateAsync(built.createPayload)
      : await updateRuleMutation.mutateAsync({ id: ruleDraft.id, body: built.updatePayload });

    if (response.ok) {
      pushToast(`Rule ${ruleDraft.mode === 'create' ? 'created' : 'updated'}.`, 'success');
      setRuleDraft(DEFAULT_RULE_DRAFT);
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Rule update failed', 'error');
    }
  };

  return (
    <>
      <div className={cn('grid gap-4', className)}>
        {rulesLoading ? (
          <Notice tone="info">Loading the current rule list.</Notice>
        ) : null}
        {rulesUnavailable ? (
          <Notice tone="danger">
            Aetheros could not load the current rules. Check the admin API and retry before making edits from this page.
            <div className={BUTTON_ROW_CLASS}>
              <Button onClick={() => void rulesQuery.refetch()}>Retry loading rules</Button>
            </div>
          </Notice>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
            Rules {(rulesQuery.data?.length ?? 0) > 0 ? `· ${rulesQuery.data?.length}` : ''}
          </p>
          <Button tone="primary" onClick={() => setRuleDraft({ ...DEFAULT_RULE_DRAFT, mode: 'create' })}>
            Create rule
          </Button>
        </div>

        {!rulesUnavailable ? (
          <DataTable
            columns={[
              { key: 'id', header: 'Rule', render: (row) => row.id ?? '(generated)' },
              {
                key: 'enabled',
                header: 'Enabled',
                render: (row) => (
                  <Badge tone={row.enabled === false ? 'warning' : 'success'}>
                    {row.enabled === false ? 'disabled' : 'enabled'}
                  </Badge>
                ),
              },
              { key: 'match', header: 'Match', render: (row) => JSON.stringify(row.match) },
              { key: 'matches', header: 'Matches', render: (row) => row.stats?.totalMatches ?? 0 },
              {
                key: 'last',
                header: 'Last match',
                render: (row) => row.stats?.lastMatchAt ? formatRelativeTime(row.stats.lastMatchAt) : 'Never',
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (row) => {
                  const nextRuleTestId = row.id ?? '(generated)';
                  const testingRule = testRuleMutation.isPending && ruleTestId === nextRuleTestId;

                  return (
                    <div className={BUTTON_ROW_CLASS}>
                      <Button onClick={() => setRuleDraft(buildRuleDraft(row))}>
                        Edit
                      </Button>
                      <Button
                        disabled={testRuleMutation.isPending}
                        onClick={async () => {
                          setRuleTestId(nextRuleTestId);
                          const response = await testRuleMutation.mutateAsync({
                            id: row.id,
                            match: row.match,
                            config: row.config,
                            delivery: row.delivery,
                            enabled: row.enabled,
                          });
                          if (response.ok) {
                            setTestResult(response.body);
                          } else {
                            setTestResult(null);
                            pushToast(response.body && 'error' in response.body ? response.body.error : 'Rule test failed', 'error');
                          }
                          setRuleTestId(null);
                        }}
                      >
                        {testingRule ? 'Testing...' : 'Test'}
                      </Button>
                      <Button tone="danger" onClick={() => row.id && setRuleDeleteTarget(row.id)}>
                        Delete
                      </Button>
                    </div>
                  );
                },
              },
            ]}
            rows={rulesQuery.data ?? []}
            getRowKey={(row, index) => row.id ?? `rule-${index}`}
            emptyMessage="No rules configured."
          />
        ) : null}

        <div className="mt-2 border-t border-[var(--border-subtle)] pt-5">
          <p className="mb-3 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
            {ruleDraft.mode === 'update' ? `Editing rule ${ruleDraft.id || '...'}` : 'New rule'}
          </p>
          <div className="grid gap-3 min-[960px]:grid-cols-2">
            <div className="grid gap-3">
              <Field label="Mode">
                <SelectInput
                  value={ruleDraft.mode}
                  onChange={(event) => setRuleDraftValue('mode', event.currentTarget.value as 'create' | 'update')}
                >
                  <option value="create">Create</option>
                  <option value="update">Update</option>
                </SelectInput>
              </Field>
              <Field
                error={ruleUpdateRequiresId ? 'Update mode needs a Rule ID.' : undefined}
                label="Rule ID"
                hint={
                  ruleDraft.mode === 'update'
                    ? 'Use Edit from the table or enter the exact rule ID you want to update.'
                    : 'Optional. Leave blank to let Aetheros generate an ID for a new rule.'
                }
              >
                <TextInput
                  aria-invalid={ruleUpdateRequiresId ? true : undefined}
                  value={ruleDraft.id}
                  onChange={(event) => setRuleDraftValue('id', event.currentTarget.value)}
                />
              </Field>
              <Field label="Enabled">
                <SelectInput
                  value={ruleDraft.enabled ? 'true' : 'false'}
                  onChange={(event) => setRuleDraftValue('enabled', event.currentTarget.value === 'true')}
                >
                  <option value="true">enabled</option>
                  <option value="false">disabled</option>
                </SelectInput>
              </Field>
              <Field label="Path">
                <TextInput
                  value={ruleDraft.path}
                  onChange={(event) => setRuleDraftValue('path', event.currentTarget.value)}
                  placeholder="/checkout"
                />
              </Field>
              <Field label="Methods">
                <TextInput
                  value={ruleDraft.methods}
                  onChange={(event) => setRuleDraftValue('methods', event.currentTarget.value)}
                  placeholder="GET, POST"
                />
              </Field>
              <Field label="Client IP">
                <TextInput
                  value={ruleDraft.clientIp}
                  onChange={(event) => setRuleDraftValue('clientIp', event.currentTarget.value)}
                  placeholder="10.0.0.0/24"
                />
              </Field>
            </div>
            <div className="grid content-start gap-3">
              <Field error={ruleHeadersValidation.ok ? undefined : ruleHeadersValidation.error} label="Headers JSON">
                <TextArea
                  aria-invalid={ruleHeadersValidation.ok ? undefined : true}
                  className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                  rows={4}
                  value={ruleDraft.headersJson}
                  onChange={(event) => setRuleDraftValue('headersJson', event.currentTarget.value)}
                />
              </Field>
              <Field error={ruleConfigValidation.ok ? undefined : ruleConfigValidation.error} label="Config override JSON">
                <TextArea
                  aria-invalid={ruleConfigValidation.ok ? undefined : true}
                  className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                  rows={4}
                  value={ruleDraft.configJson}
                  onChange={(event) => setRuleDraftValue('configJson', event.currentTarget.value)}
                />
              </Field>
              <Field error={ruleDeliveryValidation.ok ? undefined : ruleDeliveryValidation.error} label="Delivery JSON">
                <TextArea
                  aria-invalid={ruleDeliveryValidation.ok ? undefined : true}
                  className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                  rows={4}
                  value={ruleDraft.deliveryJson}
                  onChange={(event) => setRuleDraftValue('deliveryJson', event.currentTarget.value)}
                />
              </Field>
            </div>
          </div>

          <div className="mt-3 flex gap-2">
            <Button
              busy={createRuleMutation.isPending || updateRuleMutation.isPending}
              tone="primary"
              disabled={ruleDraftHasErrors}
              onClick={submitRule}
            >
              {ruleDraft.mode === 'create' ? 'Create rule' : 'Update rule'}
            </Button>
            <Button tone="ghost" onClick={() => setRuleDraft(DEFAULT_RULE_DRAFT)}>
              Reset draft
            </Button>
          </div>
        </div>

        {testResult ? (
          <div className="mt-4 grid gap-3 border-t border-[var(--border-subtle)] pt-4">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
              Test result
            </p>
            {testResult.deliverySummary ? (
              <Notice tone="info">
                Delivery posture includes {testResult.deliverySummary.outputs.length} matched output
                {testResult.deliverySummary.outputs.length === 1 ? '' : 's'} for this rule preview.
              </Notice>
            ) : null}
            <KeyValueList entries={buildRuleTestFacts(testResult)} />
            <ConfigViewer
              title="Raw rule test payload"
              meta="JSON"
              value={JSON.stringify(testResult, null, 2)}
            />
          </div>
        ) : null}
      </div>
      <ConfirmationDialog
        confirmLabel="Delete rule"
        confirmTone="danger"
        description={ruleDeleteTarget
          ? `Delete rule ${ruleDeleteTarget} from the live rule set. This removes it immediately from future request matching.`
          : 'Delete the selected rule from the live rule set.'}
        open={ruleDeleteTarget !== null}
        title="Delete this rule?"
        onConfirm={() => {
          if (!ruleDeleteTarget) {
            return;
          }

          const nextRuleId = ruleDeleteTarget;
          setRuleDeleteTarget(null);
          void deleteRuleById(nextRuleId);
        }}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setRuleDeleteTarget(null);
          }
        }}
      />
    </>
  );
}
