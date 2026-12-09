import { cn } from '@nihasdesk/ui';
import type { LucideIcon } from 'lucide-react';

/** Icon, label (screen-reader only when collapsed) and the count badge of a sidebar entry. */
export function SidebarItemContent({
  icon: Icon,
  label,
  count,
  collapsed,
}: {
  icon: LucideIcon;
  label: string;
  count?: number | undefined;
  collapsed: boolean;
}) {
  return (
    <>
      <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className={cn('flex-1 truncate text-left', collapsed && 'md:sr-only')}>{label}</span>
      {count !== undefined && count > 0 && (
        <span
          className={cn(
            'min-w-5 rounded-full bg-primary px-1.5 text-center text-2xs leading-4 font-semibold text-primary-foreground',
            collapsed && 'md:absolute md:-top-1 md:-right-1 md:min-w-4 md:px-1',
          )}
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </>
  );
}
