import { cn } from '@nihasdesk/ui';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { formatDay, formatTime } from '../../lib/format';
import type { Member } from '../team/api';
import type { LeadEvent } from './api';
import { leadDot, leadStatuses, lostReasons, type LeadStatus } from './status';

const isStatus = (value: string | null): value is LeadStatus =>
  value !== null && (leadStatuses as readonly string[]).includes(value);

/** What happened, in words: "New → Hot · tapped “Lo voglio” on Borsa Milano". */
function eventText(event: LeadEvent, members: Member[], language: string, t: TFunction): string {
  const person = (id: string | null) =>
    id
      ? (members.find((m) => m.userId === id)?.name ?? t('leads.timeline.formerMember'))
      : t('leads.noOwner');
  switch (event.kind) {
    case 'status_changed': {
      const to = isStatus(event.to) ? t(`leads.statuses.${event.to}`) : (event.to ?? '');
      const change = isStatus(event.from)
        ? t('leads.timeline.status', { from: t(`leads.statuses.${event.from}`), to })
        : t('leads.timeline.statusFirst', { to });
      const why =
        event.reason === 'tapped_buy'
          ? t('leads.timeline.reasons.tapped_buy', { product: event.productTitle ?? '' })
          : event.reason === 'order_requested' || event.reason === 'order_confirmed'
            ? t(`leads.timeline.reasons.${event.reason}`)
            : event.reason && (lostReasons as readonly string[]).includes(event.reason)
              ? t(`leads.lostReasons.${event.reason}`)
              : null;
      return why ? `${change} · ${why}` : change;
    }
    case 'owner_changed':
      return event.to
        ? t('leads.timeline.owner', { name: person(event.to) })
        : t('leads.timeline.ownerCleared');
    case 'follow_up_changed':
      return event.to
        ? t('leads.timeline.followUp', {
            when: `${formatDay(event.to, language)}, ${formatTime(event.to, language)}`,
          })
        : t('leads.timeline.followUpCleared');
    case 'tag_added':
      return t('leads.timeline.tagAdded', { tag: event.to ?? '' });
    case 'tag_removed':
      return t('leads.timeline.tagRemoved', { tag: event.from ?? '' });
    case 'custom_status_changed':
      return event.to
        ? event.from
          ? t('leads.timeline.customStatus', { from: event.from, to: event.to })
          : t('leads.timeline.customStatusSet', { to: event.to })
        : t('leads.timeline.customStatusCleared', { from: event.from ?? '' });
    case 'merged':
      return t('leads.timeline.merged', { name: event.from ?? '' });
  }
}

/** The lead's last 50 changes, newest first: what, who (a member, or "Automatic" for code) and when. */
export function LeadTimeline({ events, members }: { events: LeadEvent[]; members: Member[] }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  if (events.length === 0)
    return <p className="text-sm text-muted-foreground">{t('leads.timeline.empty')}</p>;

  return (
    <ol className="flex flex-col pl-1">
      {events.map((event) => {
        const who = event.userId
          ? (members.find((m) => m.userId === event.userId)?.name ?? t('leads.timeline.formerMember'))
          : t('leads.timeline.automatic');
        const dot =
          event.kind === 'status_changed' && isStatus(event.to)
            ? leadDot[event.to]
            : 'bg-muted-foreground/50';
        return (
          <li key={event.id} className="flex gap-3">
            <span aria-hidden="true" className="flex w-2.5 flex-col items-center">
              <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full ring-3 ring-surface', dot)} />
              <span className="w-px flex-1 bg-border" />
            </span>
            <span className="min-w-0 flex-1 pb-3.5">
              <span className="block text-sm">{eventText(event, members, language, t)}</span>
              <span className="block text-xs text-muted-foreground">
                {who} · {formatDay(event.at, language)}, {formatTime(event.at, language)}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
