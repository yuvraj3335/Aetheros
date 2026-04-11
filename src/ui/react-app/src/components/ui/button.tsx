import * as React from 'react';
import type { JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '../../lib/utils.js';

const buttonVariants = cva(
  'group/button inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] border bg-transparent font-medium tracking-[-0.01em] text-[var(--text-soft)] shadow-none transition-[background-color,border-color,color,box-shadow,opacity] duration-[var(--motion-fast)] ease-[var(--ease-standard)] outline-none select-none focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-[0.68] disabled:shadow-none aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=\'size-\'])]:size-4',
  {
    variants: {
      variant: {
        default:
          'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-soft)] hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
        outline:
          'border-[var(--border)] bg-transparent text-[var(--text-soft)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
        secondary:
          'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-soft)] hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
        primary:
          'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[0_10px_22px_-20px_hsl(212_82%_42%_/_0.42)] hover:border-[var(--accent-deep)] hover:bg-[var(--accent-deep)] hover:text-[var(--text-on-accent)]',
        success:
          'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)] hover:border-[var(--success)] hover:bg-[hsl(155_57%_35%_/_0.14)] hover:text-[var(--success)]',
        warning:
          'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)] hover:border-[var(--warning)] hover:bg-[hsl(34_82%_38%_/_0.14)] hover:text-[var(--warning)]',
        destructive:
          'border-[var(--error)] bg-[var(--error)] text-[var(--text-on-accent)] shadow-[0_10px_22px_-20px_hsl(5_63%_46%_/_0.42)] hover:border-[hsl(5_69%_38%)] hover:bg-[hsl(5_69%_38%)] hover:text-[var(--text-on-accent)]',
        error:
          'border-[var(--error-border)] bg-[var(--error-soft)] text-[var(--error)] hover:border-[var(--error)] hover:bg-[hsl(5_63%_46%_/_0.14)] hover:text-[var(--error)]',
        ghost:
          'border-transparent bg-transparent text-[var(--text-muted)] hover:border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
        link: 'h-auto border-transparent bg-transparent px-0 py-0 text-[var(--accent-deep)] shadow-none hover:text-[var(--accent)] hover:underline',
      },
      size: {
        default: 'min-h-[2.5rem] px-4 py-2 text-[0.92rem]',
        xs: 'min-h-8 rounded-[var(--radius-xs)] px-2.5 py-1 text-xs',
        sm: 'min-h-[2.125rem] rounded-[var(--radius-xs)] px-3 py-1.5 text-[0.86rem]',
        lg: 'min-h-11 px-5 py-2.5 text-[0.98rem]',
        icon: 'size-10 px-0 py-0',
        'icon-xs': 'size-8 rounded-[var(--radius-xs)] px-0 py-0',
        'icon-sm': 'size-9 rounded-[var(--radius-sm)] px-0 py-0',
        'icon-lg': 'size-11 px-0 py-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }): JSX.Element {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-size={size}
      data-variant={variant}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
