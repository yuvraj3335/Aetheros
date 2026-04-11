import type { JSX, PropsWithChildren } from 'react';
import { useOperatorUiState } from './ui-state.js';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger' | 'error';

interface ToastContextValue {
  pushToast(message: string, tone?: ToastTone): void;
}

export function ToastProvider({ children }: PropsWithChildren): JSX.Element {
  return <>{children}</>;
}

export function useToast(): ToastContextValue {
  const { pushToast } = useOperatorUiState();

  return {
    pushToast(message, tone = 'info') {
      pushToast(message, tone === 'danger' ? 'error' : tone);
    },
  };
}
