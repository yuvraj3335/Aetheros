import * as React from 'react';
import { cn } from '../../lib/utils.js';

function Input({ className, type, ...props }: React.ComponentProps<'input'>): JSX.Element {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'w-full min-w-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,hsl(210_34%_98%)_100%)] px-4 py-2 text-[var(--text-soft)] caret-[var(--accent)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.82)] transition-[background-color,border-color,color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-standard)] placeholder:text-[var(--text-placeholder)] hover:border-[var(--border-strong)] hover:bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,var(--surface-field-hover)_100%)] focus-visible:border-[var(--accent)] focus-visible:bg-[var(--bg-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none aria-invalid:border-[var(--error)] aria-invalid:ring-2 aria-invalid:ring-[var(--error-border)]',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
