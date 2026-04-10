import { afterEach, describe, expect, it, vi } from 'vitest';

const EMAIL_PATTERN_SOURCE = '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}';

afterEach(() => {
  vi.doUnmock('safe-regex2');
  vi.resetModules();
});

describe('logging masking safety checks', () => {
  it('rejects builtin masking patterns flagged as unsafe by safe-regex', async () => {
    vi.resetModules();
    vi.doMock('safe-regex2', () => ({
      default: (pattern: RegExp | string) => !(
        pattern instanceof RegExp
        && pattern.source === EMAIL_PATTERN_SOURCE
      ),
    }));

    const { createMasker } = await import('../../../../src/plugins/logging/masking.js');

    expect(() => createMasker({
      builtinPatterns: ['email'],
    })).toThrow('Unsafe builtin masking pattern "email"');
  });
});
