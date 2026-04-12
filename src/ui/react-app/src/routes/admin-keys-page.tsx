import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent, type JSX } from 'react';
import { ConfirmationDialog } from '../components/confirmation-dialog.js';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Button,
  Card,
  ConfigViewer,
  DataTable,
  EmptyState,
  KeyValueList,
  MetricCard,
  MetricGrid,
  Notice,
  PageHeader,
  SelectInput,
  StackedField,
  TextInput,
} from '../components/ui.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog.js';
import {
  adminKeysQueryOptions,
  createAdminKeySafe,
  OPERATOR_QUERY_KEYS,
  readApiErrorMessage,
  revokeAdminKeySafe,
  rotateAdminKeySafe,
} from '../lib/api.js';
import { formatNumber, formatRelativeTime, formatTime } from '../lib/format.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  KEY_VALUE_STACK_CLASS,
  MONO_TEXT_CLASS,
  SUPPORT_RAIL_CLASS,
  SURFACE_PANEL_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
  TIMESTAMP_TEXT_CLASS,
} from '../lib/ui-classnames.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import type {
  AdminKeyCreateRequest,
  AdminKeyCreateResponse,
  AdminKeyResponse,
  AdminKeyRotateResponse,
  AdminKeysListResponse,
} from '../types/api.js';

const EXPIRING_WINDOW_MS = 24 * 60 * 60 * 1000;

type KeyStatus = 'active' | 'expiring' | 'expired' | 'revoked';

interface CreateKeyDraft {
  name: string;
  role: AdminKeyResponse['role'];
  scopes: string;
  expiresAt: string;
}

interface PlaintextKeyState {
  action: 'created' | 'rotated';
  key: AdminKeyResponse;
  plaintextKey: string;
}

const INITIAL_CREATE_KEY_DRAFT: CreateKeyDraft = {
  name: '',
  role: 'admin',
  scopes: '',
  expiresAt: '',
};

function getRequestErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function parseDateTimeLocalInput(value: string): string | undefined {
  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }

  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) {
    return undefined;
  }

  return new Date(parsed).toISOString();
}

function parseScopesInput(value: string): string[] {
  return Array.from(new Set(
    value
      .split(/[,\n]/)
      .map((scope) => scope.trim())
      .filter((scope) => scope.length > 0),
  ));
}

function getAdminKeyStatus(key: AdminKeyResponse, nowMs = Date.now()): KeyStatus {
  if (key.revokedAt) {
    return 'revoked';
  }

  if (!key.expiresAt) {
    return 'active';
  }

  const expiresAtMs = Date.parse(key.expiresAt);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) {
    return 'expired';
  }

  return expiresAtMs - nowMs <= EXPIRING_WINDOW_MS
    ? 'expiring'
    : 'active';
}

function getStatusTone(status: KeyStatus): 'success' | 'warning' | 'error' | 'muted' {
  switch (status) {
    case 'active':
      return 'success';
    case 'expiring':
      return 'warning';
    case 'expired':
      return 'error';
    default:
      return 'muted';
  }
}

