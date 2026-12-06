import type { TFunction } from 'i18next';
import { formatTime, isSameDay } from '../../lib/format';

export type FollowUpState = 'overdue' | 'today' | 'later';

/** Overdue (time passed), today (later today) or later. */
export function followUpState(iso: string, now = new Date()): FollowUpState {
  const at = new Date(iso);
  if (at < now) return 'overdue';
  return isSameDay(iso, now.toISOString()) ? 'today' : 'later';
}

/** "Today, 15:00", "Tomorrow, 10:00" or "9 Dec, 09:00"; overdue ones start with "Overdue". */
export function followUpText(iso: string, language: string, t: TFunction, now = new Date()): string {
  const time = formatTime(iso, language);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const date = new Date(iso);
  const when = isSameDay(iso, now.toISOString())
    ? t('leads.when.today', { time })
    : isSameDay(iso, tomorrow.toISOString())
      ? t('leads.when.tomorrow', { time })
      : t('leads.when.date', {
          date: new Intl.DateTimeFormat(language, {
            day: 'numeric',
            month: 'short',
            year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
          }).format(date),
          time,
        });
  return followUpState(iso, now) === 'overdue' ? t('leads.when.overdue', { when }) : when;
}
