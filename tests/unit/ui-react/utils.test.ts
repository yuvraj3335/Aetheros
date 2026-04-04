import { describe, expect, it } from 'vitest';
import { cn } from '../../../src/ui/react-app/src/lib/utils.js';

describe('ui utility helpers', () => {
  it('preserves existing custom CSS classes while merging Tailwind conflicts', () => {
    expect(cn('button', 'px-2', 'px-4', 'button-primary')).toBe('button px-4 button-primary');
  });

  it('supports clsx-style conditional values', () => {
    expect(cn('text-sm', ['font-medium', false], { hidden: false, block: true })).toBe('text-sm font-medium block');
  });
});
