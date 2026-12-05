import { cn } from '@nihasdesk/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** A link in a card's header, e.g. "View all". `label` gives it a fuller name for screen readers. */
export function CardLink({ to, children, label }: { to: string; children: ReactNode; label?: string }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="ml-auto shrink-0 rounded-sm text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </Link>
  );
}

/**
 * One Home section as a card: the heading row (title, an optional count and link) inside the
 * border, then the content. The heading names the section for screen readers.
 */
export function HomeCard({
  id,
  title,
  count,
  action,
  children,
  className,
}: {
  id: string;
  title: string;
  /** A small number beside the title; `label` says what it counts, for screen readers. */
  count?: { value: number; label: string } | undefined;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn('flex min-w-0 flex-col overflow-hidden rounded-xl border bg-surface', className)}
    >
      <div className="flex min-h-12 items-center gap-2 border-b px-4 py-2.5">
        <h2 id={id} className="text-base font-bold">
          {title}
        </h2>
        {count && count.value > 0 && (
          <span className="rounded-full bg-selected px-1.75 py-px text-2xs font-bold text-selected-foreground tabular-nums">
            <span aria-hidden="true">{count.value}</span>
            <span className="sr-only">{count.label}</span>
          </span>
        )}
        {action}
      </div>
      {children}
    </section>
  );
}

/** Grey blocks in the shape of rows while a card loads. */
export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3 p-4">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <div className="size-7 shrink-0 rounded-full bg-subtle motion-safe:animate-pulse" />
          <div className="flex flex-1 flex-col gap-1.5">
            <div className="h-3 w-2/5 rounded-sm bg-subtle motion-safe:animate-pulse" />
            <div className="h-2.5 w-3/5 rounded-sm bg-subtle motion-safe:animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}
