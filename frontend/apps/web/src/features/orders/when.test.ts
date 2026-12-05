import { initI18n } from '@nihasdesk/i18n';
import type { TFunction } from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { formatTime } from '../../lib/format';
import { orderWhen } from './when';

const now = new Date(2026, 11, 5, 15, 30);
const at = (month: number, day: number, hour = 9, minute = 14, year = 2026) =>
  new Date(year, month, day, hour, minute).toISOString();

let t: TFunction;
beforeAll(async () => {
  t = (await initI18n('en')).t;
});

describe('orderWhen', () => {
  it('says today or yesterday with the time', () => {
    const today = at(11, 5);
    const yesterday = at(11, 4, 18, 20);
    expect(orderWhen(today, 'en', t, now)).toBe(`Today, ${formatTime(today, 'en')}`);
    expect(orderWhen(yesterday, 'en', t, now)).toBe(`Yesterday, ${formatTime(yesterday, 'en')}`);
  });

  it('shows the day for older orders, with the year only when it is not this year', () => {
    expect(orderWhen(at(11, 2), 'en', t, now)).toBe('Dec 2');
    expect(orderWhen(at(10, 28, 9, 14, 2025), 'en', t, now)).toBe('Nov 28, 2025');
  });
});
