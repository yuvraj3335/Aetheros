// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  MetricCard,
  MetricGrid,
  PageHeader,
  TextInput,
  ToastViewport,
} from '../../../src/ui/react-app/src/components/ui.js';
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

function SharedPrimitiveHarness(): JSX.Element {
  return (
    <div>
      <PageHeader
        title="Runtime layout"
        subtitle="Shared shell primitives"
        description={<p>Calmer shared styles should still preserve the same reusable structure.</p>}
        actions={<Button tone="primary">Review changes</Button>}
      />
      <Card
        title="Runtime summary"
        subtitle="Key signals stay grouped under the same shared card header structure."
        actions={<Button tone="ghost">Secondary action</Button>}
      >
        <MetricGrid>
          <MetricCard label="Destinations" value="3" detail="2 healthy, 1 degraded" />
        </MetricGrid>
        <Field label="Destination URL" hint="Use HTTPS when possible.">
          <TextInput placeholder="https://logs.example.com/v1/input" />
        </Field>
        <DataTable
          columns={[
            {
              key: 'id',
              header: 'Destination',
              render: (row: { id: string }) => row.id,
            },
            {
              key: 'health',
              header: 'Health',
              render: (row: { health: string }) => row.health,
            },
          ]}
          rows={[{ id: 'primary-http', health: 'healthy' }]}
        />
      </Card>
      <EmptyState title="No spillover backlog" message="Everything is flowing normally right now." />
    </div>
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

  it('renders shared layout primitives with the structural hooks the calmer visual system styles rely on', () => {
    const { container } = render(<SharedPrimitiveHarness />);

    const pageHeader = container.querySelector('.page-header');
    const card = screen.getByRole('heading', { name: 'Runtime summary' }).closest('section');
    const fieldControl = container.querySelector('.field-control');
    const tableWrap = container.querySelector('.table-wrap');
    const emptyState = screen.getByRole('heading', { name: 'No spillover backlog' }).closest('.empty-state');

    expect(pageHeader?.querySelector('.page-header-heading')).not.toBeNull();
    expect(pageHeader?.querySelector('.page-header-main')).not.toBeNull();
    expect(pageHeader?.querySelector('.section-support-page-header')).not.toBeNull();
    expect(card?.querySelector('.card-header-copy')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Review changes' })).toHaveClass('button-primary');
    expect(fieldControl?.querySelector('.text-input')).not.toBeNull();
    expect(tableWrap).not.toBeNull();
    expect(screen.getByRole('columnheader', { name: 'Destination' })).toBeInTheDocument();
    expect(emptyState?.querySelector('.empty-state-copy')).not.toBeNull();
  });
});
