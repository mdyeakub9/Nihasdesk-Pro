import { cn } from '@nihasdesk/ui';
import { Inbox } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ConversationList } from './ConversationList';
import { ConversationView } from './ConversationView';
import { defaultFilters, type InboxFilters } from './filters';
import { InboxMenu } from './InboxMenu';

/** Inbox menu → conversation list → open conversation (ADR 0033, design canvas "Inbox"); the menu shows from laptop width. */
export function InboxPage() {
  const { t } = useTranslation();
  const { conversationId } = useParams();
  const [filters, setFilters] = useState<InboxFilters>(defaultFilters);
  const change = (patch: Partial<InboxFilters>) => setFilters((current) => ({ ...current, ...patch }));

  return (
    // Panels on the canvas (ADR 0033): the menu sits on the canvas, list and conversation are cards.
    <div className="flex min-h-0 flex-1 gap-2">
      <nav aria-label={t('inbox.menu')} className="hidden w-49 shrink-0 lg:block">
        <InboxMenu filters={filters} onChange={change} />
      </nav>
      {/* On narrow screens the list and the open conversation take turns. */}
      <div
        className={cn(
          'w-full shrink-0 overflow-hidden lg:block lg:w-80 rounded-xl border bg-surface shadow-sm',
          conversationId ? 'hidden' : 'block',
        )}
      >
        <ConversationList selectedId={conversationId} filters={filters} onChange={change} />
      </div>
      <div className={cn('min-w-0 flex-1', conversationId ? 'flex' : 'hidden lg:flex')}>
        {conversationId ? (
          <ConversationView key={conversationId} id={conversationId} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center rounded-xl border bg-surface shadow-sm">
            <Inbox className="size-8 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
            <h2 className="text-base font-semibold">{t('inbox.empty.title')}</h2>
            <p className="max-w-sm text-sm text-secondary-foreground">{t('inbox.empty.text')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
