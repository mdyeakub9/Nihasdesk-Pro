import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * Modal dialog (Radix): focus stays inside, Escape closes, focus returns to where it was, the page
 * behind is hidden from screen readers and doesn't scroll. Rendered on <body>, so a form inside never
 * nests in another form.
 *
 * One look for every dialog (ADR 0033, design canvas "Modals"): a dimmed page, a white card with
 * 16px corners, `DialogHeader` (title, description, close), `DialogBody`, and `DialogFooter` with
 * the buttons bottom right on a light strip. A form can wrap body and footer with `className="contents"`.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTitle = DialogPrimitive.Title;
/** Opens the dialog; Radix returns focus to it on close (Escape, the close button). */
export const DialogTrigger = DialogPrimitive.Trigger;

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description className={cn('text-sm text-secondary-foreground', className)} {...props} />
  );
}

/** Small for confirmations, medium for short forms, large for orders. */
const widths = { sm: 'max-w-100', md: 'max-w-130', lg: 'max-w-160' } as const;

type DialogContentProps = ComponentProps<typeof DialogPrimitive.Content> & {
  size?: keyof typeof widths;
  /** No card at all, for content that brings its own frame (the photo viewer). */
  bare?: boolean;
  /** Classes for the dimmed overlay, e.g. a darker one for the photo viewer. */
  overlayClassName?: string;
};

/** The overlay scrolls, so a dialog taller than the screen stays reachable; `m-auto` centres it otherwise. */
export function DialogContent({
  className,
  overlayClassName,
  size = 'sm',
  bare = false,
  ...props
}: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        className={cn('fixed inset-0 z-50 flex overflow-y-auto bg-overlay p-4', overlayClassName)}
      >
        <DialogPrimitive.Content
          className={cn(
            'm-auto flex flex-col focus:outline-none',
            !bare && ['w-full overflow-hidden rounded-2xl bg-surface shadow-dialog', widths[size]],
            className,
          )}
          {...props}
        />
      </DialogPrimitive.Overlay>
    </DialogPrimitive.Portal>
  );
}

/**
 * Title and description, an optional icon tile above them, and the close button. `closeLabel` names
 * that button (the ui package has no translations); leave it out where the dialog must not close
 * with one click.
 */
export function DialogHeader({
  icon,
  closeLabel,
  className,
  children,
}: {
  icon?: ReactNode;
  closeLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-3 px-5.5 pt-5.5 pb-1', className)}>
      {icon && (
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-xl bg-selected text-primary [&_svg]:size-5"
        >
          {icon}
        </span>
      )}
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1 [&_h2]:text-base [&_h2]:font-bold [&_h2]:tracking-tight">
          {children}
        </div>
        {closeLabel && (
          <DialogPrimitive.Close
            aria-label={closeLabel}
            className="-mt-1 -mr-1.5 flex size-7.5 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </DialogPrimitive.Close>
        )}
      </div>
    </div>
  );
}

export function DialogBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-3.5 px-5.5 pt-3.5 pb-4.5', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('flex justify-end gap-2 border-t bg-subtle/60 px-5.5 py-3.5', className)} {...props} />
  );
}
