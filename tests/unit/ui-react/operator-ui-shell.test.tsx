// @vitest-environment jsdom

import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getLatestEventSource,
  installOperatorUiMocks,
  renderOperatorUiAt,
  resetOperatorUiTestState,
} from './test-helpers.js';

describe('React operator UI shell', () => {
  beforeEach(() => {
    installOperatorUiMocks();
  });

  afterEach(() => {
    cleanup();
    resetOperatorUiTestState();
  });

  it('renders the React shell and keeps the compatibility alias visible', async () => {
    renderOperatorUiAt('/ui/');

    expect(screen.getByRole('heading', { name: 'Operator UI' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Recipes' })).toBeInTheDocument();
    expect(screen.getByText(/\/ui-legacy/i)).toBeInTheDocument();

    await screen.findByRole('heading', { name: 'Dashboard' });
    await screen.findByText('Quick paths');
    await waitFor(() => {
      expect(screen.getByText('Logging active')).toBeInTheDocument();
    });
  });

  it('supports deep links under the /ui-legacy compatibility basename', async () => {
    renderOperatorUiAt('/ui-legacy/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/ui-legacy');
    await screen.findByText('Create or update processing assets');
  });

  it('applies SSE health updates through the TanStack Query cache', async () => {
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Dashboard' });

    const source = getLatestEventSource();
    source.emit('health', {
      health: {
        status: 'ok',
        uptime: 3_600_000,
        plugins: 3,
      },
    });

    await waitFor(() => {
      expect(screen.getByText('3 plugin(s), up 1h 0m')).toBeInTheDocument();
    });
  });
});
