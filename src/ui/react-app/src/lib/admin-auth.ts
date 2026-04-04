import { useSyncExternalStore } from 'react';

export const ADMIN_API_KEY_STORAGE_KEY = 'plugcore.adminApiKey';

export type AdminAuthPromptReason = 'manual' | 'missing' | 'expired';

export interface AdminAuthSnapshot {
  apiKey: string;
  credentialsVersion: number;
  promptOpen: boolean;
  promptMessage: string | null;
  promptReason: AdminAuthPromptReason;
}

type AdminAuthListener = () => void;

const listeners = new Set<AdminAuthListener>();

const INITIAL_SNAPSHOT: AdminAuthSnapshot = {
  apiKey: '',
  credentialsVersion: 0,
  promptOpen: false,
  promptMessage: null,
  promptReason: 'manual',
};

let initialized = false;
let snapshot: AdminAuthSnapshot = INITIAL_SNAPSHOT;

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

function canUseSessionStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

function readStoredApiKey(): string {
  if (!canUseSessionStorage()) {
    return '';
  }

  try {
    return window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

function writeStoredApiKey(apiKey: string): void {
  if (!canUseSessionStorage()) {
    return;
  }

  try {
    if (apiKey.length > 0) {
      window.sessionStorage.setItem(ADMIN_API_KEY_STORAGE_KEY, apiKey);
      return;
    }

    window.sessionStorage.removeItem(ADMIN_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage failures so the UI can continue in restricted environments.
  }
}

function ensureInitialized(): void {
  if (initialized) {
    return;
  }

  initialized = true;
  snapshot = {
    ...snapshot,
    apiKey: readStoredApiKey(),
  };
}

function setSnapshot(nextSnapshot: AdminAuthSnapshot): void {
  snapshot = nextSnapshot;
  notifyListeners();
}

function getDefaultPromptMessage(reason: AdminAuthPromptReason): string {
  if (reason === 'expired') {
    return 'The saved admin credential was rejected. Enter a fresh admin API key or finish the upstream auth flow, then retry.';
  }

  if (reason === 'missing') {
    return 'This action requires admin authentication. Enter an admin API key for this browser tab or finish the upstream auth flow, then retry.';
  }

  return 'Store an admin API key for this browser tab when this deployment uses API-key auth. mTLS or proxy-authenticated deployments can continue without saving a key.';
}

export function subscribeToAdminAuth(listener: AdminAuthListener): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAdminAuthSnapshot(): AdminAuthSnapshot {
  ensureInitialized();
  return snapshot;
}

export function useAdminAuthState(): AdminAuthSnapshot {
  return useSyncExternalStore(subscribeToAdminAuth, getAdminAuthSnapshot, getAdminAuthSnapshot);
}

export function getAdminApiKey(): string {
  ensureInitialized();
  return snapshot.apiKey;
}

export function buildAdminAuthHeaders(): Headers {
  const headers = new Headers();
  const apiKey = getAdminApiKey();
  if (apiKey.length > 0) {
    headers.set('x-api-key', apiKey);
  }
  return headers;
}

export function setAdminApiKey(nextApiKey: string): void {
  ensureInitialized();
  const apiKey = nextApiKey.trim();
  writeStoredApiKey(apiKey);
  setSnapshot({
    apiKey,
    credentialsVersion: snapshot.credentialsVersion + 1,
    promptOpen: false,
    promptMessage: null,
    promptReason: snapshot.promptReason,
  });
}

export function clearAdminApiKey(): void {
  ensureInitialized();
  writeStoredApiKey('');
  setSnapshot({
    ...snapshot,
    apiKey: '',
    credentialsVersion: snapshot.credentialsVersion + 1,
  });
}

export function openAdminAuthPrompt(options: {
  message?: string | null;
  reason?: AdminAuthPromptReason;
} = {}): void {
  ensureInitialized();
  const reason = options.reason ?? (snapshot.apiKey.length > 0 ? 'expired' : 'missing');
  const promptMessage = options.message?.trim() || getDefaultPromptMessage(reason);

  if (
    snapshot.promptOpen
    && snapshot.promptMessage === promptMessage
    && snapshot.promptReason === reason
  ) {
    return;
  }

  setSnapshot({
    ...snapshot,
    promptOpen: true,
    promptMessage,
    promptReason: reason,
  });
}

export function closeAdminAuthPrompt(): void {
  ensureInitialized();
  if (!snapshot.promptOpen) {
    return;
  }

  setSnapshot({
    ...snapshot,
    promptOpen: false,
  });
}

export function resetAdminAuthStateForTests(): void {
  initialized = false;
  snapshot = INITIAL_SNAPSHOT;
  listeners.clear();
}
