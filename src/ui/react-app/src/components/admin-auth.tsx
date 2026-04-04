import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  clearAdminApiKey,
  closeAdminAuthPrompt,
  openAdminAuthPrompt,
  setAdminApiKey,
  useAdminAuthState,
} from '../lib/admin-auth.js';
import { OPERATOR_QUERY_KEYS } from '../lib/api.js';
import { cn } from '../lib/format.js';
import { BODY_TEXT_CLASS, BUTTON_ROW_CLASS, EYEBROW_CLASS, SECTION_TITLE_CLASS } from '../lib/ui-classnames.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Button, Field, Notice, TextInput } from './ui.js';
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
    return 'Saved admin key was rejected';
  }

  if (reason === 'missing') {
    return 'Admin authentication required';
  }

  return 'Admin authentication';
}

function getPromptDescription(reason: ReturnType<typeof useAdminAuthState>['promptReason']): string {
  if (reason === 'expired') {
    return 'Replace the browser-scoped key for this tab, then retry the action that failed.';
  }

  if (reason === 'missing') {
    return 'Store an admin API key for this browser tab so secured mutation workflows can continue without leaving the UI.';
  }

  return 'Store an admin API key for this browser tab when this deployment uses API-key auth. If the deployment authenticates through mTLS or an upstream proxy, you can leave this empty and continue through that flow instead.';
}

export function AdminAuthAction(): JSX.Element {
  const { apiKey } = useAdminAuthState();

  return (
    <ShadcnButton
      className="h-8 shrink-0 rounded-full border-transparent bg-transparent px-3 py-0 text-[0.85rem] font-medium tracking-[-0.01em] text-[var(--text-muted)] shadow-none hover:border-[var(--border-subtle)] hover:bg-[hsl(0_0%_100%_/_0.84)] hover:text-[var(--text)]"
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
  const { apiKey, credentialsVersion, promptMessage, promptOpen, promptReason } = useAdminAuthState();
  const [draft, setDraft] = useState('');
  const lastCredentialsVersionRef = useRef(credentialsVersion);

  useEffect(() => {
    if (lastCredentialsVersionRef.current === credentialsVersion) {
      return;
    }

    lastCredentialsVersionRef.current = credentialsVersion;
    void Promise.all(
      AUTH_REFRESH_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  }, [credentialsVersion, queryClient]);

  useEffect(() => {
    if (!promptOpen) {
      return;
    }

    setDraft('');
  }, [promptOpen]);

  if (!promptOpen) {
    return null;
  }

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
    <Dialog open={promptOpen} onOpenChange={(nextOpen) => {
      if (!nextOpen) {
        closeAdminAuthPrompt();
      }
    }}
    >
      <DialogContent className="gap-4" showCloseButton={false}>
        <DialogHeader className="grid gap-2">
          <p className={EYEBROW_CLASS}>Admin auth</p>
          <DialogTitle className={SECTION_TITLE_CLASS}>{getPromptTitle(promptReason)}</DialogTitle>
          <DialogDescription className={BODY_TEXT_CLASS}>
            {getPromptDescription(promptReason)}
          </DialogDescription>
        </DialogHeader>

        <Notice tone={promptReason === 'manual' ? 'info' : 'warning'}>
          {promptMessage}
        </Notice>

        {apiKey.length > 0 ? (
          <Notice tone="info">
            A key is already stored for this browser tab. Saving a new value replaces it.
          </Notice>
        ) : null}

        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            handleSave();
          }}
        >
          <Field
            label="Admin API key"
            hint="Stored in sessionStorage for this browser tab only. PlugCore does not create cookies or server-side sessions for this flow."
          >
            <TextInput
              autoFocus
              autoComplete="off"
              name="admin-api-key"
              placeholder="paste-admin-api-key"
              type="password"
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
            />
          </Field>

          <div className={cn(BUTTON_ROW_CLASS, 'justify-start')}>
            <Button tone="primary" type="submit" disabled={draft.trim().length === 0}>
              Save key
            </Button>
            {apiKey.length > 0 ? (
              <Button tone="ghost" type="button" onClick={handleClear}>
                Clear saved key
              </Button>
            ) : null}
            <Button tone="ghost" type="button" onClick={() => closeAdminAuthPrompt()}>
              Close
            </Button>
          </div>
        </form>

        <p className="m-0 text-[var(--text-muted)] text-[var(--type-supporting)] leading-[1.5]">
          mTLS and proxy-authenticated deployments remain supported: if requests already succeed without a saved key,
          leave this empty and continue through the upstream browser auth flow instead.
        </p>
      </DialogContent>
    </Dialog>
  );
}
