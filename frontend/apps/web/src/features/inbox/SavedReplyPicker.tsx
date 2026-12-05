import { cn } from '@nihasdesk/ui';
import { useTranslation } from 'react-i18next';
import type { SavedReply } from '../saved-replies/api';

/**
 * The list that opens above the composer when the text starts a `/` command (PRD 4.4). The
 * composer owns the keyboard (↑↓, Enter, Esc); this only shows the options.
 */
export function SavedReplyPicker({
  id,
  matches,
  active,
  onPick,
}: {
  id: string;
  matches: SavedReply[];
  active: number;
  onPick: (reply: SavedReply) => void;
}) {
  const { t } = useTranslation();

  return (
    <ul
      id={id}
      role="listbox"
      aria-label={t('savedReplies.picker')}
      className="absolute bottom-full left-0 z-10 mb-1.5 flex max-h-72 w-full flex-col gap-px overflow-y-auto rounded-xl border bg-surface p-1.5 shadow-popover"
    >
      {matches.map((reply, index) => (
        <li
          key={reply.id}
          id={`${id}-${index}`}
          role="option"
          aria-selected={index === active}
          className={cn(
            'flex shrink-0 cursor-default flex-col gap-0.5 rounded-lg px-2.5 py-1.5',
            index === active && 'bg-subtle',
          )}
          // Keep focus in the composer.
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(reply);
          }}
        >
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <code className="shrink-0 rounded-md border bg-surface px-1.5 font-mono text-xs font-semibold text-secondary-foreground">
              /{reply.shortcut}
            </code>
            <span className="truncate font-medium">{reply.title}</span>
          </span>
          <span className="truncate text-xs text-muted-foreground">{reply.textEn ?? reply.textIt}</span>
        </li>
      ))}
    </ul>
  );
}
