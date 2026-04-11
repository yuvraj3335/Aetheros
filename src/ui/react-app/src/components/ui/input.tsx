import * as React from 'react';
import type { JSX } from 'react';
import { cn } from '../../lib/utils.js';

function Input({ className, type, ...props }: React.ComponentProps<'input'>): JSX.Element {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'w-full min-w-0 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-field)] px-3 py-1.5 text-sm text-[var(--text-soft)] caret-[var(--accent)] shadow-none transition-[background-color,border-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)] placeholder:text-[var(--text-placeholder)] hover:border-[var(--border)] hover:bg-[var(--surface-field-hover)] focus-visible:border-[var(--accent)] focus-visible:bg-[var(--bg-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-[var(--error)] aria-invalid:ring-2 aria-invalid:ring-[var(--error-border)]',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
