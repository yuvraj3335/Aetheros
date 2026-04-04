import { describe, expect, it } from 'vitest';
import { cn } from '../../../src/ui/react-app/src/lib/utils.js';

describe('ui utility helpers', () => {
  it('preserves existing utility-free classes while merging Tailwind conflicts', () => {
    expect(cn('status-chip', 'px-2', 'px-4', 'status-chip-accent')).toBe('status-chip px-4 status-chip-accent');
  });

  it('supports clsx-style conditional values', () => {
    expect(cn('text-sm', ['font-medium', false], { hidden: false, block: true })).toBe('text-sm font-medium block');
  });
});
