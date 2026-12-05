import { Badge, cn } from '@nihasdesk/ui';
import type { ReactNode } from 'react';

/**
 * A settings card (design canvas "Settings"): an icon, an `h3`, an optional count, one or two lines on
 * what it is for and an optional button on the right. What the card holds goes under it.
 */
export function SectionCard({
  id,
  icon,
  title,
  count,
  intro,
  action,
  children,
  className,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  count?: number;
  intro?: string | string[];
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const lines = intro === undefined ? [] : Array.isArray(intro) ? intro : [intro];

  return (
    <section
      aria-labelledby={id}
      className={cn('flex min-w-0 flex-col rounded-lg border bg-surface', className)}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2 p-4">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="text-secondary-foreground [&_svg]:size-4">
              {icon}
            </span>
            <h3 id={id} className="text-sm font-semibold">
              {title}
            </h3>
            {count !== undefined && count > 0 && <Badge tone="warning">{count}</Badge>}
          </div>
          {lines.map((line) => (
            <p key={line} className="text-xs text-secondary-foreground">
              {line}
            </p>
          ))}
        </div>
        {action && <div className="flex shrink-0 items-center gap-3">{action}</div>}
      </div>
      {children}
    </section>
  );
}
