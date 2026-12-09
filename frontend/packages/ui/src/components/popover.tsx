import * as PopoverPrimitive from '@radix-ui/react-popover';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

/**
 * Popover (Radix): a panel next to its trigger, e.g. the notification bell. Focus moves into the panel,
 * Tab stays inside it, Escape or a click outside closes it and focus returns to the trigger. Rendered on
 * <body>. Same card look as the menus (ADR 0033): white, 14px corners, soft shadow.
 */
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;
export const PopoverClose = PopoverPrimitive.Close;

export function PopoverContent({
  className,
  sideOffset = 8,
  collisionPadding = 12,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          'z-50 flex max-h-[var(--radix-popover-content-available-height)] flex-col overflow-hidden rounded-2xl border bg-surface text-sm text-foreground shadow-popover focus:outline-none',
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
