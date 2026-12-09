import {
  Button,
  cn,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@nihasdesk/ui';
import { Bell, Check, Moon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router';
import { SidebarItemContent } from '../../layouts/sidebarItem';
import { sidebarItemClass } from '../../layouts/sidebarItemClass';
import { formatAge, formatTime } from '../../lib/format';
import { useUiStore } from '../../stores/ui-store';
import {
  doNotDisturbUntil,
  isUnread,
  useDoNotDisturb,
  useMarkAllRead,
  useMarkRead,
  useNotificationPages,
  useNotificationSummary,
  usePreferences,
} from './api';
import { notificationTarget, typeLook, useNotificationText } from './notificationText';
import type { NotificationFilter, TeamNotification } from './types';

type Tab = 'unread' | 'action' | 'all';

const filters: Record<Tab, NotificationFilter> = {
  unread: { unread: true },
  action: { view: 'open' },
  all: {},
};

const latest = 20;
const quietHour = 60 * 60_000;

/** What happened to it, under the detail: resolved by whom, or the owner was alerted. */
function Note({ notification }: { notification: TeamNotification }) {
  const { t } = useTranslation();
  if (notification.resolvedAt) {
    return (
      <span className="mt-0.5 self-start rounded-full bg-success px-2 text-2xs font-semibold text-success-foreground">
        {notification.resolvedByName
          ? t('notifications.resolvedBy', { name: notification.resolvedByName })
          : t('notifications.resolved')}
      </span>
    );
  }
  if (notification.escalatedAt) {
    return (
      <span className="mt-0.5 self-start rounded-full bg-warning px-2 text-2xs font-semibold text-warning-foreground">
        {t('notifications.ownerAlerted')}
      </span>
    );
  }
  return null;
}

function BellRow({ notification, onOpen }: { notification: TeamNotification; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const text = useNotificationText()(notification);
  const markRead = useMarkRead();
  const unread = isUnread(notification);
  const look = typeLook[notification.type];
  const Icon = look.icon;

  return (
    <li>
      <Link
        to={notificationTarget(notification)}
        onClick={() => {
          // Opening it reads it, never resolves it.
          if (unread) markRead.mutate({ ids: [notification.id] });
          onOpen();
        }}
        className={cn(
          'flex items-start gap-2.5 rounded-xl px-2 py-2.5 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          unread && 'bg-brand-softer',
        )}
      >
        <span
          aria-hidden="true"
          className={cn('flex size-7.5 shrink-0 items-center justify-center rounded-lg', look.pill)}
        >
          <Icon className="size-3.5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-1.5">
            <span className={cn('rounded-full px-1.5 text-2xs font-bold whitespace-nowrap', look.pill)}>
              {text.label}
            </span>
            <time dateTime={notification.createdAt} className="text-xs text-muted-foreground">
              {formatAge(notification.createdAt, i18n.resolvedLanguage ?? 'en')}
            </time>
          </span>
          <span className="font-semibold text-foreground">{text.title}</span>
          <span className="truncate text-xs text-secondary-foreground">{text.detail}</span>
          <Note notification={notification} />
        </span>
        <span
          aria-hidden="true"
          className={cn('mt-1.5 size-2 shrink-0 rounded-full', unread ? 'bg-primary' : 'bg-transparent')}
        />
        {unread && <span className="sr-only">{t('notifications.unread')}</span>}
      </Link>
    </li>
  );
}

/**
 * The bell (design canvas "Notifications bell"): a sidebar entry with the unread count that opens a
 * panel with the latest notifications, do not disturb, "Mark all as read" and the way to the full page.
 */
export function NotificationBell({ collapsed }: { collapsed: boolean }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('unread');
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  const onPage = useMatch('/notifications') !== null;
  const { data: summary } = useNotificationSummary();
  const { data: preferences } = usePreferences();
  const pages = useNotificationPages(filters[tab], latest);
  const markAll = useMarkAllRead();
  const doNotDisturb = useDoNotDisturb();
  const quietUntil = doNotDisturbUntil(preferences);
  const items = pages.data?.pages[0]?.items ?? [];
  const counts: Partial<Record<Tab, number | undefined>> = { unread: summary?.unread, action: summary?.open };

  function close() {
    setOpen(false);
    closeSidebar();
  }

  const trigger = (
    <PopoverTrigger className={sidebarItemClass(collapsed, onPage || open)}>
      <SidebarItemContent
        icon={Bell}
        label={t('nav.notifications')}
        count={summary?.unread}
        collapsed={collapsed}
      />
    </PopoverTrigger>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="right">{t('nav.notifications')}</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <PopoverContent
        side="right"
        align="start"
        aria-labelledby="bell-title"
        className="w-105 max-w-[calc(100vw-1.5rem)]"
        style={{ maxHeight: 'min(760px, var(--radix-popover-content-available-height))' }}
      >
        <header className="flex flex-col gap-2.5 px-4 pt-3.5">
          <div className="flex items-center gap-2">
            <h2 id="bell-title" className="flex-1 text-base font-bold">
              {t('notifications.title')}
            </h2>
            <Button
              size="sm"
              variant="outline"
              aria-pressed={quietUntil !== null}
              disabled={doNotDisturb.isPending}
              className={cn(quietUntil && 'border-brand-soft-border bg-selected text-selected-foreground')}
              onClick={() =>
                doNotDisturb.mutate(quietUntil ? null : new Date(Date.now() + quietHour).toISOString())
              }
            >
              <Moon aria-hidden="true" />
              {quietUntil
                ? t('notifications.dnd.onUntil', {
                    time: formatTime(quietUntil, i18n.resolvedLanguage ?? 'en'),
                  })
                : t('notifications.dnd.turnOn')}
            </Button>
          </div>
          <div
            role="tablist"
            aria-label={t('notifications.bell.show')}
            className="flex gap-0.5 rounded-lg bg-subtle p-0.5"
          >
            {(['unread', 'action', 'all'] as const).map((value) => {
              const selected = tab === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(value)}
                  className={cn(
                    'flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected ? 'bg-surface text-foreground shadow-sm' : 'text-secondary-foreground',
                  )}
                >
                  {t(`notifications.bell.${value}`)}
                  {counts[value] !== undefined && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 text-2xs font-bold',
                        selected
                          ? 'bg-selected text-selected-foreground'
                          : 'bg-border text-secondary-foreground',
                      )}
                    >
                      {counts[value]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </header>
        {quietUntil && (
          <p className="mx-4 mt-2.5 rounded-lg bg-subtle px-2.5 py-2 text-xs text-secondary-foreground">
            {t('notifications.dnd.banner', { time: formatTime(quietUntil, i18n.resolvedLanguage ?? 'en') })}
          </p>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
          {pages.isPending ? (
            <div aria-busy="true" className="h-40" />
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 px-4 py-9 text-center">
              <span
                aria-hidden="true"
                className="flex size-10 items-center justify-center rounded-xl bg-selected text-selected-foreground"
              >
                <Check className="size-5" />
              </span>
              <span className="font-bold">{t('notifications.empty')}</span>
              <span className="text-xs text-secondary-foreground">{t('notifications.emptyText')}</span>
            </div>
          ) : (
            <ul aria-label={t('notifications.bell.latest')} className="flex flex-col gap-0.5">
              {items.map((n) => (
                <BellRow key={n.id} notification={n} onOpen={close} />
              ))}
            </ul>
          )}
        </div>
        <footer className="flex items-center gap-2 border-t px-4 py-2.5">
          <Button
            size="sm"
            variant="ghost"
            disabled={markAll.isPending || !summary?.unread}
            onClick={() => markAll.mutate()}
          >
            {t('notifications.markAllRead')}
          </Button>
          <span className="flex-1" />
          <Button asChild size="sm">
            <Link to="/notifications" onClick={close}>
              {t('notifications.seeAll')}
            </Link>
          </Button>
        </footer>
      </PopoverContent>
    </Popover>
  );
}
