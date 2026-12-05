import * as MenuPrimitive from '@radix-ui/react-dropdown-menu';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

/**
 * Menu (Radix): a labelled trigger, arrow keys between items, Enter picks, Escape closes and focus
 * returns to the trigger. Rendered on <body>.
 *
 * One look for every menu (ADR 0033, design canvas "Dropdowns"): a white card with 12px corners and
 * a soft shadow, 34px rows with a grey icon on the left, an optional shortcut on the right, and the
 * hovered or focused row on a light grey.
 */
export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;
export const DropdownMenuGroup = MenuPrimitive.Group;

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  ...props
}: ComponentProps<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          'z-50 flex w-68 flex-col gap-px rounded-xl border bg-surface p-1.5 text-sm text-foreground shadow-popover focus:outline-none',
          className,
        )}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof MenuPrimitive.Item>) {
  return (
    <MenuPrimitive.Item
      className={cn(
        'flex h-8.5 shrink-0 cursor-default items-center gap-2.5 rounded-lg px-2.5 outline-none select-none data-[disabled]:text-disabled-foreground data-[highlighted]:bg-subtle [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground data-[disabled]:[&_svg]:text-disabled-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** A key hint on the right of an item, e.g. "/" for saved replies. Hidden from screen readers. */
export function DropdownMenuShortcut({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden="true"
      className={cn('ml-auto text-2xs font-medium text-disabled-foreground', className)}
      {...props}
    />
  );
}

/** A line under an item, e.g. why it is switched off. Link it to the item with `aria-describedby`. */
export function DropdownMenuHint({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('pr-2.5 pb-1.5 pl-9 text-2xs text-muted-foreground', className)} {...props} />;
}

/** A small grey heading above a group of items. */
export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof MenuPrimitive.Label>) {
  return (
    <MenuPrimitive.Label
      className={cn(
        'px-2.5 pt-2 pb-1 text-2xs font-semibold tracking-wider text-muted-foreground uppercase',
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof MenuPrimitive.Separator>) {
  return <MenuPrimitive.Separator className={cn('mx-1 my-1 h-px bg-border', className)} {...props} />;
}
