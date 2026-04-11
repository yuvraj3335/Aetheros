// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OperatorUiStateProvider, useOperatorUiState } from '../../../src/ui/react-app/src/lib/ui-state.js';

function ToastHarness(): JSX.Element {
  const { pushToast, toasts } = useOperatorUiState();

  return (
    <div>
      <button type="button" onClick={() => pushToast('Saved', 'success')}>
        Push toast
      </button>
      {toasts.map((toast) => (
        <button key={toast.id} type="button">
          {toast.message}
        </button>
      ))}
    </div>
  );
}

describe('OperatorUiStateProvider', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('auto-dismisses toast messages after the configured timeout', () => {
    vi.useFakeTimers();

    render(
      <OperatorUiStateProvider>
        <ToastHarness />
      </OperatorUiStateProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Push toast' }));
    expect(screen.getByRole('button', { name: 'Saved' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3500);
    });

    expect(screen.queryByRole('button', { name: 'Saved' })).not.toBeInTheDocument();
  });

  it('clears pending toast timers when the provider unmounts', () => {
    vi.useFakeTimers();

    const view = render(
      <OperatorUiStateProvider>
        <ToastHarness />
      </OperatorUiStateProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Push toast' }));
    expect(vi.getTimerCount()).toBe(1);

    view.unmount();

    expect(vi.getTimerCount()).toBe(0);
    act(() => {
      vi.runAllTimers();
    });
  });
});
