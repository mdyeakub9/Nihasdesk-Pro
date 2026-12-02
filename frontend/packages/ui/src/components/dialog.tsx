import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

/**
 * Modal dialog (Radix): focus stays inside, Escape closes, focus returns to where it was, the page
 * behind is hidden from screen readers and doesn't scroll. Rendered on <body>, so a form inside never
 * nests in another form.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTitle = DialogPrimitive.Title;

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description className={cn('text-sm text-secondary-foreground', className)} {...props} />
  );
}

type DialogContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  /** Classes for the dimmed overlay, e.g. a darker one for the photo viewer. */
  overlayClassName?: string;
};

/** The overlay scrolls, so a form taller than the screen stays reachable; `m-auto` centres it otherwise. */
export function DialogContent({ className, overlayClassName, ...props }: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        className={cn('fixed inset-0 z-50 flex overflow-y-auto bg-foreground/40 p-4', overlayClassName)}
      >
        <DialogPrimitive.Content
          className={cn(
            'm-auto flex w-full max-w-sm flex-col gap-4 rounded-lg border bg-surface p-6 shadow-lg focus:outline-none',
            className,
          )}
          {...props}
        />
      </DialogPrimitive.Overlay>
    </DialogPrimitive.Portal>
  );
}
