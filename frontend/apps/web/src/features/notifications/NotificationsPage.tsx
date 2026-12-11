import {
  Button,
  Checkbox,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  EmptyState,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@nihasdesk/ui';
import { AlarmClock, Bell, CheckCheck, Moon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatAge, formatDay, formatTime } from '../../lib/format';
import {
  doNotDisturbUntil,
  isOpen,
  isUnread,
  useDoNotDisturb,
  useMarkAllRead,
  useMarkRead,
  useNotificationPages,
  useNotificationSummary,
  usePreferences,
  useResolveNotifications,
  useSnooze,
} from './api';
import { notificationTarget, typeLook, useNotificationText } from './notificationText';
import {
  notificationTypes,
  type NotificationFilter,
  type NotificationType,
  type TeamNotification,
} from './types';

type View = 'action' | 'mine' | 'mentions' | 'all' | 'resolved';
const views: View[] = ['action', 'mine', 'mentions', 'all', 'resolved'];

const viewFilters: Record<View, NotificationFilter> = {
  action: { view: 'open' },
  mine: { forMe: true },
  mentions: { type: 'mention' },
  all: {},
  resolved: { view: 'resolved' },
};

/** Snooze choices (design canvas): in an hour, this evening at 18:00, tomorrow at 09:00. */
/** "Do not disturb" from the header lasts an hour (ADR 0036). */
const quietHour = 60 * 60_000;

function snoozeChoices(now = new Date()) {
  const evening = new Date(now);
  evening.setHours(18, 0, 0, 0);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return [
    { key: 'hour', at: new Date(now.getTime() + 60 * 60_000) },
    ...(evening.getTime() - now.getTime() > 60 * 60_000 ? [{ key: 'evening', at: evening }] : []),
    { key: 'tomorrow', at: tomorrow },
  ];
}

/** Today, Yesterday, or the date, for the list's headings. */
function dayLabel(iso: string, language: string, t: (key: string) => string) {
  const day = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return t('notifications.today');
  if (day.toDateString() === yesterday.toDateString()) return t('notifications.yesterday');
  return formatDay(iso, language);
}

/**
 * The open work of one customer is one row: the newest on top, the others listed under it
 * (design canvas: "Marco Romano · 3 updates"). Resolved and read-only ones stay on their own.
 */
type Row = { lead: TeamNotification; more: TeamNotification[] };

function rowsOf(items: TeamNotification[]): Row[] {
  const rows: Row[] = [];
  const byContact = new Map<string, Row>();
  for (const n of items) {
    const key = isOpen(n) && n.contactId ? n.contactId : null;
    const existing = key ? byContact.get(key) : undefined;
    if (existing) {
      existing.more.push(n);
      continue;
    }
    const row = { lead: n, more: [] };
    rows.push(row);
    if (key) byContact.set(key, row);
  }
  return rows;
}

function SnoozeMenu({ notification, title }: { notification: TeamNotification; title: string }) {
  const { t, i18n } = useTranslation();
  const snooze = useSnooze();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon"
          variant="outline"
          className="size-7.5"
          aria-label={t('notifications.snoozeItem', { title })}
          title={t('notifications.snooze')}
        >
          <AlarmClock aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>{t('notifications.snoozeUntil')}</DropdownMenuLabel>
        {snoozeChoices().map((choice) => (
          <DropdownMenuItem
            key={choice.key}
            onSelect={() => snooze.mutate({ id: notification.id, until: choice.at.toISOString() })}
          >
            <span className="flex-1">{t(`notifications.snoozeChoices.${choice.key}`)}</span>
            <span className="text-xs text-muted-foreground">
              {formatTime(choice.at.toISOString(), i18n.resolvedLanguage ?? 'en')}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Status({ notification }: { notification: TeamNotification }) {
  const { t } = useTranslation();
  if (notification.resolvedAt) {
    return (
      <span className="rounded-full bg-success px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-success-foreground">
        {notification.resolvedByName
          ? t('notifications.resolvedBy', { name: notification.resolvedByName })
          : t('notifications.resolved')}
      </span>
    );
  }
  if (notification.escalatedAt) {
    return (
      <span className="rounded-full bg-warning px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-warning-foreground">
        {t('notifications.ownerAlerted')}
      </span>
    );
  }
  return null;
}

function NotificationRow({
  row,
  selected,
  onSelect,
  onResolve,
  resolving,
}: {
  row: Row;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  onResolve: (ids: string[]) => void;
  resolving: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const text = useNotificationText();
  const markRead = useMarkRead();
  const [expanded, setExpanded] = useState(true);
  const n = row.lead;
  const all = [n, ...row.more];
  const unread = all.some(isUnread);
  const open = isOpen(n);
  const look = typeLook[n.type];
  const Icon = look.icon;
  const words = text(n);
  const title =
    row.more.length > 0
      ? t('notifications.updates', { name: n.contactName ?? '', count: all.length })
      : words.title;
  const detail = row.more.length > 0 ? all.map((m) => text(m).label).join(', ') : words.detail;

  function read() {
    const ids = all.filter(isUnread).map((m) => m.id);
    if (ids.length > 0) markRead.mutate({ ids });
  }

  return (
    <li
      className={cn(
        'flex items-start gap-3 rounded-xl border px-3.5 py-3',
        unread ? 'border-brand-soft-border' : '',
        n.resolvedAt ? 'bg-subtle/60' : 'bg-surface',
      )}
    >
      {open ? (
        <Checkbox
          className="mt-1.5"
          checked={selected}
          onCheckedChange={(checked) => onSelect(checked === true)}
          aria-label={t('notifications.select', { title })}
        />
      ) : (
        <span aria-hidden="true" className="size-4 shrink-0" />
      )}
      <span
        aria-hidden="true"
        className={cn('mt-2.5 size-2 shrink-0 rounded-full', unread ? 'bg-primary' : 'bg-transparent')}
      />
      <span
        aria-hidden="true"
        className={cn('flex size-7.5 shrink-0 items-center justify-center rounded-lg', look.pill)}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('rounded-full px-2 py-0.5 text-2xs font-bold whitespace-nowrap', look.pill)}>
            {words.label}
          </span>
          <Link
            to={notificationTarget(n)}
            onClick={read}
            className="rounded-md font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {title}
          </Link>
          {unread && <span className="sr-only">{t('notifications.unread')}</span>}
        </div>
        <span className="truncate text-xs text-secondary-foreground">{detail}</span>
        {row.more.length > 0 && expanded && (
          <ul className="mt-1.5 flex flex-col gap-1.5 border-t border-dashed pt-2 pl-3">
            {all.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-2xs font-bold whitespace-nowrap',
                    typeLook[m.type].pill,
                  )}
                >
                  {text(m).label}
                </span>
                <Link
                  to={notificationTarget(m)}
                  onClick={read}
                  className="min-w-0 flex-1 truncate hover:underline"
                >
                  {text(m).title}
                </Link>
                <time dateTime={m.createdAt} className="whitespace-nowrap text-muted-foreground">
                  {formatAge(m.createdAt, language)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <Status notification={n} />
        <time
          dateTime={n.createdAt}
          className="min-w-8 text-right text-xs whitespace-nowrap text-muted-foreground"
        >
          {formatAge(n.createdAt, language)}
        </time>
        {row.more.length > 0 && (
          <Button size="sm" variant="outline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {t(expanded ? 'notifications.hide' : 'notifications.show', { count: all.length })}
          </Button>
        )}
        {open && <SnoozeMenu notification={n} title={title} />}
        {open &&
          (n.type === 'orderRequest' && row.more.length === 0 ? (
            <Button asChild size="sm">
              <Link to={notificationTarget(n)} onClick={read}>
                {t('notifications.reviewOrder')}
              </Link>
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={resolving}
              onClick={() => onResolve(all.filter(isOpen).map((m) => m.id))}
            >
              {t(row.more.length > 0 ? 'notifications.resolveAll' : 'notifications.resolve')}
            </Button>
          ))}
      </div>
    </li>
  );
}

/** The right column: what this member snoozed, and how they are alerted. */
function Aside() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const snoozed = useNotificationPages({ view: 'snoozed' }, 20);
  const { data: preferences } = usePreferences();
  const snooze = useSnooze();
  const text = useNotificationText();
  const items = snoozed.data?.pages[0]?.items ?? [];
  const quietUntil = doNotDisturbUntil(preferences);

  const alerts = preferences
    ? [
        {
          key: 'dnd',
          detail: quietUntil
            ? t('notifications.alerts.dndUntil', { time: formatTime(quietUntil, language) })
            : t('notifications.alerts.dndOff'),
          on: quietUntil !== null,
        },
        {
          key: 'quiet',
          detail: preferences.quietHours.enabled
            ? t(`notifications.alerts.quietDays.${preferences.quietHours.days}`, {
                from: preferences.quietHours.from,
                to: preferences.quietHours.to,
              })
            : t('notifications.alerts.quietOff'),
          on: preferences.quietHours.enabled,
        },
        { key: 'missed', detail: t('notifications.alerts.missedDetail'), on: preferences.missedUrgentEmail },
        {
          key: 'summary',
          detail: t('notifications.alerts.summaryDetail', { time: preferences.dailySummaryAt }),
          on: preferences.dailySummaryEmail,
        },
      ]
    : [];

  return (
    <aside
      aria-label={t('notifications.aside')}
      className="flex flex-col gap-4 border-t bg-subtle/40 px-5 py-5 lg:w-75 lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-l"
    >
      <section aria-labelledby="nt-snoozed" className="flex flex-col gap-2">
        <h2 id="nt-snoozed" className="text-sm font-bold">
          {t('notifications.snoozed')}{' '}
          <span className="font-semibold text-muted-foreground">{items.length}</span>
        </h2>
        {items.length === 0 ? (
          <p className="text-xs text-secondary-foreground">{t('notifications.noneSnoozed')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((n) => (
              <li key={n.id} className="flex flex-col gap-1 rounded-xl border bg-surface px-3 py-2.5">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className={cn('rounded-full px-2 py-0.5 text-2xs font-bold', typeLook[n.type].pill)}>
                    {text(n).label}
                  </span>
                  <span className="font-semibold">{n.contactName ?? t('notifications.aCustomer')}</span>
                </span>
                <span className="text-xs text-secondary-foreground">
                  {t('notifications.backAt', { time: formatTime(n.snoozedUntil ?? n.createdAt, language) })}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="self-start"
                  disabled={snooze.isPending}
                  onClick={() => snooze.mutate({ id: n.id, until: null })}
                >
                  {t('notifications.bringBack')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="nt-alerts" className="flex flex-col gap-2">
        <h2 id="nt-alerts" className="text-sm font-bold">
          {t('notifications.alerts.title')}
        </h2>
        <ul className="rounded-xl border bg-surface">
          {alerts.map((alert) => (
            <li key={alert.key} className="flex items-center gap-2.5 border-b px-3 py-2.5 last:border-b-0">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{t(`notifications.alerts.${alert.key}`)}</span>
                <span className="text-xs text-secondary-foreground">{alert.detail}</span>
              </span>
              <span
                className={cn(
                  'text-xs font-bold whitespace-nowrap',
                  alert.on ? 'text-success-foreground' : 'text-muted-foreground',
                )}
              >
                {t(alert.on ? 'notifications.alerts.on' : 'notifications.alerts.off')}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="nt-esc" className="flex flex-col gap-1 rounded-xl bg-warning/60 p-3">
        <h2 id="nt-esc" className="text-sm font-bold text-warning-foreground">
          {t('notifications.escalation.title')}
        </h2>
        <p className="text-xs text-secondary-foreground">{t('notifications.escalation.text')}</p>
      </section>
    </aside>
  );
}

/**
 * Notifications (PRD 4.10, design canvas "Notifications"): what needs a person, newest first by day.
 * Work closes itself when it is done; opening it only marks it read. Read and snooze are the member's,
 * resolve is the team's.
 */
export function NotificationsPage() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const [view, setView] = useState<View>('action');
  const [type, setType] = useState<NotificationType | 'all'>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const filter: NotificationFilter = {
    ...viewFilters[view],
    ...(type !== 'all' && view !== 'mentions' ? { type } : {}),
  };
  const pages = useNotificationPages(filter);
  const { data: summary } = useNotificationSummary();
  const resolve = useResolveNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const { data: preferences } = usePreferences();
  const doNotDisturb = useDoNotDisturb();
  const quietUntil = doNotDisturbUntil(preferences);

  const items = pages.data?.pages.flatMap((page) => page.items) ?? [];
  const rows = rowsOf(items);
  const selectable = items.filter(isOpen);
  const selectedIds = selectable.filter((n) => selected.has(n.id)).map((n) => n.id);

  // Grouped by day, in the order the API sends them.
  const days: { label: string; rows: Row[] }[] = [];
  for (const row of rows) {
    const label = dayLabel(row.lead.createdAt, language, t);
    const last = days.at(-1);
    if (last?.label === label) last.rows.push(row);
    else days.push({ label, rows: [row] });
  }

  function toggle(ids: string[], checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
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
      key: 'action',
      value: summary?.open,
      className: 'bg-warning/50',
      labelClass: 'text-warning-foreground',
    },
    {
      key: 'mine',
      value: summary?.openForMe,
      className: 'bg-brand-softer',
      labelClass: 'text-selected-foreground',
    },
    {
      key: 'unread',
      value: summary?.unread,
      className: 'bg-subtle',
      labelClass: 'text-secondary-foreground',
    },
    {
      key: 'closedToday',
      value: summary?.resolvedToday,
      className: 'bg-success/60',
      labelClass: 'text-success-foreground',
    },
  ] as const;
  const tabCounts: Partial<Record<View, number | undefined>> = {
    action: summary?.open,
    mine: summary?.openForMe,
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <section aria-labelledby="nt-title" className="flex min-w-0 flex-1 flex-col lg:overflow-y-auto">
        <Tabs
          value={view}
          onValueChange={(value) => {
            setView(value as View);
            setSelected(new Set());
          }}
        >
          <header className="flex flex-col gap-4 px-4 pt-5 md:px-7">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-60 flex-1">
                <h1 id="nt-title" className="text-xl font-bold tracking-tight">
                  {t('notifications.title')}
                </h1>
                <p className="mt-0.5 text-sm text-secondary-foreground">{t('notifications.subtitle')}</p>
              </div>
              <Button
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
                  ? t('notifications.dnd.onUntil', { time: formatTime(quietUntil, language) })
                  : t('notifications.dnd.turnOn')}
              </Button>
              <Button
                variant="outline"
                disabled={markAll.isPending || !summary?.unread}
                onClick={() => markAll.mutate()}
              >
                <CheckCheck aria-hidden="true" />
                {t('notifications.markAllRead')}
              </Button>
            </div>
            {quietUntil && (
              <p className="rounded-lg bg-subtle px-3 py-2 text-sm text-secondary-foreground">
                {t('notifications.dnd.banner', { time: formatTime(quietUntil, language) })}
              </p>
            )}

            <section aria-labelledby="notifications-summary">
              <h2 id="notifications-summary" className="sr-only">
                {t('notifications.summary.title')}
              </h2>
              <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
                {tiles.map((tile) => (
                  <div
                    key={tile.key}
                    className={cn('flex flex-col gap-0.5 rounded-lg px-4 py-3', tile.className)}
                  >
                    <dt className={cn('text-xs font-semibold', tile.labelClass)}>
                      {t(`notifications.summary.${tile.key}`)}
                    </dt>
                    <dd className="text-2xl font-bold tracking-tight tabular-nums">{tile.value ?? '–'}</dd>
                  </div>
                ))}
              </dl>
            </section>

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
                  {tabCounts[value] !== undefined && (
                    <span className="rounded-full bg-subtle px-1.5 text-2xs font-semibold text-secondary-foreground">
                      {tabCounts[value]}
                    </span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </header>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2 px-4 py-3 md:px-7">
          <Select
            aria-label={t('notifications.typeFilter')}
            className="w-auto"
            disabled={view === 'mentions'}
            value={view === 'mentions' ? 'all' : type}
            onValueChange={(value) => {
              setType(value as NotificationType | 'all');
              setSelected(new Set());
            }}
            options={[
              { value: 'all', label: t('notifications.allTypes') },
              ...notificationTypes.map((value) => ({
                value,
                label: t(`notifications.types.${value}.label`),
              })),
            ]}
          />
          <span className="flex-1" />
          {selectable.length > 0 && (
            <>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all-notifications"
                  checked={selectedIds.length === selectable.length}
                  onCheckedChange={(checked) =>
                    setSelected(checked === true ? new Set(selectable.map((n) => n.id)) : new Set())
                  }
                />
                <label htmlFor="select-all-notifications" className="text-sm font-medium">
                  {t('notifications.selectAll')}
                </label>
              </div>
              {selectedIds.length > 0 && (
                <span className="text-sm text-secondary-foreground">
                  {t('notifications.selected', { count: selectedIds.length })}
                </span>
              )}
              <Button
                variant="outline"
                disabled={selectedIds.length === 0 || markRead.isPending}
                onClick={() => markRead.mutate({ ids: selectedIds })}
              >
                {t('notifications.markRead')}
              </Button>
              <Button
                disabled={selectedIds.length === 0 || resolve.isPending}
                onClick={() => resolveIds(selectedIds)}
              >
                {t('notifications.resolveSelected')}
              </Button>
            </>
          )}
        </div>

        <div className="flex flex-col gap-2 px-4 pb-7 md:px-7">
          {pages.isPending ? (
            <div aria-busy="true" className="h-40 rounded-lg border" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Bell}
              title={t('notifications.empty')}
              description={t('notifications.emptyText')}
            />
          ) : (
            days.map((day) => (
              <div key={day.label} className="flex flex-col gap-1.5">
                <h2 className="mt-1 text-xs font-bold text-secondary-foreground">{day.label}</h2>
                <ul aria-label={day.label} className="flex flex-col gap-1.5">
                  {day.rows.map((row) => {
                    const ids = [row.lead, ...row.more].filter(isOpen).map((n) => n.id);
                    return (
                      <NotificationRow
                        key={row.lead.id}
                        row={row}
                        selected={ids.length > 0 && ids.every((id) => selected.has(id))}
                        onSelect={(checked) => toggle(ids, checked)}
                        onResolve={resolveIds}
                        resolving={resolve.isPending}
                      />
                    );
                  })}
                </ul>
              </div>
            ))
          )}
          {pages.hasNextPage && (
            <Button
              variant="outline"
              className="self-center"
              disabled={pages.isFetchingNextPage}
              onClick={() => void pages.fetchNextPage()}
            >
              {t('notifications.loadMore')}
            </Button>
          )}
          <p className="px-0.5 text-xs text-muted-foreground">{t('notifications.openingHint')}</p>
          {/* Screen readers hear the words; the list's own text stays the same. */}
          <span className="sr-only" aria-live="polite">
            {resolve.isSuccess
              ? t('notifications.resolvedCount', { count: resolve.data?.resolved ?? 0 })
              : ''}
          </span>
        </div>
      </section>
      <Aside />
    </div>
  );
}
