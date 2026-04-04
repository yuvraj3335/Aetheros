import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '../../lib/utils.js';

const buttonVariants = cva(
  'group/button inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] border bg-clip-padding font-medium tracking-[-0.01em] text-[var(--text-soft)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.85)] transition-[background-color,border-color,color,box-shadow,opacity] duration-[var(--motion-fast)] ease-[var(--ease-standard)] outline-none select-none focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-[0.68] disabled:shadow-none aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=\'size-\'])]:size-4',
  {
    variants: {
      variant: {
        default:
          'border-[var(--border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,hsl(210_30%_97%)_100%)] text-[var(--text-soft)] hover:border-[var(--border-strong)] hover:bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,var(--surface-hover)_100%)] hover:text-[var(--text)]',
        outline:
          'border-[var(--border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,hsl(210_30%_97%)_100%)] text-[var(--text-soft)] hover:border-[var(--border-strong)] hover:bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,var(--surface-hover)_100%)] hover:text-[var(--text)]',
        secondary:
          'border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--text-soft)] hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
        primary:
          'border-[var(--accent)] bg-[linear-gradient(180deg,hsl(204_74%_43%)_0%,var(--accent-deep)_100%)] text-[var(--text-on-accent)] shadow-[0_14px_24px_-20px_hsl(204_74%_41%_/_0.55),inset_0_1px_0_hsl(0_0%_100%_/_0.18)] hover:border-[hsl(204_72%_30%)] hover:bg-[linear-gradient(180deg,hsl(204_74%_41%)_0%,hsl(204_72%_30%)_100%)] hover:text-[var(--text-on-accent)]',
        success:
          'border-[var(--success-border)] bg-[linear-gradient(180deg,hsl(155_57%_35%_/_0.08)_0%,hsl(155_57%_35%_/_0.14)_100%)] text-[var(--success)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.6)] hover:border-[var(--success)] hover:bg-[linear-gradient(180deg,hsl(155_57%_35%_/_0.12)_0%,hsl(155_57%_35%_/_0.18)_100%)] hover:text-[var(--success)]',
        warning:
          'border-[var(--warning-border)] bg-[linear-gradient(180deg,hsl(34_82%_38%_/_0.08)_0%,hsl(34_82%_38%_/_0.13)_100%)] text-[var(--warning)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.6)] hover:border-[var(--warning)] hover:bg-[linear-gradient(180deg,hsl(34_82%_38%_/_0.12)_0%,hsl(34_82%_38%_/_0.18)_100%)] hover:text-[var(--warning)]',
        destructive:
          'border-[var(--error-border)] bg-[linear-gradient(180deg,hsl(5_63%_46%_/_0.08)_0%,hsl(5_63%_46%_/_0.13)_100%)] text-[var(--error)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.6)] hover:border-[var(--error)] hover:bg-[linear-gradient(180deg,hsl(5_63%_46%_/_0.12)_0%,hsl(5_63%_46%_/_0.18)_100%)] hover:text-[var(--error)]',
        error:
          'border-[var(--error-border)] bg-[linear-gradient(180deg,hsl(5_63%_46%_/_0.08)_0%,hsl(5_63%_46%_/_0.13)_100%)] text-[var(--error)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.6)] hover:border-[var(--error)] hover:bg-[linear-gradient(180deg,hsl(5_63%_46%_/_0.12)_0%,hsl(5_63%_46%_/_0.18)_100%)] hover:text-[var(--error)]',
        ghost:
          'border-[var(--border-subtle)] bg-[hsl(0_0%_100%_/_0.52)] text-[var(--text-muted)] shadow-none hover:border-[var(--border)] hover:bg-[hsl(0_0%_100%_/_0.84)] hover:text-[var(--text)]',
        link: 'h-auto border-transparent bg-transparent px-0 py-0 text-[var(--accent-deep)] shadow-none hover:text-[var(--accent)] hover:underline',
      },
      size: {
        default: 'min-h-[2.65rem] px-4 py-2 text-[0.92rem]',
        xs: 'min-h-8 rounded-[min(var(--radius-md),10px)] px-2.5 py-1 text-xs',
        sm: 'min-h-9 rounded-[min(var(--radius-md),12px)] px-3 py-1.5 text-[0.86rem]',
        lg: 'min-h-11 px-5 py-2.5 text-[0.98rem]',
        icon: 'size-10 px-0 py-0',
        'icon-xs': 'size-8 rounded-[min(var(--radius-md),10px)] px-0 py-0',
        'icon-sm': 'size-9 rounded-[min(var(--radius-md),12px)] px-0 py-0',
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
