import type { JSX, ReactNode } from 'react';
import { Button } from './ui.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog.js';

interface ConfirmationDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmTone?: 'danger' | 'warning' | 'primary';
  busy?: boolean;
  children?: ReactNode;
  onConfirm(): void;
  onOpenChange(nextOpen: boolean): void;
}

export function ConfirmationDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  confirmTone = 'danger',
  busy = false,
  children,
  onConfirm,
  onOpenChange,
}: ConfirmationDialogProps): JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children ? <div className="grid gap-3">{children}</div> : null}
        <DialogFooter>
          <Button disabled={busy} tone="ghost" onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button busy={busy} tone={confirmTone} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
