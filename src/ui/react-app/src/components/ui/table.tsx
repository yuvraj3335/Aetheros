import * as React from 'react';
import { cn } from '../../lib/utils.js';

function TableContainer({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="table-container"
      className={cn(
        'relative overflow-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,hsl(210_38%_98%_/_0.96)_100%)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.72),var(--shadow-soft)] [scrollbar-width:thin] [overscroll-behavior-x:contain] [-webkit-overflow-scrolling:touch]',
        className,
      )}
      {...props}
    />
  );
}

function Table({
  className,
  ...props
}: React.ComponentProps<'table'>): JSX.Element {
  return (
    <table
      data-slot="table"
      className={cn('w-full border-separate border-spacing-0 caption-bottom text-sm', className)}
      {...props}
    />
  );
}

function TableHeader({
  className,
  ...props
}: React.ComponentProps<'thead'>): JSX.Element {
  return (
    <thead
      data-slot="table-header"
      className={cn(className)}
      {...props}
    />
  );
}

function TableBody({
  className,
  ...props
}: React.ComponentProps<'tbody'>): JSX.Element {
  return (
    <tbody
      data-slot="table-body"
      className={cn(className)}
      {...props}
    />
  );
}

function TableFooter({
  className,
  ...props
}: React.ComponentProps<'tfoot'>): JSX.Element {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn('border-t border-[var(--border-subtle)] bg-[var(--surface-muted)] font-medium', className)}
      {...props}
    />
  );
}

function TableRow({
  className,
  ...props
}: React.ComponentProps<'tr'>): JSX.Element {
  return (
    <tr
      data-slot="table-row"
      className={cn('transition-colors last:[&>td]:border-b-0 hover:[&>td]:bg-[hsl(206_52%_96%_/_0.72)]', className)}
      {...props}
    />
  );
}

function TableHead({
  className,
  ...props
}: React.ComponentProps<'th'>): JSX.Element {
  return (
    <th
      data-slot="table-head"
      className={cn(
        'sticky top-0 z-10 min-w-0 [overflow-wrap:anywhere] border-b border-[var(--border-subtle)] bg-[linear-gradient(180deg,hsl(210_40%_97%)_0%,hsl(210_30%_96%)_100%)] px-4 py-4 text-left align-top text-[var(--text-muted)] [font-size:var(--type-secondary-label)] [font-weight:var(--weight-secondary-label)] uppercase tracking-[0.1em] shadow-[inset_0_-1px_0_var(--border-subtle)]',
        className,
      )}
      {...props}
    />
  );
}

function TableCell({
  className,
  ...props
}: React.ComponentProps<'td'>): JSX.Element {
  return (
    <td
      data-slot="table-cell"
      className={cn('min-w-0 [overflow-wrap:anywhere] border-b border-[var(--border-subtle)] px-4 py-4 align-top', className)}
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<'caption'>): JSX.Element {
  return (
    <caption
      data-slot="table-caption"
      className={cn('mt-4 text-sm text-[var(--text-muted)]', className)}
      {...props}
    />
  );
}

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
};