function formatStatusLabel(status: KeyStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function sortAdminKeys(left: AdminKeyResponse, right: AdminKeyResponse): number {
  const statusOrder: Record<KeyStatus, number> = {
    active: 0,
    expiring: 1,
    expired: 2,
    revoked: 3,
  };
  const leftStatus = getAdminKeyStatus(left);
  const rightStatus = getAdminKeyStatus(right);

  return statusOrder[leftStatus] - statusOrder[rightStatus]
    || Date.parse(right.createdAt) - Date.parse(left.createdAt)
    || left.name.localeCompare(right.name);
}

function renderDateCell(value: string | null, emptyLabel: string): JSX.Element {
  if (!value) {
    return (
      <div className={KEY_VALUE_STACK_CLASS}>
        <span className={TABLE_PRIMARY_CLASS}>{emptyLabel}</span>
      </div>
    );
  }

  return (
    <div className={KEY_VALUE_STACK_CLASS}>
      <span className={TIMESTAMP_TEXT_CLASS}>{formatTime(value)}</span>
      <span className={TABLE_SUBTLE_CLASS}>{formatRelativeTime(value)}</span>
    </div>
  );
}

export function AdminKeysPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { pushToast } = useOperatorUiState();
  const adminKeysQuery = useQuery(adminKeysQueryOptions());
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createDraft, setCreateDraft] = useState<CreateKeyDraft>(INITIAL_CREATE_KEY_DRAFT);
  const [createError, setCreateError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminKeyResponse | null>(null);
  const [plaintextKeyState, setPlaintextKeyState] = useState<PlaintextKeyState | null>(null);
  const createNameInputRef = useRef<HTMLInputElement | null>(null);

  const invalidateAdminKeys = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.adminKeys });
  };

  const createMutation = useMutation({
    mutationFn: async (payload: AdminKeyCreateRequest) => createAdminKeySafe(payload),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await invalidateAdminKeys();
    },
  });

  const rotateMutation = useMutation({
    mutationFn: async (id: string) => rotateAdminKeySafe(id),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await invalidateAdminKeys();
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (id: string) => revokeAdminKeySafe(id),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await invalidateAdminKeys();
    },
  });

  const adminKeysUnavailable = adminKeysQuery.failureCount > 0 && !adminKeysQuery.data;
  const adminKeysLoading = !adminKeysUnavailable && adminKeysQuery.isPending && !adminKeysQuery.data;
  const rows = [...(adminKeysQuery.data?.keys ?? [])].sort(sortAdminKeys);
  const activeCount = rows.filter((row) => getAdminKeyStatus(row) === 'active').length;
  const expiringCount = rows.filter((row) => getAdminKeyStatus(row) === 'expiring').length;
  const expiredCount = rows.filter((row) => getAdminKeyStatus(row) === 'expired').length;
  const revokedCount = rows.filter((row) => getAdminKeyStatus(row) === 'revoked').length;

  const closeCreateDialog = (): void => {
    setCreateDialogOpen(false);
    setCreateDraft(INITIAL_CREATE_KEY_DRAFT);
    setCreateError(null);
  };

  const submitCreateKey = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();

    const name = createDraft.name.trim();
    if (!name) {
      setCreateError('Enter a non-empty name before creating the key.');
      return;
    }

    const expiresAt = parseDateTimeLocalInput(createDraft.expiresAt);
    if (createDraft.expiresAt.trim() && !expiresAt) {
      setCreateError('Enter a valid expiration timestamp or leave the field blank.');
      return;
    }

    const scopes = parseScopesInput(createDraft.scopes);

    const response = await createMutation.mutateAsync({
      name,
      role: createDraft.role,
      scopes,
      ...(expiresAt ? { expiresAt } : {}),
    });

    if (!response.ok) {
      setCreateError(readApiErrorMessage(response.body) ?? 'Failed to create the API key.');
      return;
    }

    const created = response.body as AdminKeyCreateResponse;

    closeCreateDialog();
    setPlaintextKeyState({
      action: 'created',
      key: created.key,
      plaintextKey: created.plaintextKey,
    });
    pushToast(`Created the ${created.key.name} API key.`, 'success');
  };

  const rotateKey = async (key: AdminKeyResponse): Promise<void> => {
    const response = await rotateMutation.mutateAsync(key.id);

    if (!response.ok) {
      pushToast(
        readApiErrorMessage(response.body) ?? `Failed to rotate ${key.name}.`,
        'error',
      );
      return;
    }

    const rotated = response.body as AdminKeyRotateResponse;

    setPlaintextKeyState({
      action: 'rotated',
      key: rotated.key,
      plaintextKey: rotated.plaintextKey,
    });
    pushToast(`Rotated the ${key.name} API key.`, 'success');
  };

  const revokeKey = async (): Promise<void> => {
    if (!revokeTarget) {
      return;
    }

    const target = revokeTarget;
    setRevokeTarget(null);

    const response = await revokeMutation.mutateAsync(target.id);
    if (!response.ok) {
      pushToast(
        readApiErrorMessage(response.body) ?? `Failed to revoke ${target.name}.`,
        'error',
      );
      return;
    }

    pushToast(`Revoked the ${target.name} API key.`, 'success');
  };

  const revealActionLabel = plaintextKeyState?.action === 'rotated'
    ? 'Copy the rotated API key now'
    : 'Copy the new API key now';

  const revealDescription = plaintextKeyState?.action === 'rotated'
    ? 'The replacement secret is shown once here after rotation. Copy it now before closing this dialog.'
    : 'The plaintext secret is shown once after creation. Copy it now before closing this dialog.';

  return (
    <>
      <DiscoveryPageTemplate
        header={(
          <PageHeader
            title="API keys"
            subtitle="Create scoped admin credentials, monitor rotation windows, and revoke secrets without leaving the operator UI."
            actions={(
              <Button onClick={() => setCreateDialogOpen(true)} tone="primary">
                Create key
              </Button>
            )}
          />
        )}
        notices={(
          <>
            {adminKeysLoading ? <Notice tone="info">Loading the managed admin API keys.</Notice> : null}
            {adminKeysUnavailable ? (
              <Notice tone="danger">
                {getRequestErrorMessage(adminKeysQuery.error, 'Aetheros could not load the managed admin API keys.')}
                <div className={BUTTON_ROW_CLASS}>
                  <Button onClick={() => void adminKeysQuery.refetch()}>Retry loading keys</Button>
                </div>
              </Notice>
            ) : null}
          </>
        )}
        lead={(
          <MetricGrid className="px-[var(--route-content-inline)]">
            <MetricCard
              label="Active"
              value={formatNumber(activeCount)}
              detail="Keys with no expiry or more than 24 hours remaining."
              tone="success"
            />
            <MetricCard
              label="Expiring"
              value={formatNumber(expiringCount)}
              detail="Keys expiring within the next 24 hours, including rotation grace-window secrets."
              tone="warning"
            />
            <MetricCard
              label="Expired"
              value={formatNumber(expiredCount)}
              detail="Expired secrets remain visible here so operators can confirm they are no longer valid."
              tone="error"
            />
            <MetricCard
              label="Revoked"
              value={formatNumber(revokedCount)}
              detail="Revoked secrets stay listed for auditability and operator review."
            />
          </MetricGrid>
        )}
        main={(
          <div className={SURFACE_PANEL_CLASS}>
            <Card
              title="Managed keys"
              subtitle="Review role, scope, expiry, and last-use posture before creating, rotating, or revoking credentials."
              className="border-t border-[var(--border-subtle)]"
            >
              {rows.length === 0 && !adminKeysLoading ? (
                <EmptyState
                  title="No managed API keys yet"
                  message="Create a scoped key to grant browser, automation, or CI access to the admin API."
                  actions={<Button onClick={() => setCreateDialogOpen(true)}>Create key</Button>}
                />
              ) : (
                <DataTable
                  columns={[
                    {
                      key: 'name',
                      header: 'Name',
                      render: (row: AdminKeysListResponse['keys'][number]) => (
                        <div className={KEY_VALUE_STACK_CLASS}>
                          <span className={TABLE_PRIMARY_CLASS}>{row.name}</span>
                          <span className={MONO_TEXT_CLASS}>{row.id}</span>
                        </div>
                      ),
                    },
                    {
                      key: 'role',
                      header: 'Role',
                      render: (row: AdminKeysListResponse['keys'][number]) => (
                        <Badge tone={row.role === 'admin' ? 'info' : 'default'}>
                          {row.role}
                        </Badge>
                      ),
                    },
                    {
                      key: 'scopes',
                      header: 'Scopes',
                      render: (row: AdminKeysListResponse['keys'][number]) => (
                        row.scopes.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {row.scopes.map((scope) => (
                              <Badge key={`${row.id}-${scope}`} tone="default">{scope}</Badge>
                            ))}
                          </div>
                        ) : (
                          <Badge tone="muted">Role only</Badge>
                        )
                      ),
                    },
                    {
                      key: 'created',
                      header: 'Created',
                      render: (row: AdminKeysListResponse['keys'][number]) => renderDateCell(row.createdAt, 'Not recorded'),
                    },
                    {
                      key: 'expires',
                      header: 'Expires',
                      render: (row: AdminKeysListResponse['keys'][number]) => renderDateCell(row.expiresAt, 'Does not expire'),
                    },
                    {
                      key: 'lastUsed',
                      header: 'Last used',
                      render: (row: AdminKeysListResponse['keys'][number]) => renderDateCell(row.lastUsedAt, 'Never used'),
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (row: AdminKeysListResponse['keys'][number]) => {
                        const status = getAdminKeyStatus(row);
                        return <Badge tone={getStatusTone(status)}>{formatStatusLabel(status)}</Badge>;
                      },
                    },
                    {
                      key: 'actions',
                      header: 'Actions',
                      render: (row: AdminKeysListResponse['keys'][number]) => {
                        const status = getAdminKeyStatus(row);
                        const canRotate = status === 'active' || status === 'expiring';
                        const canRevoke = status !== 'revoked';

                        return (
                          <div className={BUTTON_ROW_CLASS}>
                            <Button
                              busy={rotateMutation.isPending && rotateMutation.variables === row.id}
                              disabled={!canRotate}
                              size="xs"
                              tone="outline"
                              onClick={() => void rotateKey(row)}
                            >
                              Rotate {row.name}
                            </Button>
                            <Button
                              busy={revokeMutation.isPending && revokeMutation.variables === row.id}
                              disabled={!canRevoke}
                              size="xs"
                              tone="ghost"
                              onClick={() => setRevokeTarget(row)}
                            >
                              Revoke {row.name}
                            </Button>
                          </div>
                        );
                      },
                    },
                  ]}
                  rows={rows}
                  getRowKey={(row) => row.id}
                />
              )}
            </Card>
          </div>
        )}
        rail={(
          <div className={SUPPORT_RAIL_CLASS}>
            <Card
              title="Control-plane notes"
              subtitle="The existing backend auth rules continue to apply here."
            >
              <KeyValueList
                entries={[
                  { label: 'Required auth', value: 'manage:keys scope or admin role' },
                  { label: 'Plaintext display', value: 'Create and rotate responses only' },
                  { label: 'Viewer access', value: 'Viewer keys stay read-only unless scopes are granted' },
                ]}
              />
            </Card>
            <Notice tone="info">
              Rotated keys keep the prior secret valid until its grace-window expiry, so operators can update CI or browser credentials without an immediate cutoff.
            </Notice>
            <Notice tone="warning">
              Expiring status means the key will expire within 24 hours. Closed plaintext dialogs cannot be reopened from this page.
            </Notice>
          </div>
        )}
      />
      <Dialog
        open={createDialogOpen}
        onOpenChange={(nextOpen) => {
          if (createMutation.isPending) {
            return;
          }

          if (!nextOpen) {
            closeCreateDialog();
            return;
          }

          setCreateDialogOpen(true);
        }}
      >
        <DialogContent
          showCloseButton={!createMutation.isPending}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            createNameInputRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Create API key</DialogTitle>
            <DialogDescription>
              Issue a new admin API key, optionally scope it down, and decide whether it should expire automatically.
            </DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => void submitCreateKey(event)}>
            <StackedField label="Name" hint="Use a stable name so audit entries and browser recovery prompts stay recognizable.">
              <TextInput
                placeholder="ci-deploy"
                ref={createNameInputRef}
                value={createDraft.name}
                onChange={(event) => {
                  setCreateDraft((current) => ({ ...current, name: event.currentTarget.value }));
                  setCreateError(null);
                }}
              />
            </StackedField>
            <StackedField label="Role" hint="Admin keeps full mutating access; viewer stays read-only unless scopes are added.">
              <SelectInput
                aria-label="Role"
                value={createDraft.role}
                onChange={(event) => {
                  const nextRole = event.currentTarget.value === 'viewer' ? 'viewer' : 'admin';
                  setCreateDraft((current) => ({ ...current, role: nextRole }));
                  setCreateError(null);
                }}
              >
                <option value="admin">admin</option>
                <option value="viewer">viewer</option>
              </SelectInput>
            </StackedField>
            <StackedField label="Scopes" hint="Optional comma-separated scopes such as manage:keys or write:*." >
              <TextInput
                placeholder="manage:keys, write:*"
                value={createDraft.scopes}
                onChange={(event) => {
                  setCreateDraft((current) => ({ ...current, scopes: event.currentTarget.value }));
                  setCreateError(null);
                }}
              />
            </StackedField>
            <StackedField label="Expiry" hint="Leave blank for a non-expiring key.">
              <TextInput
                type="datetime-local"
                step={60}
                value={createDraft.expiresAt}
                onChange={(event) => {
                  setCreateDraft((current) => ({ ...current, expiresAt: event.currentTarget.value }));
                  setCreateError(null);
                }}
              />
            </StackedField>
            {createError ? <Notice tone="danger">{createError}</Notice> : null}
            <DialogFooter>
              <Button disabled={createMutation.isPending} tone="ghost" onClick={closeCreateDialog}>
                Cancel
              </Button>
              <Button busy={createMutation.isPending} tone="primary" type="submit">
                Create key
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={plaintextKeyState !== null} onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setPlaintextKeyState(null);
        }
      }}
      >
        <DialogContent className="w-[min(48rem,calc(100vw-2rem))]">
          <DialogHeader>
            <DialogTitle>{revealActionLabel}</DialogTitle>
            <DialogDescription>{revealDescription}</DialogDescription>
          </DialogHeader>
          {plaintextKeyState ? (
            <div className="grid gap-4">
              <KeyValueList
                entries={[
                  { label: 'Name', value: plaintextKeyState.key.name },
                  { label: 'Role', value: plaintextKeyState.key.role },
                  {
                    label: 'Scopes',
                    value: plaintextKeyState.key.scopes.length > 0
                      ? plaintextKeyState.key.scopes.join(', ')
                      : 'Role only',
                  },
                  {
                    label: 'Expires',
                    value: plaintextKeyState.key.expiresAt
                      ? formatTime(plaintextKeyState.key.expiresAt)
                      : 'Does not expire',
                  },
                ]}
              />
              <ConfigViewer
                meta="Plaintext"
                title="Plaintext API key"
                value={plaintextKeyState.plaintextKey}
              />
              <p className={BODY_TEXT_CLASS}>
                Closing this dialog clears the plaintext value from the operator UI. Copy it now if you need to update a browser tab, script, or CI secret store.
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <Button onClick={() => setPlaintextKeyState(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmationDialog
        busy={revokeMutation.isPending}
        confirmLabel="Revoke key"
        description={revokeTarget
          ? `Revoke ${revokeTarget.name} immediately. Any clients still using this secret will lose admin API access on the next request.`
          : 'Revoke the selected API key immediately.'}
        open={revokeTarget !== null}
        title="Revoke this API key"
        onConfirm={() => {
          void revokeKey();
        }}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setRevokeTarget(null);
          }
        }}
      />
    </>
  );
}
