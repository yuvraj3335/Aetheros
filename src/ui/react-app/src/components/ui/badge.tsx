import * as React from 'react';
import type { JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '../../lib/utils.js';

const badgeVariants = cva(
  'group/badge inline-flex w-fit shrink-0 items-center gap-2 overflow-hidden rounded-none border-0 bg-transparent p-0 text-[var(--type-role-label)] leading-[1.3] font-[var(--weight-role-label)] tracking-[0.04em] whitespace-nowrap shadow-none [&>svg]:pointer-events-none [&>svg]:size-3!',
  {
    variants: {
      variant: {
        default: 'text-[var(--text-soft)]',
        secondary: 'text-[var(--text-soft)]',
        destructive: 'text-[var(--error)]',
        outline: 'text-[var(--text-soft)]',
        ghost: 'text-[var(--text-soft)]',
        link: 'text-[var(--accent-deep)] underline-offset-4 hover:underline',
        info: 'text-[var(--accent-deep)]',
        success: 'text-[var(--success)]',
        warning: 'text-[var(--warning)]',
        error: 'text-[var(--error)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

function Badge({
  className,
  variant = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & {
    asChild?: boolean;
  }): JSX.Element {
  const Comp = asChild ? Slot.Root : 'span';

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
