import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeApi } from '../../test/fake-api';
import { notificationRoutes, seedNotifications } from '../../test/notifications-api';
import { renderApp } from '../../test/render-app';
import { hub } from '../../test/signalr-mock';
import { useNotificationToastStore } from './toast';
import type { NotificationPreferences, TeamNotification } from './types';

let state: { items: TeamNotification[]; preferences?: NotificationPreferences };

async function openBell() {
  const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
  const bell = await within(nav).findByRole('button', { name: /Notifications/ });
  await waitFor(() => expect(bell).toHaveTextContent('Notifications6'));
  await userEvent.click(bell);
  return screen.findByRole('dialog', { name: 'Notifications' });
}

describe('Notification bell', () => {
  beforeEach(() => {
    state = { items: seedNotifications() };
    fakeApi({ routes: notificationRoutes(state) });
    useNotificationToastStore.setState({ latest: null });
  });

  it('shows the unread count and the latest unread, and opening one reads it', async () => {
    await renderApp('/');
    const panel = await openBell();

    const latest = await within(panel).findByRole('list', { name: 'Latest' });
    expect(within(latest).getAllByRole('listitem')).toHaveLength(6);
    expect(within(panel).getByRole('tab', { name: /Unread\s*6/ })).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(within(latest).getByRole('link', { name: /Sofia Conti needs a person/ }));

    await waitFor(() => expect(state.items.find((n) => n.id === 'n-sofia')?.readAt).not.toBeNull());
    // It is read, not resolved.
    expect(state.items.find((n) => n.id === 'n-sofia')?.resolvedAt).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument();
  });

  it('switches tabs, marks all read and leads to the page', async () => {
    await renderApp('/');
    let panel = await openBell();

    await userEvent.click(within(panel).getByRole('tab', { name: /Needs a person/ }));
    const latest = await within(panel).findByRole('list', { name: 'Latest' });
    await waitFor(() => expect(within(latest).getAllByRole('listitem')).toHaveLength(5));
    expect(within(latest).queryByText('Luca Neri mentioned you')).not.toBeInTheDocument();

    await userEvent.click(within(panel).getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(state.items.every((n) => n.readAt)).toBe(true));

    panel = screen.getByRole('dialog', { name: 'Notifications' });
    await userEvent.click(within(panel).getByRole('link', { name: 'See all notifications' }));
    expect(await screen.findByRole('heading', { name: 'Notifications', level: 1 })).toBeInTheDocument();
  });

  it('turns do not disturb on for an hour and off again', async () => {
    await renderApp('/');
    const panel = await openBell();

    await userEvent.click(within(panel).getByRole('button', { name: 'Do not disturb' }));

    expect(await within(panel).findByText(/No push or sound; items still collect here/)).toBeInTheDocument();
    const until = Date.parse(state.preferences?.doNotDisturbUntil ?? '');
    expect(until - Date.now()).toBeGreaterThan(55 * 60_000);
    const quiet = within(panel).getByRole('button', { name: /Quiet until/ });
    expect(quiet).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(quiet);
    await waitFor(() => expect(state.preferences?.doNotDisturbUntil).toBeNull());
  });

  it('pops up a toast when a customer needs a person, and not in do not disturb', async () => {
    await renderApp('/');
    await screen.findByRole('navigation', { name: 'Main navigation' });
    await waitFor(() => expect(hub.started).toBe(1));

    act(() => hub.emit('notificationCreated', { notificationId: 'n-sofia', type: 'handoff' }));

    const toast = await screen.findByText('Sofia Conti needs a person', { selector: '[role=status] *' });
    const card = toast.closest('[role=status]') as HTMLElement;
    expect(within(card).getByRole('link', { name: 'Open chat' })).toHaveAttribute('href', '/inbox/c-sofia');
    await userEvent.click(within(card).getByRole('button', { name: 'Later' }));
    await waitFor(() => expect(state.items.find((n) => n.id === 'n-sofia')?.snoozedUntil).not.toBeNull());

    // Mentions have their own alert; no toast for them.
    act(() => hub.emit('notificationCreated', { notificationId: 'n-mention', type: 'mention' }));
    expect(useNotificationToastStore.getState().latest).toBeNull();

    // In do not disturb the work still collects, without a toast.
    if (state.preferences)
      state.preferences.doNotDisturbUntil = new Date(Date.now() + 60 * 60_000).toISOString();
    act(() => hub.emit('notificationsChanged'));
    act(() => hub.emit('notificationCreated', { notificationId: 'n-elena', type: 'waitingTooLong' }));
    await waitFor(() => expect(useNotificationToastStore.getState().latest).toBeNull());
    expect(
      screen.queryByText('Elena Ricci has waited 18 minutes', { selector: '[role=status] *' }),
    ).toBeNull();
  });
});
