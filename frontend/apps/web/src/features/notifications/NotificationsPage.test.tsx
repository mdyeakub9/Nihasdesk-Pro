import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { callsTo, fakeApi } from '../../test/fake-api';
import { notificationRoutes, seedNotifications } from '../../test/notifications-api';
import { renderApp } from '../../test/render-app';
import { chooseOption } from '../../test/select';
import type { NotificationPreferences, TeamNotification } from './types';

let state: { items: TeamNotification[]; preferences?: NotificationPreferences };
let fetchMock: ReturnType<typeof fakeApi>;

/** The page has loaded. Items are grouped by day, so near midnight they may sit under Today or Yesterday. */
function loaded() {
  return screen.findByRole('link', { name: 'Sofia Conti needs a person' });
}

function rowOf(text: string) {
  const row = screen.getByText(text).closest('li');
  if (!row) throw new Error(`row not found: ${text}`);
  return row;
}

describe('Notifications page', () => {
  beforeEach(() => {
    state = { items: seedNotifications() };
    fetchMock = fakeApi({ routes: notificationRoutes(state) });
  });

  it('lists what needs a person by day, with links to the chat or the order', async () => {
    await renderApp('/notifications');
    await loaded();
    const list = screen.getByRole('main');

    expect(within(list).getByRole('link', { name: 'Sofia Conti needs a person' })).toHaveAttribute(
      'href',
      '/inbox/c-sofia',
    );
    expect(within(list).getByRole('link', { name: 'Giulia Rossi · order request' })).toHaveAttribute(
      'href',
      '/orders/o-1',
    );
    expect(within(list).getByText('Elena Ricci has waited 18 minutes')).toBeInTheDocument();
    // Escalated: the owner was alerted.
    expect(rowOf('Giulia Rossi · order request')).toHaveTextContent('Owner alerted');
    // Read-only news (a mention) is not in "Needs a person"; resolved work neither.
    expect(screen.queryByText('Luca Neri mentioned you')).not.toBeInTheDocument();
    expect(screen.queryByText('Paolo Greco needs a person')).not.toBeInTheDocument();
  });

  it('shows one customer’s open work as one row with its updates', async () => {
    await renderApp('/notifications');
    await loaded();

    const row = rowOf('Marco Romano · 2 updates');
    expect(within(row).getByText('Marco Romano is a hot lead')).toBeInTheDocument();
    expect(within(row).getByText('The AI isn’t sure how to answer Marco Romano')).toBeInTheDocument();

    await userEvent.click(within(row).getByRole('button', { name: 'Resolve all' }));

    await waitFor(() => expect(screen.queryByText('Marco Romano · 2 updates')).not.toBeInTheDocument());
    expect(callsTo(fetchMock, '/api/v1/notifications/resolve').at(-1)?.body).toEqual({
      ids: ['n-marco-hot', 'n-marco-ai'],
    });
  });

  it('counts the work in the cards and the tabs', async () => {
    await renderApp('/notifications');
    await loaded();

    const summary = screen.getByRole('region', { name: 'Summary' });
    const card = (label: string) => within(summary).getByText(label).nextElementSibling;
    await waitFor(() => expect(card('Needs a person')).toHaveTextContent('5'));
    expect(card('For you')).toHaveTextContent('1');
    expect(card('Unread')).toHaveTextContent('6');
    expect(card('Closed today')).toHaveTextContent('0');
    expect(screen.getByRole('tab', { name: /Needs a person\s*5/ })).toBeInTheDocument();
  });

  it('resolving moves it to Resolved, with who resolved it', async () => {
    await renderApp('/notifications');
    await loaded();

    await userEvent.click(
      within(rowOf('Sofia Conti needs a person')).getByRole('button', { name: 'Resolve' }),
    );
    await waitFor(() => expect(screen.queryByText('Sofia Conti needs a person')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('tab', { name: /Resolved/ }));
    const row = rowOf(
      await screen.findByText('Sofia Conti needs a person').then((el) => el.textContent ?? ''),
    );
    expect(row).toHaveTextContent('Resolved by Md Yeakub');
    expect(within(row).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('marks selected read and resolves selected in one go', async () => {
    await renderApp('/notifications');
    await loaded();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(screen.getByText('5 selected')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark read' }));
    await waitFor(() =>
      expect(state.items.filter((n) => n.requiresAction && !n.resolvedAt).every((n) => n.readAt)).toBe(true),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Resolve selected' }));
    expect(await screen.findByText('You’re all caught up')).toBeInTheDocument();
  });

  it('snoozes until later and brings it back from the Snoozed list', async () => {
    await renderApp('/notifications');
    await loaded();

    await userEvent.click(
      within(rowOf('Sofia Conti needs a person')).getByRole('button', {
        name: 'Snooze: Sofia Conti needs a person',
      }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: /In 1 hour/ }));

    const aside = screen.getByRole('complementary', { name: 'Snoozed and your alerts' });
    await within(aside).findByText('Sofia Conti');
    expect(screen.queryByRole('link', { name: 'Sofia Conti needs a person' })).not.toBeInTheDocument();

    await userEvent.click(within(aside).getByRole('button', { name: 'Bring back now' }));
    expect(await screen.findByRole('link', { name: 'Sofia Conti needs a person' })).toBeInTheDocument();
  });

  it('filters by tab and type, and shows how the member is alerted', async () => {
    await renderApp('/notifications');
    await loaded();

    await userEvent.click(screen.getByRole('tab', { name: /Mentions/ }));
    expect(await screen.findByRole('link', { name: 'Luca Neri mentioned you' })).toBeInTheDocument();
    expect(screen.queryByText('Sofia Conti needs a person')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /^All/ }));
    await chooseOption(screen.getByRole('combobox', { name: 'Notification type' }), 'Hot lead');
    expect(await screen.findByRole('link', { name: 'Marco Romano is a hot lead' })).toBeInTheDocument();
    expect(screen.queryByText('Sofia Conti needs a person')).not.toBeInTheDocument();

    const alerts = screen.getByRole('region', { name: 'How you are alerted' });
    expect(alerts).toHaveTextContent('22:00 – 08:00, every day');
    expect(alerts).toHaveTextContent('Email at 08:30');
  });

  it('turns do not disturb on for an hour and off again', async () => {
    await renderApp('/notifications');
    await loaded();

    await userEvent.click(screen.getByRole('button', { name: 'Do not disturb' }));

    expect(await screen.findByText(/No push or sound; items still collect here/)).toBeInTheDocument();
    const until = Date.parse(state.preferences?.doNotDisturbUntil ?? '');
    expect(until - Date.now()).toBeGreaterThan(55 * 60_000);
    const quiet = screen.getByRole('button', { name: /Quiet until/ });
    expect(quiet).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(quiet);
    await waitFor(() => expect(state.preferences?.doNotDisturbUntil).toBeNull());
    expect(await screen.findByRole('button', { name: 'Do not disturb' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('marks all as read', async () => {
    await renderApp('/notifications');
    await loaded();

    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));

    await waitFor(() => expect(state.items.every((n) => n.readAt)).toBe(true));
    const summary = screen.getByRole('region', { name: 'Summary' });
    await waitFor(() =>
      expect(within(summary).getByText('Unread').nextElementSibling).toHaveTextContent('0'),
    );
  });
});
