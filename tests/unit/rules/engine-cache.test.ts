import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RuleConfig } from '../../../src/config/schema.js';

afterEach(() => {
  vi.doUnmock('path-to-regexp');
  vi.resetModules();
});

describe('RuleEngine matcher cache lifecycle', () => {
  it('reuses duplicate path compilations within one engine generation and invalidates them on rebuild', async () => {
    const matchCalls: string[] = [];

    vi.doMock('path-to-regexp', () => ({
      match: vi.fn((pattern: string) => {
        matchCalls.push(pattern);
        return (path: string) => path.startsWith('/orders/');
      }),
    }));

    const { RuleEngine } = await import('../../../src/rules/engine.js');

    const duplicatePatternRules: RuleConfig[] = [
      { id: 'first', plugin: 'logging', match: { path: '/orders/:id' } },
      { id: 'second', plugin: 'logging', match: { path: '/orders/:id' } },
    ];

    new RuleEngine(duplicatePatternRules);
    expect(matchCalls).toEqual(['/orders/:id']);

    new RuleEngine(duplicatePatternRules);
    expect(matchCalls).toEqual(['/orders/:id', '/orders/:id']);
  });
});
