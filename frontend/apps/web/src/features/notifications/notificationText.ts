import {
  AtSign,
  CalendarClock,
  CircleHelp,
  Clock,
  Flame,
  Hand,
  ShoppingBag,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { NotificationType, TeamNotification } from './types';

/**
 * How each type looks (design canvas "Notifications"): the word always says what it is, the colour and
 * icon only help. Same pill on the page, in the bell and in the toast.
 */
export const typeLook: Record<NotificationType, { icon: LucideIcon; pill: string }> = {
  handoff: { icon: Hand, pill: 'bg-warning text-warning-foreground' },
  orderRequest: { icon: ShoppingBag, pill: 'bg-selected text-selected-foreground' },
  waitingTooLong: { icon: Clock, pill: 'bg-warning text-warning-foreground' },
  hotLead: { icon: Flame, pill: 'bg-destructive/10 text-destructive' },
  followUpDue: { icon: CalendarClock, pill: 'bg-info text-info-foreground' },
  aiReview: { icon: CircleHelp, pill: 'bg-selected text-selected-foreground' },
  mention: { icon: AtSign, pill: 'bg-subtle text-secondary-foreground' },
  assigned: { icon: UserRoundCheck, pill: 'bg-subtle text-secondary-foreground' },
};

/** Where a notification leads: the order for an order request, else the conversation. */
export function notificationTarget(n: TeamNotification) {
  if (n.type === 'orderRequest' && n.orderId) return `/orders/${encodeURIComponent(n.orderId)}`;
  if (n.conversationId) return `/inbox/${encodeURIComponent(n.conversationId)}`;
  return '/notifications';
}

function minutesSince(iso: string | null, now: number) {
  const started = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(started) ? null : Math.max(1, Math.round((now - started) / 60_000));
}

/**
 * The words for a notification in the member's language. The API sends names and IDs only (SEC-37):
 * the title names the customer, the detail the channel and who did what.
 */
export function useNotificationText() {
  const { t } = useTranslation();

  return (n: TeamNotification, now = Date.now()) => {
    const name = n.contactName || t('notifications.aCustomer');
    const firstName = name.split(' ')[0] || name;
    const actor = n.actorName || t('notifications.someone');
    const minutes = minutesSince(n.detail, now);
    const title =
      n.type === 'waitingTooLong' && minutes === null
        ? t('notifications.types.waitingTooLong.titleNoTime', { name })
        : t(`notifications.types.${n.type}.title`, { name, firstName, actor, count: minutes ?? 0 });
    const parts = [
      ...(n.channel ? [t(`channels.${n.channel}`)] : []),
      t(`notifications.types.${n.type}.detail`, { name, actor }),
      ...(n.forMe && n.requiresAction ? [t('notifications.forYou')] : []),
    ];
    return {
      label: t(`notifications.types.${n.type}.label`),
      title,
      detail: parts.filter(Boolean).join(' · '),
    };
  };
}
