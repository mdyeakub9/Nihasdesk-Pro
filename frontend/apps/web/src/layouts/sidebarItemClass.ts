import { cn } from '@nihasdesk/ui';

/** The look of one sidebar entry, shared by links and the notification bell (ADR 0033). */
export function sidebarItemClass(collapsed: boolean, active: boolean) {
  return cn(
    'relative flex h-8.5 w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-secondary-foreground hover:bg-surface/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    collapsed && 'md:justify-center md:px-0',
    active &&
      'bg-surface font-semibold text-foreground shadow-sm ring-1 ring-foreground/5 hover:bg-surface hover:text-foreground',
  );
}
