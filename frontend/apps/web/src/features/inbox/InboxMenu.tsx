import { cn } from '@nihasdesk/ui';
import { CheckCheck, Hourglass, Inbox, Mail, Sparkles, UserRound, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChannelIcon } from '../../components/ChannelIcon';
import { useConversations } from './api';
import { countByChannel, countByView, inboxViews, type InboxFilters, type InboxView } from './filters';
import { channels } from './types';

const viewIcons: Record<InboxView, LucideIcon> = {
  mine: UserRound,
  open: Inbox,
  unread: Mail,
  waiting: Hourglass,
  ai: Sparkles,
  done: CheckCheck,
};

function MenuItem({
  pressed,
  onClick,
  icon,
  label,
  count,
}: {
  pressed: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-secondary-foreground hover:bg-surface/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        pressed &&
          'bg-surface font-medium text-selected-foreground shadow-sm hover:bg-surface hover:text-selected-foreground',
      )}
    >
      {icon}
      <span className="flex-1 truncate">{label}</span>
      <span className="text-xs tabular-nums">{count}</span>
    </button>
  );
}

function SectionHeading({ id, children }: { id: string; children: string }) {
  return (
    <h3 id={id} className="px-2 pt-3 pb-1 text-2xs font-semibold text-secondary-foreground uppercase">
      {children}
    </h3>
  );
}

/** The inbox's own menu next to the rail (Intercom pattern): views with counts, then channels. */
export function InboxMenu({
  filters,
  onChange,
}: {
  filters: InboxFilters;
  onChange: (patch: Partial<InboxFilters>) => void;
}) {
  const { t } = useTranslation();
  const { data: conversations = [] } = useConversations();
  const views = countByView(conversations);
  const perChannel = countByChannel(conversations, filters.view);

  return (
    <div className="flex h-full flex-col overflow-y-auto px-1 py-1">
      <h2 className="px-2 text-base font-semibold">{t('nav.inbox')}</h2>
      <SectionHeading id="inbox-views-heading">{t('inbox.viewsHeading')}</SectionHeading>
      <div role="group" aria-labelledby="inbox-views-heading" className="flex flex-col gap-0.5">
        {inboxViews.map((view) => {
          const Icon = viewIcons[view];
          return (
            <MenuItem
              key={view}
              pressed={filters.view === view}
              onClick={() => onChange({ view })}
              icon={<Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
              label={t(`inbox.views.${view}`)}
              count={views[view]}
            />
          );
        })}
      </div>
      <SectionHeading id="inbox-channels-heading">{t('inbox.channelFilter')}</SectionHeading>
      <div role="group" aria-labelledby="inbox-channels-heading" className="flex flex-col gap-0.5">
        <MenuItem
          pressed={filters.channel === 'all'}
          onClick={() => onChange({ channel: 'all' })}
          icon={<span className="size-4 shrink-0" aria-hidden="true" />}
          label={t('inbox.allChannels')}
          count={views[filters.view]}
        />
        {channels.map((channel) => (
          <MenuItem
            key={channel}
            pressed={filters.channel === channel}
            onClick={() => onChange({ channel })}
            icon={<ChannelIcon channel={channel} />}
            label={t(`channels.${channel}`)}
            count={perChannel[channel]}
          />
        ))}
      </div>
    </div>
  );
}
