import { Button, Checkbox, cn, Input, NativeSelect, Tabs, TabsList, TabsTrigger } from '@nihasdesk/ui';
import { Bell, Inbox, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatAge } from '../../lib/format';
import { isOpen, useNotifications, useResolveNotifications } from './api';
import { notificationTypes, type NotificationType, type TeamNotification } from './types';

type View = 'open' | 'resolved' | 'all';
const views: View[] = ['open', 'resolved', 'all'];

/** Type pills (design canvas "Notifications"): always the word, the colour only helps. */
const pillClass: Record<NotificationType, string> = {
  handoff: 'bg-warning text-warning-foreground',
  aiReview: 'bg-selected text-selected-foreground',
  orderRequest: 'bg-selected text-selected-foreground',
  hotLead: 'bg-destructive/10 text-destructive',
};

/** Where a notification leads. Order requests are approved on the Orders page (PRD 4.9). */
function target(notification: TeamNotification) {
  return notification.type === 'orderRequest' ? '/orders' : `/inbox/${notification.conversationId}`;
}

function NotificationCard({
  notification,
  selected,
  onSelect,
  onResolve,
  resolving,
}: {
  notification: TeamNotification;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  onResolve: () => void;
  resolving: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const open = isOpen(notification);
  const firstName = notification.contactName.split(' ')[0] ?? notification.contactName;
  const params = { name: firstName, detail: notification.detail ?? '' };
  const title = t(`notifications.types.${notification.type}.title`, params);
  const detail = [
    notification.contactName,
    t(`channels.${notification.channel}`),
    ...(notification.assignedToMe ? [t('notifications.assignedToYou')] : []),
    t(`notifications.types.${notification.type}.description`, params),
  ].join(' · ');

  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3.5 py-3',
        open ? 'bg-surface' : 'bg-subtle/60',
      )}
    >
      {open ? (
        <Checkbox
          checked={selected}
          onCheckedChange={(checked) => onSelect(checked === true)}
          aria-label={t('notifications.select', { title })}
        />
      ) : (
        <span aria-hidden="true" className="size-4 shrink-0" />
      )}
      <span
        className={cn(
          // One width from sm up, so the titles line up.
          'shrink-0 rounded-full px-2 py-0.5 text-center text-2xs font-bold sm:w-30',
          pillClass[notification.type],
        )}
      >
        {t(`notifications.types.${notification.type}.label`)}
      </span>
      <Link
        to={target(notification)}
        className="min-w-48 flex-1 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="block font-semibold">{title}</span>
        <span className="block truncate text-xs text-secondary-foreground">{detail}</span>
      </Link>
      <div className="ml-auto flex shrink-0 items-center gap-3">
        <time dateTime={notification.createdAt} className="text-xs whitespace-nowrap text-muted-foreground">
          {formatAge(notification.createdAt, language)}
        </time>
        {open ? (
          <Button size="sm" disabled={resolving} onClick={onResolve}>
            {t('notifications.resolve')}
          </Button>
        ) : (
          <span className="text-xs font-semibold text-success-foreground">{t('notifications.resolved')}</span>
        )}
      </div>
    </li>
  );
}

/**
 * Notifications (PRD 4.10, design canvas "Notifications"): what needs a person, as one card each.
 * A notification stays open until someone resolves it; opening the conversation doesn't.
 */
