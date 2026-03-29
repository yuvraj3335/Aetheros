import { describe, expect, it } from 'vitest';
import { buildConfigDiff } from '../../../src/admin/config-history.js';

describe('buildConfigDiff', () => {
  it('ignores pure reorder noise for arrays of id-keyed objects', () => {
    const before = {
      outputs: {
        http: [
          { id: 'primary', url: 'https://logs.example.com/primary' },
          { id: 'secondary', url: 'https://logs.example.com/secondary' },
        ],
      },
    };

    const after = {
      outputs: {
        http: [
          { id: 'secondary', url: 'https://logs.example.com/secondary' },
          { id: 'primary', url: 'https://logs.example.com/primary' },
        ],
      },
    };

    expect(buildConfigDiff(before, after)).toEqual({
      entries: [],
      summary: {
        added: 0,
        removed: 0,
        changed: 0,
        total: 0,
      },
      truncated: false,
    });
  });

  it('reports keyed array changes using stable id-based paths', () => {
    const before = {
      outputs: {
        http: [
          { id: 'primary', url: 'https://logs.example.com/primary' },
          { id: 'secondary', url: 'https://logs.example.com/secondary' },
        ],
      },
    };

    const after = {
      outputs: {
        http: [
          { id: 'secondary', url: 'https://logs.example.com/secondary-v2' },
          { id: 'primary', url: 'https://logs.example.com/primary' },
        ],
      },
    };

    expect(buildConfigDiff(before, after).entries).toEqual([
      expect.objectContaining({
        kind: 'changed',
        path: 'outputs.http[id=secondary].url',
        before: 'https://logs.example.com/secondary',
        after: 'https://logs.example.com/secondary-v2',
      }),
    ]);
  });
});
