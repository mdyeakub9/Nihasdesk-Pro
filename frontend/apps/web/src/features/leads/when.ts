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

export type QuickTime = 'evening' | 'tomorrow' | 'inThreeDays' | 'nextWeek';

const at = (base: Date, days: number, hour: number) => {
  const date = new Date(base);
  date.setDate(base.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
};

/**
 * One-click follow-up times in the user's time zone: this evening at 18:00 (only before 17:00),
 * tomorrow, in 3 days and next Monday, each at 9:00.
 */
export function quickTimes(now = new Date()): { key: QuickTime; at: Date }[] {
  const untilMonday = (8 - now.getDay()) % 7 || 7;
  return [
    ...(now.getHours() < 17 ? [{ key: 'evening' as const, at: at(now, 0, 18) }] : []),
    { key: 'tomorrow', at: at(now, 1, 9) },
    { key: 'inThreeDays', at: at(now, 3, 9) },
    { key: 'nextWeek', at: at(now, untilMonday, 9) },
  ];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A time as a `datetime-local` value ("2026-12-06T15:00") in the user's time zone. */
export function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A `datetime-local` value as an ISO time; null when empty or not a time. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
