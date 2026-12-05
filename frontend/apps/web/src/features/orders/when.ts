import type { TFunction } from 'i18next';
import { formatTime, isSameDay } from '../../lib/format';

/** "Today, 09:14", "Yesterday, 18:20" or "2 Dec" (with the year when it isn't this year). */
export function orderWhen(iso: string, language: string, t: TFunction, now = new Date()): string {
  const time = formatTime(iso, language);
  if (isSameDay(iso, now.toISOString())) return t('orders.when.today', { time });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(iso, yesterday.toISOString())) return t('orders.when.yesterday', { time });
  const date = new Date(iso);
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(date);
}

/** Day and time for the order's history, e.g. "5 December at 09:14". */
export function orderDateTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}
