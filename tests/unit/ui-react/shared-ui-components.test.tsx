// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastViewport } from '../../../src/ui/react-app/src/components/ui.js';
import { OperatorUiStateProvider, useOperatorUiState } from '../../../src/ui/react-app/src/lib/ui-state.js';

function ToastHarness(): JSX.Element {
  const { pushToast } = useOperatorUiState();

  return (
    <>
      <button type="button" onClick={() => pushToast('Saved config', 'success')}>
        Push toast
      </button>
      <ToastViewport />
    </>
  );
}

describe('shared UI components', () => {
  afterEach(() => {
    cleanup();
  });

  it('announces toast updates through an atomic live region', async () => {
    const { container } = render(
      <OperatorUiStateProvider>
        <ToastHarness />
      </OperatorUiStateProvider>,
    );

    expect(container.querySelector('.toast-viewport')).toHaveAttribute('aria-atomic', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Push toast' }));
    expect(await screen.findByRole('button', { name: 'Saved config' })).toBeInTheDocument();
  });
});
