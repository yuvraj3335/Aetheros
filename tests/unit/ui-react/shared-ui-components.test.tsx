// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthoringGuide, AuthoringSection } from '../../../src/ui/react-app/src/components/authoring.js';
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
      <div className="authoring-workflow-grid">
        <AuthoringSection
          title="Draft details"
          summary="Authoring pages use the shared workflow section wrapper for calmer grouped forms."
        >
          <Field label="Template name">
            <TextInput placeholder="payments-enrichment" />
          </Field>
        </AuthoringSection>
        <AuthoringGuide
          eyebrow="Apply Path"
          title="Preview before apply"
          summary="Guidance rails keep the status and actions aligned across authoring routes."
          facts={[
            { label: 'Preview', value: 'Ready' },
          ]}
          actions={<Button tone="primary">Apply draft</Button>}
        />
      </div>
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
    const authoringSection = screen.getByRole('heading', { name: 'Draft details' }).closest('.workflow-section');
    const authoringGuide = screen.getByRole('heading', { name: 'Preview before apply' }).closest('.authoring-guide-card');

    expect(pageHeader?.querySelector('.page-header-heading')).not.toBeNull();
    expect(pageHeader?.querySelector('.page-header-main')).not.toBeNull();
    expect(pageHeader?.querySelector('.section-support-page-header')).not.toBeNull();
    expect(card?.querySelector('.card-header-copy')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Review changes' })).toHaveClass('button-primary');
    expect(fieldControl?.querySelector('.text-input')).not.toBeNull();
    expect(tableWrap).not.toBeNull();
    expect(screen.getByRole('columnheader', { name: 'Destination' })).toBeInTheDocument();
    expect(authoringSection).not.toBeNull();
    expect(authoringGuide?.querySelector('.workflow-guide-copy')).not.toBeNull();
    expect(emptyState?.querySelector('.empty-state-copy')).not.toBeNull();
  });

  it('marks busy buttons with the shared loading affordance hooks', () => {
    render(<Button busy tone="primary">Apply draft</Button>);

    const button = screen.getByRole('button', { name: 'Apply draft' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('data-busy', 'true');
    expect(button.querySelector('.button-spinner')).not.toBeNull();
  });
});
