// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from '../../../src/ui/react-app/src/components/ui.js';
import { executeLearnApiRequest, type LearnApiDraft, type LearnApiOperation } from '../../../src/ui/react-app/src/lib/learn.js';
import { downloadTextFile, formatBytes, formatRelativeTime } from '../../../src/ui/react-app/src/lib/format.js';

const BASE_DRAFT: LearnApiDraft = {
  pathParamsText: '',
  queryText: '',
  headersText: '',
  bodyText: '',
};

const BASE_OPERATION: LearnApiOperation = {
  id: 'getHealth',
  anchorId: 'api-getHealth',
  tag: 'General',
  method: 'GET',
  path: '/health',
  label: 'GET /health',
  description: 'Fetch the current admin health payload.',
  requiresAuth: false,
  pathParamsExample: {},
  queryExample: {},
  requestBodyExample: undefined,
  responseExample: undefined,
};

function restoreUiDomGlobals(): void {
  if (!('ResizeObserver' in globalThis)) {
    vi.stubGlobal(
      'ResizeObserver',
      class ResizeObserver {
        disconnect(): void {}

        observe(): void {}

        unobserve(): void {}
      },
    );
  }
}

describe('shared UI helpers', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    restoreUiDomGlobals();
    document.body.innerHTML = '';
  });

  it('renders unknown byte values as unavailable instead of zero', () => {
    expect(formatBytes(undefined)).toBe('-');
    expect(formatBytes(Number.NaN)).toBe('-');
    expect(formatBytes(-1)).toBe('-');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });

  it('formats numeric timestamps in relative-time helpers for rule stats', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-29T10:30:00.000Z'));

    expect(formatRelativeTime(Date.parse('2026-03-29T10:29:00.000Z'))).toBe('1 minute ago');
  });

  it('waits until after the download click to clean up the blob URL', () => {
    vi.useFakeTimers();

    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:aetheros-download');
    const revokeObjectUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadTextFile('aetheros-logging-config.yaml', 'preset: service');

    const anchor = document.body.querySelector('a');
    expect(anchor).not.toBeNull();
    expect((anchor as HTMLAnchorElement).download).toBe('aetheros-logging-config.yaml');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).not.toHaveBeenCalled();

    vi.runAllTimers();

    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:aetheros-download');
    expect(document.body.querySelector('a')).toBeNull();
  });

  it('keeps raw response text in the Learn API explorer when a JSON response is malformed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => (
      new Response('{"status":', {
        status: 502,
        headers: {
          'content-type': 'application/json',
        },
      })
    )) as typeof fetch);

    const result = await executeLearnApiRequest(BASE_OPERATION, BASE_DRAFT);

    expect(result.ok).toBe(false);
    expect(result.status).toBe(502);
    expect(result.bodyText).toBe('{"status":');
  });

  it('marks shared data-table headers as column headers', () => {
    render(
      createElement(DataTable<{ name: string }>, {
        columns: [
          { key: 'name', header: 'Name', render: (row) => row.name },
        ],
        rows: [{ name: 'primary-http' }],
      }),
    );

    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('scope', 'col');
  });

  it('certifies styles.css as Tailwind imports plus token variables only', () => {
    const styles = readFileSync(
      path.resolve(process.cwd(), 'src/ui/react-app/src/styles.css'),
      'utf8',
    );

    expect(styles).toContain('@import "tailwindcss/theme.css" layer(theme);');
    expect(styles).toContain('@import "tailwindcss/preflight.css" layer(base);');
    expect(styles).toContain('@import "tailwindcss/utilities.css" layer(utilities);');
    expect(styles).toContain(':root {');
    expect(styles).not.toContain('.wizard-step');
    expect(styles).not.toContain('.topbar');
    expect(styles).not.toContain('@media (max-width: 1100px)');
  });

  it('keeps only custom-property declarations inside the root token block', () => {
    const styles = readFileSync(
      path.resolve(process.cwd(), 'src/ui/react-app/src/styles.css'),
      'utf8',
    );
    const rootMatch = styles.match(/:root\s*\{([\s\S]*?)\}/);

    expect(rootMatch).not.toBeNull();

    const rootLines = (rootMatch?.[1] ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    expect(rootLines.every((line) => line.startsWith('--') && line.endsWith(';'))).toBe(true);
  });
});