export function NotificationsPage() {
  const { t } = useTranslation();
  const { data: notifications = [], isPending } = useNotifications();
  const resolve = useResolveNotifications();
  const [view, setView] = useState<View>('open');
  const [type, setType] = useState<NotificationType | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const open = notifications.filter(isOpen);
  const counts: Record<View, number> = {
    open: open.length,
    resolved: notifications.length - open.length,
    all: notifications.length,
  };
  const needle = query.trim().toLocaleLowerCase();
  const visible = notifications.filter(
    (n) =>
      (view === 'all' || (view === 'open') === isOpen(n)) &&
      (type === 'all' || n.type === type) &&
      (!needle || n.contactName.toLocaleLowerCase().includes(needle)),
  );
  const selectable = visible.filter(isOpen);
  const selectedVisible = selectable.filter((n) => selected.has(n.id));

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function resolveIds(ids: string[]) {
    resolve.mutate(ids, {
      onSuccess: () => setSelected((current) => new Set([...current].filter((id) => !ids.includes(id)))),
    });
  }

  const tiles = [
    {
      key: 'actionNeeded',
      value: open.length,
      className: 'bg-warning/50',
      labelClass: 'text-warning-foreground',
    },
    {
      key: 'assignedToYou',
      value: open.filter((n) => n.assignedToMe).length,
      className: 'bg-subtle',
      labelClass: 'text-secondary-foreground',
    },
    {
      key: 'aiReview',
      value: open.filter((n) => n.type === 'aiReview').length,
      className: 'bg-brand-softer',
      labelClass: 'text-selected-foreground',
    },
  ] as const;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <Tabs value={view} onValueChange={(value) => setView(value as View)}>
        <header className="flex flex-col gap-4 px-4 pt-5 md:px-7">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-60 flex-1">
              <h1 className="text-xl font-bold tracking-tight">{t('notifications.title')}</h1>
              <p className="mt-0.5 text-sm text-secondary-foreground">{t('notifications.subtitle')}</p>
            </div>
            <Button asChild variant="outline">
              <Link to="/inbox">
                <Inbox aria-hidden="true" />
                {t('notifications.openInbox')}
              </Link>
            </Button>
          </div>

          <section aria-labelledby="notifications-summary">
            <h2 id="notifications-summary" className="sr-only">
              {t('notifications.summary.title')}
            </h2>
            <dl className="grid grid-cols-3 gap-2.5">
              {tiles.map((tile) => (
                <div
                  key={tile.key}
                  className={cn('flex flex-col gap-0.5 rounded-lg px-4 py-3.5', tile.className)}
                >
                  <dt className={cn('text-xs font-semibold', tile.labelClass)}>
                    {t(`notifications.summary.${tile.key}`)}
                  </dt>
                  <dd className="text-2xl font-bold tracking-tight tabular-nums">{tile.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* The grey line is an inset shadow, as on Orders, so the row never scrolls up and down. */}
          <TabsList
            aria-label={t('notifications.view')}
            className="flex flex-nowrap gap-4.5 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border)]"
          >
            {views.map((value) => (
              <TabsTrigger
                key={value}
                value={value}
                variant="underline"
                className="mb-0 h-9 font-semibold whitespace-nowrap"
              >
                {t(`notifications.views.${value}`)}
                <span className="rounded-full bg-subtle px-1.5 text-2xs font-semibold text-secondary-foreground">
                  {counts[value]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </header>
      </Tabs>

      <div className="flex flex-wrap items-center gap-2 px-4 py-3 md:px-7">
        <div className="relative max-w-80 min-w-50 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label={t('notifications.search')}
            placeholder={t('notifications.search')}
            className="bg-subtle/50 pl-9"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <NativeSelect
          aria-label={t('notifications.typeFilter')}
          className="w-auto"
          value={type}
          onChange={(event) => setType(event.target.value as NotificationType | 'all')}
        >
          <option value="all">{t('notifications.allTypes')}</option>
          {notificationTypes.map((value) => (
            <option key={value} value={value}>
              {t(`notifications.types.${value}.filter`)}
            </option>
          ))}
        </NativeSelect>
        <span className="flex-1" />
        {selectable.length > 0 && (
          <>
            <div className="flex items-center gap-2">
              <Checkbox
                id="select-all-notifications"
                checked={selectedVisible.length === selectable.length}
                onCheckedChange={(checked) =>
                  setSelected(checked === true ? new Set(selectable.map((n) => n.id)) : new Set())
                }
              />
              <label htmlFor="select-all-notifications" className="text-sm font-medium">
                {t('notifications.selectAll')}
              </label>
            </div>
            <Button
              variant="outline"
              disabled={selectedVisible.length === 0 || resolve.isPending}
              onClick={() => resolveIds(selectedVisible.map((n) => n.id))}
            >
              {t('notifications.resolveSelected')}
            </Button>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2 px-4 pb-7 md:px-7">
        {isPending ? (
          <div aria-busy="true" className="h-40 rounded-lg border" />
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border p-10 text-center">
            <Bell className="size-8 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
            <h2 className="text-base font-semibold">{t('notifications.empty')}</h2>
          </div>
        ) : (
          <ul aria-label={t('notifications.list')} className="flex flex-col gap-2">
            {visible.map((notification) => (
              <NotificationCard
                key={notification.id}
                notification={notification}
                selected={selected.has(notification.id)}
                onSelect={(checked) => toggle(notification.id, checked)}
                onResolve={() => resolveIds([notification.id])}
                resolving={resolve.isPending}
              />
            ))}
          </ul>
        )}
        <div className="flex flex-wrap justify-between gap-2 px-0.5 text-xs text-muted-foreground">
          <span>{t('notifications.showing', { shown: visible.length, total: counts[view] })}</span>
          <span>{t('notifications.openingHint')}</span>
        </div>
      </div>
    </div>
  );
}
