import { cn, EmptyState, Input, Select } from '@nihasdesk/ui';
import { Search, SearchX, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatAge } from '../../lib/format';
import { OwnerBadge } from '../leads/LeadMenus';
import { useMembers } from '../team/api';
import { useConversations } from './api';
import { mediaPreviewKey } from './media';
import {
  defaultFilters,
  filterConversations,
  inboxViews,
  type InboxFilters,
  type InboxView,
} from './filters';
import { channels, type ConversationSummary } from './types';

function ConversationRow({
  conversation,
  selected,
  assigneeName,
}: {
  conversation: ConversationSummary;
  selected: boolean;
  /** Shown as initials; null when nobody is assigned. */
  assigneeName: string | null;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const previewKey = mediaPreviewKey(conversation.preview);

  return (
    <li>
      <Link
        to={`/inbox/${conversation.id}`}
        aria-current={selected ? 'page' : undefined}
        className={cn(
          'flex gap-3 rounded-lg p-2.5 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          selected && 'bg-selected hover:bg-selected',
        )}
      >
        <ContactAvatar
          name={conversation.contactName}
          channel={conversation.channel}
          ring={conversation.unread}
          className="mt-0.5"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-baseline gap-2">
            <span
              className={cn('flex-1 truncate text-sm', conversation.unread ? 'font-bold' : 'font-semibold')}
            >
              {conversation.contactName}
            </span>
            <time
              dateTime={conversation.lastMessageAt}
              className="shrink-0 text-2xs text-muted-foreground tabular-nums"
            >
              {formatAge(conversation.lastMessageAt, language)}
            </time>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                'flex-1 truncate text-sm',
                conversation.unread ? 'text-foreground' : 'text-secondary-foreground',
              )}
            >
              {previewKey ? t(previewKey) : conversation.preview}
            </span>
            {conversation.responder === 'ai' && conversation.status !== 'done' && (
              <span
                className={cn(
                  'inline-flex h-4.5 shrink-0 items-center gap-1 rounded-full px-1.5 text-2xs font-semibold text-selected-foreground',
                  selected ? 'bg-surface' : 'bg-selected',
                )}
              >
                <Sparkles className="size-3" aria-hidden="true" />
                {t('inbox.ai')}
              </span>
            )}
            {assigneeName && (
              <span title={t('inbox.assignedTo', { name: assigneeName })} className="shrink-0">
                <OwnerBadge name={assigneeName} />
                <span className="sr-only">{t('inbox.assignedTo', { name: assigneeName })}</span>
              </span>
            )}
            {conversation.unread && (
              <span className="size-2 shrink-0 rounded-full bg-primary">
                <span className="sr-only">{t('inbox.unread')}</span>
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}

/** The conversation list; view and channel come from the inbox menu (or the selects on small screens). */
export function ConversationList({
  selectedId,
  filters,
  onChange,
}: {
  selectedId: string | undefined;
  filters: InboxFilters;
  onChange: (patch: Partial<InboxFilters>) => void;
}) {
  const { t } = useTranslation();
  const { data: conversations = [], isPending } = useConversations();
  const { data: members = [] } = useMembers();

  const visible = filterConversations(conversations, filters);
  const inView = filterConversations(conversations, { ...defaultFilters, view: filters.view });

  return (
    <section aria-labelledby="conversations-heading" className="flex h-full flex-col bg-surface">
      <div className="flex flex-col gap-2.5 px-3.5 pt-3.5 pb-2.5">
        {/* The visible title is the chosen view; the section keeps its "Conversations" heading. */}
        <h2 id="conversations-heading" className="sr-only">
          {t('inbox.title')}
        </h2>
        <div className="flex items-baseline gap-2">
          <p className="min-w-0 flex-1 truncate text-base font-bold tracking-tight">
            {t(`inbox.views.${filters.view}`)}
            <span className="ml-1.5 text-xs font-medium text-muted-foreground tabular-nums">
              {inView.length}
            </span>
          </p>
          <span className="shrink-0 text-xs text-muted-foreground">{t('inbox.newestFirst')}</span>
        </div>
        {/* The menu column is hidden on small screens; the same choices as selects. */}
        <div className="flex gap-2 lg:hidden">
          <Select
            aria-label={t('inbox.view')}
            value={filters.view}
            onValueChange={(view) => onChange({ view: view as InboxView })}
            options={inboxViews.map((view) => ({ value: view, label: t(`inbox.views.${view}`) }))}
          />
          <Select
            aria-label={t('inbox.channelFilter')}
            value={filters.channel}
            onValueChange={(channel) => onChange({ channel: channel as InboxFilters['channel'] })}
            options={[
              { value: 'all', label: t('inbox.allChannels') },
              ...channels.map((channel) => ({ value: channel, label: t(`channels.${channel}`) })),
            ]}
          />
        </div>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label={t('inbox.search')}
            placeholder={t('inbox.search')}
            className="h-8.5 rounded-lg bg-background pl-8"
            value={filters.query}
            onChange={(event) => onChange({ query: event.target.value })}
          />
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        {!isPending && visible.length === 0 ? (
          <EmptyState
            size="sm"
            as="p"
            icon={SearchX}
            title={t('inbox.noMatches')}
            description={t('inbox.noMatchesText')}
          />
        ) : (
          <ul aria-label={t('inbox.title')} className="flex flex-col gap-0.5 px-2 pb-2">
            {visible.map((conversation) => (
              <ConversationRow
                key={conversation.id}
                conversation={conversation}
                selected={conversation.id === selectedId}
                assigneeName={
                  (conversation.assigneeId &&
                    members.find((m) => m.userId === conversation.assigneeId)?.name) ||
                  null
                }
              />
            ))}
          </ul>
        )}
      </div>
      <p className="border-t px-3.5 py-2 text-2xs text-muted-foreground">
        {t('inbox.showing', { shown: visible.length, total: inView.length })}
      </p>
    </section>
  );
}
