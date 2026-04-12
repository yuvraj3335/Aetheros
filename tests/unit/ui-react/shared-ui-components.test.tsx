// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthoringGuide, AuthoringLeadBand, AuthoringSection, AuthoringStatStrip } from '../../../src/ui/react-app/src/components/authoring.js';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CodeBlock,
  ConfigViewer,
  DataTable,
  DisclosureSection,
  EmptyState,
  Field,
  HealthBadge,
  PageHeader,
  SelectInput,
  StackedField,
  TextArea,
  TextInput,
  ToastViewport,
} from '../../../src/ui/react-app/src/components/ui.js';
import { useToast } from '../../../src/ui/react-app/src/lib/toast-context.js';
import { EMPHASIS_CODE_BLOCK_CLASS } from '../../../src/ui/react-app/src/lib/ui-classnames.js';
import { OperatorUiStateProvider } from '../../../src/ui/react-app/src/lib/ui-state.js';

const sharedStyles = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../../../src/ui/react-app/src/styles.css'),
  'utf8',
);

function getLegacySelectorMatches(css: string): string[] {
  return Array.from(
    css.matchAll(/^\s*(?:\.|#|\*|html\b|body\b|#root\b|a\b|button\b|input\b|select\b|textarea\b).*$/gm),
    (match) => match[0].trim(),
  );
}

function getRootDeclarations(css: string): string[] {
  const rootMatch = css.match(/:root\s*\{([\s\S]*?)\}/);

  if (!rootMatch) {
    throw new Error('Missing :root token block in styles.css');
  }

  return rootMatch[1]
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function ToastHarness(): JSX.Element {
  const { pushToast } = useToast();

  return (
    <>
      <button type="button" onClick={() => pushToast('Saved config', 'success')}>
        Push toast
      </button>
      <button type="button" onClick={() => pushToast('Request failed', 'error')}>
        Push error toast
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
      <AuthoringLeadBand
        eyebrow="Authoring focus"
        title="Keep one workspace primary"
        summary="Lead bands keep the page focused on the active authoring flow before operators inspect supporting evidence."
        stats={[
          {
            label: 'Live assets',
            value: '4',
            detail: 'Reference the library without letting it overpower the current draft.',
          },
        ]}
        sideEyebrow="Review posture"
        sideTitle="Supporting evidence stays secondary"
        sideSummary="Action rails and supporting sections should reinforce the draft, not compete with it."
        sideFacts={[
          { label: 'Preview', value: 'Ready' },
        ]}
      />
      <Card
        title="Runtime summary"
        subtitle="Key signals stay grouped under the same shared card header structure."
        actions={<Button tone="ghost">Secondary action</Button>}
      >
        <AuthoringStatStrip
          stats={[
            {
              label: 'Destinations',
              value: '3',
              detail: '2 healthy, 1 degraded',
            },
          ]}
        />
        <Field label="Destination URL" hint="Use HTTPS when possible.">
          <TextInput placeholder="https://logs.example.com/v1/input" />
        </Field>
        <DataTable
          columns={[
            {
              key: 'id',
              header: 'Destination',
              render: (row: { id: string; health: string }) => row.id,
            },
            {
              key: 'health',
              header: 'Health',
              render: (row: { id: string; health: string }) => row.health,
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
          className="authoring-sidebar-rail authoring-support-rail"
          eyebrow="Apply Path"
          title="Preview before apply"
          summary="Guidance rails keep the status and actions aligned across authoring routes."
          facts={[
            { label: 'Preview', value: 'Ready' },
          ]}
          actions={<Button tone="primary">Apply draft</Button>}
        />
      </div>
      <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={'{"ready":true}'} />
      <EmptyState title="No spillover backlog" message="Everything is flowing normally right now." />
    </div>
  );
}

function CollapsibleHarness(): JSX.Element {
  return (
    <div className="authoring-workflow-grid">
      <DisclosureSection
        defaultOpen={false}
        openLabel="Show runtime details"
        closeLabel="Hide runtime details"
        summary="Secondary runtime detail stays one click away."
        title="Runtime details"
      >
        <p>Expanded runtime content</p>
      </DisclosureSection>
      <AuthoringGuide
        className="authoring-sidebar-rail authoring-support-rail"
        collapsible
        defaultOpen={false}
        eyebrow="Guide"
        title="Preview posture"
        summary="Details collapse, but primary actions remain available."
        facts={[
          { label: 'Preview', value: 'Ready' },
        ]}
        actions={<Button tone="primary">Apply draft</Button>}
      >
        <Badge tone="success">Preview ready</Badge>
      </AuthoringGuide>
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

    expect(container.querySelector('[data-slot="toast-viewport"]')).toHaveAttribute('aria-atomic', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Push toast' }));
    expect(await screen.findByRole('button', { name: 'Saved config' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Push error toast' }));
    expect(await screen.findByRole('button', { name: 'Request failed' })).toBeInTheDocument();
  });

  it('renders shared layout primitives with the structural hooks and Tailwind utility classes the migrated UI depends on', () => {
    const { container } = render(<SharedPrimitiveHarness />);

    const pageHeader = container.querySelector('[data-slot="page-header"]');
    const card = screen.getByRole('heading', { name: 'Runtime summary' }).closest('[data-slot="surface-card"]');
    const tableWrap = container.querySelector('[data-slot="table-container"]');
    const emptyState = screen.getByRole('heading', { name: 'No spillover backlog' }).closest('[data-slot="empty-state"]');
    const authoringLeadBand = screen.getByRole('heading', { name: 'Keep one workspace primary' }).closest('section');
    const authoringSection = screen.getByRole('heading', { name: 'Draft details' }).closest('section');
    const authoringGuide = screen.getByRole('heading', { name: 'Preview before apply' }).closest('aside');
    const authoringStatStrip = screen.getByText('Live assets').closest('dl');
    const codeBlock = container.querySelector('[data-slot="code-block"]');

    expect(pageHeader?.querySelector('[data-slot="page-header-heading"]')).not.toBeNull();
    expect(pageHeader?.querySelector('[data-slot="page-header-main"]')).not.toBeNull();
    expect(pageHeader?.querySelector('[data-slot="page-subtitle"]')).not.toBeNull();
    expect(pageHeader?.querySelector('[data-slot="section-support"]')).not.toBeNull();
    expect(pageHeader?.className).toContain('border-b');
    expect(pageHeader?.className).toContain('px-[var(--route-content-inline)]');
    expect(card).not.toBeNull();
    expect(card).toHaveAttribute('data-slot', 'surface-card');
    expect(card?.className).toContain('bg-transparent');
    expect(card?.querySelector('[data-slot="card-header-copy"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Review changes' })).toHaveAttribute('data-variant', 'primary');
    expect(screen.getByText('Authoring focus')).toBeInTheDocument();
    expect(screen.getByText('Destination URL')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Destination URL' })).toHaveAttribute('data-slot', 'input');
    expect(tableWrap).not.toBeNull();
    expect(tableWrap as HTMLElement).toHaveAttribute('data-slot', 'table-container');
    expect(tableWrap?.querySelector('[data-slot="table"]')).not.toBeNull();
    expect(screen.getByRole('columnheader', { name: 'Destination' })).toBeInTheDocument();
    expect(authoringStatStrip).not.toBeNull();
    expect(authoringLeadBand?.className).toContain('min-[960px]:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.8fr)]');
    expect(authoringLeadBand?.textContent).toContain('Supporting evidence stays secondary');
    expect(authoringLeadBand?.querySelector('h2')).not.toBeNull();
    expect(authoringLeadBand?.querySelector('h3')).not.toBeNull();
    expect(authoringSection).not.toBeNull();
    expect(authoringSection?.className).toContain('border-t');
    expect(authoringGuide?.className).toContain('border-t');
    expect(codeBlock?.className).toContain('border-[var(--accent-border)]');
    expect(codeBlock?.className).toContain('bg-[hsl(204_66%_47%_/_0.04)]');
    expect(emptyState?.querySelector('[data-slot="empty-state-copy"]')).not.toBeNull();
  });

  it('threads inline field errors through aria metadata for invalid controls', () => {
    render(
      <Field error="Rule headers JSON: Expected property name." label="Headers JSON">
        <TextInput />
      </Field>,
    );

    const input = screen.getByRole('textbox', { name: 'Headers JSON' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Rule headers JSON: Expected property name.')).toBeInTheDocument();
  });

  it('keeps generated and explicit control ids wired to field labels', () => {
    render(
      <>
        <Field label="Destination URL">
          <TextInput />
        </Field>
        <StackedField label="Logging config JSON">
          <TextArea defaultValue="{}" id="logging-config-json" />
        </StackedField>
      </>,
    );

    const generatedInput = screen.getByRole('textbox', { name: 'Destination URL' });
    const generatedLabel = screen.getByText('Destination URL', { selector: 'label' });
    const configTextArea = screen.getByRole('textbox', { name: 'Logging config JSON' });
    const configLabel = screen.getByText('Logging config JSON', { selector: 'label' });

    expect(generatedInput).toHaveAttribute('id');
    expect(generatedInput.getAttribute('id')).not.toBe('');
    expect(generatedLabel).toHaveAttribute('for', generatedInput.getAttribute('id'));
    expect(configTextArea).toHaveAttribute('id', 'logging-config-json');
    expect(configLabel).toHaveAttribute('for', 'logging-config-json');
  });

  it('marks busy buttons with the shared loading affordance hooks', () => {
    render(<Button busy tone="primary">Apply draft</Button>);

    const button = screen.getByRole('button', { name: 'Apply draft' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('data-busy', 'true');
    expect(button.querySelector('[data-slot="button-spinner"]')).not.toBeNull();
  });

  it('renders shared edge-state variants without decorative chrome and keeps retry actions attached to the state copy', () => {
    render(
      <EmptyState
        title="Loading channel runtime."
        message="Gathering sampling, privacy, and destination posture for both logging channels."
        tone="loading"
        actions={<Button>Retry loading channels</Button>}
      />,
    );

    const emptyState = screen.getByRole('heading', { name: 'Loading channel runtime.' }).closest('[data-slot="empty-state"]');
    expect(emptyState?.className).toContain('shadow-none');
    expect(emptyState?.querySelector('[data-slot="empty-state-status"]')).not.toBeNull();
    expect(emptyState?.querySelector('[data-slot="empty-state-spinner"]')).not.toBeNull();
    expect(emptyState?.querySelector('[data-slot="empty-state-actions"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Retry loading channels' })).toBeInTheDocument();
  });

  it('toggles disclosure primitives while keeping guide actions available', () => {
    render(<CollapsibleHarness />);

    expect(screen.queryByText('Expanded runtime content')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show runtime details' }));
    expect(screen.getByText('Expanded runtime content')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Apply draft' })).toBeInTheDocument();
    expect(screen.queryByText('Preview ready')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('Preview ready')).toBeInTheDocument();
  });

  it('renders status badges as a dot-indicator plus compact text', () => {
    const { container } = render(
      <div>
        <Badge tone="muted">Disabled</Badge>
        <Badge tone="success">Healthy</Badge>
        <Badge tone="warning">Pending</Badge>
        <Badge tone="error">Failed</Badge>
        <Badge tone="info">Retrying</Badge>
      </div>,
    );

    const badges = container.querySelectorAll('[data-slot="badge"]');
    expect(badges).toHaveLength(5);
    expect(badges[0]?.querySelector('[data-slot="status-dot"][data-tone="muted"]')).not.toBeNull();
    expect(badges[1]?.querySelector('[data-slot="status-dot"][data-tone="success"]')).not.toBeNull();
    expect(badges[2]?.querySelector('[data-slot="status-dot"][data-tone="warning"]')).not.toBeNull();
    expect(badges[3]?.querySelector('[data-slot="status-dot"][data-tone="error"]')).not.toBeNull();
    expect(badges[4]?.querySelector('[data-slot="status-dot"][data-tone="info"]')).not.toBeNull();
  });

  it('keeps button links on the shared shadcn button wrapper while preserving link semantics', () => {
    render(
      <MemoryRouter>
        <ButtonLink to="/outputs" tone="ghost">
          Open Outputs
        </ButtonLink>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'Open Outputs' });
    expect(link).toHaveAttribute('href', '/outputs');
    expect(link).toHaveAttribute('data-slot', 'button');
    expect(link).toHaveAttribute('data-variant', 'ghost');
  });

  it('keeps select wrappers labelable while preserving currentTarget.value semantics', async () => {
    let selectedValue = 'create';

    render(
      <Field label="Mode">
        <SelectInput
          onChange={(event) => {
            selectedValue = event.currentTarget.value;
          }}
          value={selectedValue}
        >
          <option value="create">Create</option>
          <option value="update">Update</option>
        </SelectInput>
      </Field>,
    );

    const combobox = screen.getByRole('combobox', { name: 'Mode' });
    expect(combobox).toHaveTextContent('Create');

    fireEvent.pointerDown(combobox, { button: 0, ctrlKey: false, pointerId: 1, pointerType: 'mouse' });
    fireEvent.click(await screen.findByRole('option', { name: 'Update' }));

    expect(selectedValue).toBe('update');
  });

  it('maps specialized health badges through the shared badge tone system', () => {
    render(
      <div>
        <HealthBadge value="healthy" />
        <HealthBadge value="paused" />
      </div>,
    );

    const badges = screen.getAllByText(/healthy|paused/i).map((text) => text.closest('[data-slot="badge"]'));
    expect(badges[0]?.querySelector('[data-slot="status-dot"][data-tone="success"]')).not.toBeNull();
    expect(badges[1]?.querySelector('[data-slot="status-dot"][data-tone="info"]')).not.toBeNull();
  });

  it('keeps code blocks utility-driven after deleting the old review selector variants', () => {
    const { container } = render(<CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="yaml" value={'outputs:\n  http: []'} />);

    const codeBlock = container.querySelector('[data-slot="code-block"]');
    expect(codeBlock).not.toBeNull();
    expect(codeBlock).toHaveAttribute('data-language', 'yaml');
    expect(codeBlock?.className).toContain('border-[var(--accent-border)]');
    expect(codeBlock?.querySelector('code')?.textContent).toContain('outputs:');
  });

  it('adds scoped syntax highlighting for shared code and config viewers while preserving plaintext fallback', () => {
    const { container } = render(
      <div>
        <CodeBlock language="yaml" value={'outputs:\n  http:\n    - id: primary\n      enabled: true'} />
        <ConfigViewer title="JSON preview" meta="JSON" value={'{"ready":true,"count":2}'} />
        <ConfigViewer title="Request preview" meta="HTTP" value={'POST /events HTTP/1.1\ncontent-type: application/json\n\n{"ok":true}'} />
        <ConfigViewer title="Secret" meta="Plaintext" value="sk-live-123" />
      </div>,
    );

    const codeBlocks = Array.from(container.querySelectorAll('code'));
    const yamlCode = codeBlocks.find((element) => element.textContent?.includes('outputs:'));
    const jsonCode = codeBlocks.find((element) => element.textContent?.includes('"ready":true'));
    const httpCode = codeBlocks.find((element) => element.textContent?.includes('POST /events HTTP/1.1'));
    const plaintextCode = codeBlocks.find((element) => element.textContent?.includes('sk-live-123'));

    expect(yamlCode).toHaveAttribute('data-highlighted', 'true');
    expect(yamlCode?.querySelector('.hljs-attr')).not.toBeNull();
    expect(jsonCode).toHaveAttribute('data-highlighted', 'true');
    expect(jsonCode?.querySelector('.hljs-literal')).not.toBeNull();
    expect(httpCode).toHaveAttribute('data-highlighted', 'true');
    expect(httpCode?.querySelector('.hljs-keyword')).not.toBeNull();
    expect(plaintextCode).toHaveAttribute('data-highlighted', 'true');
    expect(plaintextCode?.querySelector('.hljs-string')).toBeNull();
  });

  it('certifies styles.css as Tailwind imports plus token variables only', () => {
    expect(sharedStyles).toContain('@import "tailwindcss/theme.css" layer(theme);');
    expect(sharedStyles).toContain('@import "tailwindcss/preflight.css" layer(base);');
    expect(sharedStyles).toContain('@import "tailwindcss/utilities.css" layer(utilities);');
    expect(sharedStyles).toContain(':root {');
    expect(sharedStyles).not.toContain('.wizard-step');
    expect(sharedStyles).not.toContain('.page-header');
    expect(sharedStyles).not.toContain('.metric-card');
    expect(sharedStyles).not.toContain('.toast-viewport');
    expect(getLegacySelectorMatches(sharedStyles)).toEqual([]);
  });

  it('keeps only custom-property declarations inside the root token block', () => {
    const rootDeclarations = getRootDeclarations(sharedStyles);

    expect(rootDeclarations.every((line) => line.startsWith('--') && line.endsWith(';'))).toBe(true);
  });

  it('keeps the shared design tokens available for the Tailwind utility layer', () => {
    const rootBlock = getRootDeclarations(sharedStyles).join('\n');

    expect(rootBlock).toContain('--font-family-sans: "Geist Sans"');
    expect(rootBlock).toContain('--font-family-mono:');
    expect(rootBlock).toContain('--space-1: 0.5rem');
    expect(rootBlock).toContain('--space-2: 1rem');
    expect(rootBlock).toContain('--space-3: 1.5rem');
    expect(rootBlock).toContain('--space-4: 2rem');
    expect(rootBlock).toContain('--space-6: 3rem');
    expect(rootBlock).toContain('--shell-inline-padding: var(--space-4)');
    expect(rootBlock).toContain('--route-content-inline: var(--space-3)');
    expect(rootBlock).toContain('--support-rail-min: 12.5rem');
    expect(rootBlock).toContain('--support-rail-max: 14rem');
    expect(rootBlock).toContain('--type-role-page-title:');
    expect(rootBlock).toContain('--type-role-section:');
    expect(rootBlock).toContain('--type-role-body:');
    expect(rootBlock).toContain('--type-role-meta:');
    expect(rootBlock).toContain('--type-role-label:');
    expect(rootBlock).toContain('--type-role-code:');
    expect(rootBlock).toContain('--type-role-counter:');
    expect(rootBlock).not.toContain('font-family:');
    expect(rootBlock).not.toContain('background:');
    expect(rootBlock).not.toContain('color:');
  });
});
