import * as React from 'react';
import type { JSX } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { cva, type VariantProps } from 'class-variance-authority';
import { XIcon } from 'lucide-react';
import { BODY_TEXT_CLASS, SECTION_TITLE_CLASS } from '../../lib/ui-classnames.js';
import { cn } from '../../lib/utils.js';
import { Button } from './button.js';

function Sheet(props: React.ComponentProps<typeof DialogPrimitive.Root>): JSX.Element {
  return <DialogPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger(props: React.ComponentProps<typeof DialogPrimitive.Trigger>): JSX.Element {
  return <DialogPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose(props: React.ComponentProps<typeof DialogPrimitive.Close>): JSX.Element {
  return <DialogPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal(props: React.ComponentProps<typeof DialogPrimitive.Portal>): JSX.Element {
  return <DialogPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>): JSX.Element {
  return (
    <DialogPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        'fixed inset-0 z-40 bg-[var(--bg-overlay)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
        className,
      )}
      {...props}
    />
  );
}

const sheetVariants = cva(
  'fixed z-50 flex h-full flex-col gap-4 border-[var(--border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,hsl(210_34%_98%)_100%)] text-[var(--text)] shadow-[var(--shadow)] outline-none duration-200 ease-[var(--ease-standard)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0',
  {
    variants: {
      side: {
        left:
          'inset-y-0 left-0 w-[min(272px,calc(100vw-2rem))] border-r data-[state=open]:slide-in-from-left-2 data-[state=closed]:slide-out-to-left-2',
        right:
          'inset-y-0 right-0 w-[min(272px,calc(100vw-2rem))] border-l data-[state=open]:slide-in-from-right-2 data-[state=closed]:slide-out-to-right-2',
        top:
          'inset-x-0 top-0 h-auto min-h-0 border-b data-[state=open]:slide-in-from-top-2 data-[state=closed]:slide-out-to-top-2',
        bottom:
          'inset-x-0 bottom-0 h-auto min-h-0 border-t data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-2',
      },
    },
    defaultVariants: {
      side: 'right',
    },
  },
);

function SheetContent({
  className,
  children,
  side,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> &
  VariantProps<typeof sheetVariants> & {
    showCloseButton?: boolean;
  }): JSX.Element {
  return (
    <SheetPortal>
      <SheetOverlay />
      <DialogPrimitive.Content
        data-slot="sheet-content"
        className={cn(sheetVariants({ side }), className)}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <DialogPrimitive.Close data-slot="sheet-close" asChild>
            <Button
              aria-label="Dismiss navigation drawer"
              className="absolute right-3 top-3"
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <XIcon />
            </Button>
          </DialogPrimitive.Close>
        ) : null}
      </DialogPrimitive.Content>
    </SheetPortal>
  );
}

function SheetHeader({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="sheet-header"
      className={cn('grid gap-2', className)}
      {...props}
    />
  );
}

function SheetFooter({
  className,
  ...props
}: React.ComponentProps<'div'>): JSX.Element {
  return (
    <div
      data-slot="sheet-footer"
      className={cn('mt-auto flex flex-col gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>): JSX.Element {
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      className={cn(SECTION_TITLE_CLASS, className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>): JSX.Element {
  return (
    <DialogPrimitive.Description
      data-slot="sheet-description"
      className={cn(BODY_TEXT_CLASS, className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
};
