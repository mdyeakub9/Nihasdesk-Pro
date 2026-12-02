import { Avatar, Badge, cn, Input, NativeSelect } from '@nihasdesk/ui';
import { Search, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ChannelIcon } from '../../components/ChannelIcon';
import { formatAge } from '../../lib/format';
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
}: {
  conversation: ConversationSummary;
  selected: boolean;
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
          'flex gap-2.5 border-b px-3 py-2.5 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          selected && 'bg-selected hover:bg-selected',
        )}
      >
        <Avatar
          name={conversation.contactName}
          className="mt-0.5"
          badge={<ChannelIcon channel={conversation.channel} variant="badge" />}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-baseline gap-2">
            <span
              className={cn('flex-1 truncate text-sm', conversation.unread ? 'font-semibold' : 'font-medium')}
            >
              {conversation.contactName}
            </span>
            <time dateTime={conversation.lastMessageAt} className="text-xs text-muted-foreground">
              {formatAge(conversation.lastMessageAt, language)}
            </time>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex-1 truncate text-sm text-secondary-foreground">
              {previewKey ? t(previewKey) : conversation.preview}
            </span>
            {conversation.responder === 'ai' && conversation.status !== 'done' && (
              <Badge tone="info">
                <Sparkles aria-hidden="true" />
                {t('inbox.ai')}
              </Badge>
            )}
            {conversation.unread && (
              <span className="size-2 rounded-full bg-info-foreground">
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

  const visible = filterConversations(conversations, filters);
  const inView = filterConversations(conversations, { ...defaultFilters, view: filters.view });

  return (
    <section aria-labelledby="conversations-heading" className="flex h-full flex-col bg-surface">
      <div className="flex flex-col gap-2 border-b px-3 py-3">
        <div className="flex items-baseline gap-2">
          <h2 id="conversations-heading" className="text-base font-semibold">
            {t('inbox.title')}
          </h2>
          <span className="truncate text-xs text-muted-foreground">
            {t(`inbox.views.${filters.view}`)} · {inView.length}
          </span>
        </div>
        {/* The menu column is hidden on small screens; the same choices as selects. */}
        <div className="flex gap-2 lg:hidden">
          <NativeSelect
            aria-label={t('inbox.view')}
            value={filters.view}
            onChange={(event) => onChange({ view: event.target.value as InboxView })}
          >
            {inboxViews.map((view) => (
              <option key={view} value={view}>
                {t(`inbox.views.${view}`)}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={t('inbox.channelFilter')}
            value={filters.channel}
            onChange={(event) => onChange({ channel: event.target.value as InboxFilters['channel'] })}
          >
            <option value="all">{t('inbox.allChannels')}</option>
            {channels.map((channel) => (
              <option key={channel} value={channel}>
                {t(`channels.${channel}`)}
              </option>
            ))}
          </NativeSelect>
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
            className="bg-background pl-8"
            value={filters.query}
            onChange={(event) => onChange({ query: event.target.value })}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!isPending && visible.length === 0 ? (
          <p className="p-6 text-center text-sm text-secondary-foreground">{t('inbox.noMatches')}</p>
        ) : (
          <ul aria-label={t('inbox.title')}>
            {visible.map((conversation) => (
              <ConversationRow
                key={conversation.id}
                conversation={conversation}
                selected={conversation.id === selectedId}
              />
            ))}
          </ul>
        )}
      </div>
      <p className="border-t px-3 py-2 text-2xs text-muted-foreground">
        {t('inbox.showing', { shown: visible.length, total: inView.length })}
      </p>
    </section>
  );
}
