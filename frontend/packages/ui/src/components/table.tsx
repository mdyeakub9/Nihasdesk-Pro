import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

/**
 * Tables (redesign K): no box around the table, a thin line between rows, and the column names as
 * small capitals on a soft grey band with rounded ends. A row gets a soft tint under the pointer.
 * Put the table on a white surface: the band's corners show the surface colour.
 */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <table
      className={cn('w-full border-separate border-spacing-0 text-left text-sm', className)}
      {...props}
    />
  );
}

/** `sticky` keeps the column names at the top of the scroll box while the rows scroll under them. */
export function TableHeader({
  className,
  sticky = false,
  ...props
}: ComponentProps<'thead'> & { sticky?: boolean }) {
  return (
    <thead
      className={cn(
        'text-2xs font-semibold tracking-wide text-muted-foreground uppercase',
        sticky && '[&_th]:sticky [&_th]:top-0 [&_th]:z-10',
        className,
      )}
      {...props}
    />
  );
}

/**
 * A column name. The grey band is drawn behind the text (`before:`) on a white cell, so the rounded
 * ends stay white while rows scroll under a sticky header.
 */
export function TableHead({ className, scope = 'col', ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope={scope}
      className={cn(
        'relative isolate bg-surface px-3.5 py-2.5 whitespace-nowrap',
        'before:absolute before:inset-0 before:-z-10 before:bg-subtle first:before:rounded-l-lg last:before:rounded-r-lg',
        className,
      )}
      {...props}
    />
  );
}

/** A row; `selected` tints it (for rows with a checkbox). */
export function TableRow({
  className,
  selected = false,
  ...props
}: ComponentProps<'tr'> & { selected?: boolean }) {
  return <tr data-selected={selected || undefined} className={cn('group', className)} {...props} />;
}

/** The line sits under every row but the last. */
export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return (
    <td
      className={cn(
        'border-b px-3.5 py-3 group-last:border-b-0 group-hover:bg-subtle/50',
        'group-data-selected:bg-selected/40 group-data-selected:group-hover:bg-selected/55',
        className,
      )}
      {...props}
    />
  );
}
