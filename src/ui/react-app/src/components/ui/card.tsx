import * as React from 'react';
import type { JSX } from 'react';
import { Slot } from 'radix-ui';
import { META_TEXT_CLASS, SECTION_TITLE_CLASS } from '../../lib/ui-classnames.js';
import { cn } from '../../lib/utils.js';

function Card({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<'div'> & {
  asChild?: boolean;
}): JSX.Element {
  const Comp = asChild ? Slot.Root : 'div';

  return (
    <Comp
      data-slot="card"
      className={cn(
        'group/card flex flex-col gap-0 overflow-visible rounded-none border-0 bg-transparent text-[var(--text-soft)] shadow-none',
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3 min-[721px]:gap-4 min-[721px]:pb-4',
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="card-title"
      className={cn(SECTION_TITLE_CLASS, className)}
      {...props}
    />
  );
}

function CardDescription({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="card-description"
      className={cn(META_TEXT_CLASS, 'text-[var(--text-muted)]', className)}
      {...props}
    />
  );
}

function CardAction({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="card-action"
      className={cn('shrink-0', className)}
      {...props}
    />
  );
}

function CardContent({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="card-content"
      className={cn('grid gap-3 pt-3 min-[721px]:gap-4 min-[721px]:pt-4', className)}
      {...props}
    />
  );
}

function CardFooter({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="card-footer"
      className={cn('flex items-center gap-3 border-t border-[var(--border-subtle)] pt-3 min-[721px]:pt-4', className)}
      {...props}
    />
  );
}

export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
};
