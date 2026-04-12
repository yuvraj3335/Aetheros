import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('safe-regex2');
  vi.resetModules();
});

describe('rule matcher safety checks', () => {
  it('rejects glob path matchers flagged as unsafe by safe-regex', async () => {
    vi.resetModules();
    vi.doMock('safe-regex2', () => ({
      default: (pattern: RegExp | string) => pattern !== '^/api(?:|/.*)$',
    }));

    const { compilePathMatcher } = await import('../../../src/rules/matchers.js');

    expect(() => compilePathMatcher('/api/**')).toThrow('Unsafe rule path glob "/api/**"');
  });
});
