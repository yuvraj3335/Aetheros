import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type JSX } from 'react';
import {
  clearAdminApiKey,
  closeAdminAuthPrompt,
  openAdminAuthPrompt,
  setAdminApiKey,
  useAdminAuthState,
} from '../lib/admin-auth.js';
import { OPERATOR_QUERY_KEYS } from '../lib/api.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Button, TextInput } from './ui.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog.js';
import { Button as ShadcnButton } from './ui/button.js';

const AUTH_REFRESH_KEYS = [
  OPERATOR_QUERY_KEYS.health,
  OPERATOR_QUERY_KEYS.config,
  OPERATOR_QUERY_KEYS.recipes,
  OPERATOR_QUERY_KEYS.openApi,
  OPERATOR_QUERY_KEYS.plugins,
  OPERATOR_QUERY_KEYS.plugin,
  OPERATOR_QUERY_KEYS.rules,
  OPERATOR_QUERY_KEYS.capabilities,
  OPERATOR_QUERY_KEYS.metricsJson,
  OPERATOR_QUERY_KEYS.alerts,
  OPERATOR_QUERY_KEYS.metricsTransitions,
  OPERATOR_QUERY_KEYS.configHistory,
  OPERATOR_QUERY_KEYS.recentEvents,
  OPERATOR_QUERY_KEYS.aggregateEvents,
  OPERATOR_QUERY_KEYS.eventsRoot,
] as const;

function getPromptTitle(reason: ReturnType<typeof useAdminAuthState>['promptReason']): string {
  if (reason === 'expired') {
    return 'Session expired';
  }

  if (reason === 'missing') {
    return 'Authentication required';
  }

  return 'Admin authentication';
}

function invalidateAuthQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  refetchType: 'active' | 'none',
): Promise<unknown[]> {
  return Promise.all(
    AUTH_REFRESH_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey, refetchType })),
  );
}

async function clearAuthQueries(queryClient: ReturnType<typeof useQueryClient>): Promise<void> {
  await Promise.all(
    AUTH_REFRESH_KEYS.map((queryKey) => queryClient.cancelQueries({ queryKey })),
  );

  AUTH_REFRESH_KEYS.forEach((queryKey) => {
    queryClient.removeQueries({ queryKey });
  });
}

export function AdminAuthAction(): JSX.Element {
  const { apiKey } = useAdminAuthState();

  return (
    <ShadcnButton
      className="inline-flex h-7 shrink-0 items-center justify-center rounded-md border-transparent bg-transparent px-2.5 py-0 text-xs font-medium text-[var(--text-muted)] shadow-none transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
      size="sm"
      type="button"
      variant="ghost"
      onClick={() => openAdminAuthPrompt({ reason: 'manual' })}
    >
      {apiKey.length > 0 ? 'Admin key saved' : 'Admin auth'}
    </ShadcnButton>
  );
}

export function AdminAuthPrompt(): JSX.Element | null {
  const queryClient = useQueryClient();
  const { pushToast } = useOperatorUiState();
  const {
    apiKey,
    authFailureVersion,
    credentialsVersion,
    promptMessage,
    promptOpen,
    promptReason,
  } = useAdminAuthState();
  const lastAuthFailureVersionRef = useRef(authFailureVersion);
  const lastCredentialsVersionRef = useRef(credentialsVersion);

  useEffect(() => {
    if (lastAuthFailureVersionRef.current === authFailureVersion) {
      return;
    }

    lastAuthFailureVersionRef.current = authFailureVersion;
    void clearAuthQueries(queryClient);
  }, [authFailureVersion, queryClient]);

  useEffect(() => {
    if (lastCredentialsVersionRef.current === credentialsVersion) {
      return;
    }

    lastCredentialsVersionRef.current = credentialsVersion;
    void invalidateAuthQueries(queryClient, 'active');
  }, [credentialsVersion, queryClient]);

  if (!promptOpen) {
    return null;
  }

  return (
    <AdminAuthPromptDialog
      apiKey={apiKey}
      promptMessage={promptMessage}
      promptReason={promptReason}
      pushToast={pushToast}
    />
  );
}

function AdminAuthPromptDialog({
  apiKey,
  promptMessage,
  promptReason,
  pushToast,
}: {
  apiKey: string;
  promptMessage: string | null;
  promptReason: ReturnType<typeof useAdminAuthState>['promptReason'];
  pushToast: ReturnType<typeof useOperatorUiState>['pushToast'];
}): JSX.Element {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = (): void => {
    if (draft.trim().length === 0) {
      return;
    }

    const hadStoredKey = apiKey.length > 0;
    setAdminApiKey(draft);
    pushToast(
      hadStoredKey
        ? 'Admin API key updated for this browser tab.'
        : 'Admin API key saved for this browser tab.',
      'success',
    );
  };

  const handleClear = (): void => {
    clearAdminApiKey();
    setDraft('');
    pushToast('Saved admin API key cleared from this browser tab.', 'info');
  };

  return (
    <Dialog open onOpenChange={(nextOpen) => {
      if (!nextOpen) {
        closeAdminAuthPrompt();
      }
    }}
    >
      <DialogContent
        className="max-w-md gap-0 overflow-hidden p-0"
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <div className="p-6 pb-4">
          <DialogHeader className="grid gap-1.5">
            <DialogTitle className="text-lg font-semibold tracking-tight">
              {getPromptTitle(promptReason)}
            </DialogTitle>
            <DialogDescription className="text-[0.85rem] leading-[1.5] text-[var(--text-muted)]">
              {promptMessage}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form
          className="grid gap-0"
          onSubmit={(event) => {
            event.preventDefault();
            handleSave();
          }}
        >
          <div className="px-6 pb-6">
            <div className="grid gap-2">
              <label className="text-sm font-medium text-[var(--text)]" htmlFor="admin-api-key">
                Admin API key
              </label>
              <TextInput
                autoComplete="off"
                className="font-mono text-sm"
                id="admin-api-key"
                name="admin-api-key"
                onChange={(event) => setDraft(event.currentTarget.value)}
                placeholder="paste-admin-api-key"
                ref={inputRef}
                type="password"
                value={draft}
              />
              {apiKey.length > 0 ? (
                <p className="text-[0.8rem] text-[var(--text-muted)]">
                  A key is already stored. Saving a new value will replace it.
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-6 py-4">
            <p className="text-xs text-[var(--text-muted)]">
              Stored locally in <code className="font-mono text-[0.7rem]">sessionStorage</code>
            </p>
            <div className="flex items-center gap-2">
              <Button tone="ghost" type="button" onClick={() => closeAdminAuthPrompt()}>
                Cancel
              </Button>
              {apiKey.length > 0 ? (
                <Button className="text-[var(--error)] hover:bg-[var(--error-surface)] hover:text-[var(--error-deep)]" tone="ghost" type="button" onClick={handleClear}>
                  Clear key
                </Button>
              ) : null}
              <Button disabled={draft.trim().length === 0} tone="primary" type="submit">
                Save key
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
