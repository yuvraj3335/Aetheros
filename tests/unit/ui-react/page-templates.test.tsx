// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AuthoringPageTemplate,
  DiscoveryPageTemplate,
  OperationsPageTemplate,
  OverviewPageTemplate,
  ReviewPageTemplate,
} from '../../../src/ui/react-app/src/components/page-templates.js';

function createSlot(label: string): JSX.Element {
  return <div>{label}</div>;
}

describe('shared page templates', () => {
  afterEach(() => {
    cleanup();
  });

  it('keeps overview and operations templates on Tailwind-owned stack wrappers', () => {
    const { container, rerender } = render(
      <OverviewPageTemplate
        header={createSlot('header')}
        notices={createSlot('notices')}
        summary={createSlot('summary')}
        workspace={createSlot('workspace')}
      />,
    );

    const overview = container.querySelector('[data-slot="page-template-overview"]');
    expect(overview?.className).toContain('grid');
    expect(overview?.className).toContain('gap-6');
    expect(overview?.className).toContain('w-full');
    expect(overview).toHaveAttribute('data-has-summary', 'true');

    rerender(
      <OperationsPageTemplate
        header={createSlot('header')}
        lead={createSlot('lead')}
        workspace={createSlot('workspace')}
      />,
    );

    const operations = container.querySelector('[data-slot="page-template-operations"]');
    expect(operations?.className).toContain('grid');
    expect(operations?.className).toContain('gap-5');
    expect(operations?.className).toContain('w-full');
    expect(operations).toHaveAttribute('data-has-lead', 'true');
    expect(operations).toHaveAttribute('data-has-summary', 'false');
  });

  it('keeps split templates on Tailwind-owned main and rail wrappers', () => {
    const { container, rerender } = render(
      <DiscoveryPageTemplate
        header={createSlot('header')}
        main={createSlot('main')}
        rail={createSlot('rail')}
      />,
    );

    const discovery = container.querySelector('[data-slot="page-template-discovery"]');
    const discoveryBody = container.querySelector('[data-slot="page-template-body"]');
    const discoveryMain = container.querySelector('[data-slot="page-template-main"]');
    const discoveryRail = container.querySelector('[data-slot="page-template-rail"]');

    expect(discovery?.className).toContain('grid');
    expect(discovery?.className).toContain('gap-6');
    expect(discoveryBody?.className).toContain('grid');
    expect(discoveryBody?.className).toContain('items-start');
    expect(discoveryBody?.className).toContain('gap-5');
    expect(discoveryMain?.className).toContain('order-1');
    expect(discoveryMain?.className).toContain('min-[721px]:order-none');
    expect(discoveryRail?.className).toContain('order-2');
    expect(discoveryRail?.className).toContain('border-t');
    expect(discoveryRail?.className).toContain('pt-4');
    expect(discoveryRail?.className).toContain('min-[1101px]:sticky');
    expect(discoveryRail?.className).toContain('min-[1101px]:top-[calc(var(--sticky-top)+0.2rem)]');
    expect(discoveryRail?.className).toContain('min-[1101px]:max-w-[14rem]');
    expect(discovery).toHaveAttribute('data-has-rail', 'true');

    rerender(
      <DiscoveryPageTemplate
        header={createSlot('header')}
        main={createSlot('main')}
      />,
    );

    const discoveryNoRailBody = container.querySelector('[data-slot="page-template-body"]');
    expect(discoveryNoRailBody?.className).toContain('!grid-cols-1');
    expect(container.querySelector('[data-slot="page-template-rail"]')).toBeNull();

    rerender(
      <AuthoringPageTemplate
        header={createSlot('header')}
        lead={createSlot('lead')}
        main={createSlot('main')}
        rail={createSlot('rail')}
      />,
    );

    const authoring = container.querySelector('[data-slot="page-template-authoring"]');
    expect(authoring).toHaveAttribute('data-has-lead', 'true');
    expect(authoring).toHaveAttribute('data-has-rail', 'true');
    expect(authoring).toHaveAttribute('data-has-sections', 'false');

    rerender(
      <ReviewPageTemplate
        header={createSlot('header')}
        lead={createSlot('lead')}
        main={createSlot('main')}
        rail={createSlot('rail')}
        sections={createSlot('sections')}
      />,
    );

    const review = container.querySelector('[data-slot="page-template-review"]');
    expect(review).toHaveAttribute('data-has-lead', 'true');
    expect(review).toHaveAttribute('data-has-rail', 'true');
    expect(review).toHaveAttribute('data-has-sections', 'true');
  });
});
