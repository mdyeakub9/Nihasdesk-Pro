import { cn } from '@nihasdesk/ui';

/**
 * The NihasDesk mark: a chat bubble in the brand colour with an "N" and a small dot. The wordmark is
 * visible text, so a link around the logo is named by it; `hideWordmark` keeps it for screen readers.
 */
export function Logo({ hideWordmark = false, className }: { hideWordmark?: boolean; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" className="shrink-0 text-primary">
        <path
          d="M7 3h18a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5H14l-6.2 4.6c-.7.5-1.8 0-1.8-.9V25a5 5 0 0 1-4-4.9V8a5 5 0 0 1 5-5z"
          fill="currentColor"
        />
        <path
          d="M11 19.5v-8l10 8v-8"
          fill="none"
          className="stroke-primary-foreground"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25" cy="8" r="2.2" className="fill-primary-foreground" fillOpacity="0.75" />
      </svg>
      <span
        className={cn('text-base font-extrabold tracking-tight whitespace-nowrap', hideWordmark && 'sr-only')}
      >
        Nihas<span className="text-primary">Desk</span>
      </span>
    </span>
  );
}
