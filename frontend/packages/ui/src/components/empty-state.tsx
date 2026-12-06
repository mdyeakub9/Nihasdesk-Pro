import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

type EmptyStateProps = {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  /** Buttons or links under the text. */
  children?: ReactNode;
  /** `md` fills an empty page (centred); `sm` is one row inside a card. */
  size?: 'md' | 'sm';
  /** The title's element: `h2` on a page, `h3` under a card heading, `p` when the card's heading says enough. */
  as?: 'h2' | 'h3' | 'p';
  className?: string;
};

/**
 * What a list or page shows when there is nothing in it (redesign K2): the brand icon art, a title,
 * one line about what will appear here, and an optional next step. The art is decoration only.
 */
export function EmptyState({
  icon,
  title,
  description,
  children,
  size = 'md',
  as: Title = 'h2',
  className,
}: EmptyStateProps) {
  if (size === 'sm')
    return (
      <div className={cn('flex items-center gap-3 px-4 py-4', className)}>
        <IconArt icon={icon} size="sm" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Title className="text-sm font-semibold">{title}</Title>
          {description && <p className="text-xs text-secondary-foreground">{description}</p>}
          {children && <div className="mt-1.5 flex flex-wrap gap-2">{children}</div>}
        </div>
      </div>
    );

  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <IconArt icon={icon} size="md" />
      <Title className="mt-5 text-base font-semibold">{title}</Title>
      {description && <p className="mt-1.5 max-w-sm text-sm text-secondary-foreground">{description}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/**
 * The icon on a solid brand tile, a lavender tile tilted behind it, soft brand rings and two small
 * sparkles. Only colour tokens, so it follows the dark theme.
 */
function IconArt({ icon: Icon, size }: { icon: LucideIcon; size: 'md' | 'sm' }) {
  if (size === 'sm')
    return (
      <span aria-hidden="true" className="relative flex size-11 shrink-0 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-selected" />
        <span className="relative flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-brand">
          <Icon className="size-4" strokeWidth={2} />
        </span>
      </span>
    );

  return (
    <span aria-hidden="true" className="relative flex size-28 items-center justify-center">
      <span className="absolute inset-0 rounded-full bg-selected/50" />
      <span className="absolute inset-3.5 rounded-full border border-brand-soft-border bg-brand-softer" />
      <span className="absolute size-13 translate-x-2 -translate-y-1.5 rotate-12 rounded-2xl bg-brand-soft-border" />
      <span className="relative flex size-13 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-brand">
        <Icon className="size-6" strokeWidth={1.75} />
      </span>
      <span className="absolute top-3 right-4 size-2 rounded-full bg-primary/35" />
      <span className="absolute bottom-5 left-3 size-1.5 rounded-full bg-primary/25" />
    </span>
  );
}
