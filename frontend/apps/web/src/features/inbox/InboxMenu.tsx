import { cn } from '@nihasdesk/ui';
import {
  CheckCheck,
  Hourglass,
  Inbox,
  Layers,
  Mail,
  Sparkles,
  UserRound,
  UserRoundX,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChannelIcon } from '../../components/ChannelIcon';
import { useConversations } from './api';
import { countByChannel, countByView, inboxViews, type InboxFilters, type InboxView } from './filters';
import { channels } from './types';

const viewIcons: Record<InboxView, LucideIcon> = {
  mine: UserRound,
  unassigned: UserRoundX,
  open: Inbox,
  unread: Mail,
  waiting: Hourglass,
  ai: Sparkles,
  done: CheckCheck,
};

/** One row; the chosen one is a white card on the canvas, like the current page in the sidebar. */
export function MenuItem({
  pressed,
  onClick,
  icon,
  label,
  count,
  compact = false,
}: {
  pressed: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  /** Left out where the API has no count for the row. */
  count?: number;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'flex w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium text-secondary-foreground hover:bg-surface/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        compact ? 'h-7.5' : 'h-8',
        pressed &&
          'bg-surface font-semibold text-foreground shadow-sm ring-1 ring-foreground/5 hover:bg-surface hover:text-foreground',
      )}
    >
      {icon}
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span className={cn('text-xs tabular-nums', pressed ? 'text-foreground' : 'text-muted-foreground')}>
          {count}
        </span>
      )}
    </button>
  );
}

/**
 * The inbox's own menu on the canvas (design canvas "Inbox"): views with counts, then channels. The
 * views need no visible heading; screen readers still get one as the group's name.
 */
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
      <h2 className="px-2.5 pt-1 pb-2.5 text-lg font-bold tracking-tight">{t('nav.inbox')}</h2>
      <h3 id="inbox-views-heading" className="sr-only">
        {t('inbox.viewsHeading')}
      </h3>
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
      <h3
        id="inbox-channels-heading"
        className="px-2.5 pt-5 pb-1.5 text-2xs font-semibold tracking-wide text-muted-foreground uppercase"
      >
        {t('inbox.channelsHeading')}
      </h3>
      <div role="group" aria-labelledby="inbox-channels-heading" className="flex flex-col gap-0.5">
        <MenuItem
          compact
          pressed={filters.channel === 'all'}
          onClick={() => onChange({ channel: 'all' })}
          icon={<Layers className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
          label={t('inbox.allChannels')}
          count={views[filters.view]}
        />
        {channels.map((channel) => (
          <MenuItem
            key={channel}
            compact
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
