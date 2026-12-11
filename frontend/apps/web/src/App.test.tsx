import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeApi, testSession } from './test/fake-api';
import { renderApp } from './test/render-app';
import { fakeInboxApi } from './test/inbox-api';
import { notificationRoutes, seedNotifications } from './test/notifications-api';
import { useUiStore } from './stores/ui-store';
import { chooseOption } from './test/select';

describe('App', () => {
  it('shows the system online and sends cookies with the health request', async () => {
    const fetchMock = fakeApi();

    await renderApp();

    expect(await screen.findByText('System online')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/health', expect.objectContaining({ credentials: 'include' }));
  });

  it('shows the system offline with a retry button', async () => {
    fakeApi({ health: () => new Response(null, { status: 503 }) });

    await renderApp();

    expect(await screen.findByText('System offline')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('hides Invite people from members in the workspace menu', async () => {
    fakeApi({ session: { ...testSession, role: 'member' } });
    await renderApp();

    await userEvent.click(await screen.findByRole('button', { name: 'Workspace menu: Almanaam' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Workspace settings' })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: 'Invite people' })).not.toBeInTheDocument();
  });

  describe('with a healthy API', () => {
    beforeEach(() => {
      fakeApi();
    });

    // Language and theme moved from the old top bar to Settings → Preferences (ADR 0033).
    it('switches the UI to Italian in Preferences', async () => {
      await renderApp('/settings/preferences');

      await chooseOption(await screen.findByLabelText('Language'), 'Italiano');

      expect(await screen.findByRole('heading', { name: 'Preferenze' })).toBeInTheDocument();
      expect(document.documentElement.lang).toBe('it');
    });

    it('switches to the dark theme in Preferences', async () => {
      await renderApp('/settings/preferences');

      await userEvent.click(await screen.findByRole('button', { name: 'Dark' }));

      expect(document.documentElement).toHaveClass('dark');
      expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('has no top bar: the account menu in the rail shows who you are, switches theme and opens Preferences', async () => {
      // The theme store outlives a test; start light so the menu offers Dark mode.
      useUiStore.setState({ theme: 'light' });
      await renderApp();

      expect(screen.queryByRole('banner')).not.toBeInTheDocument();
      // The workspace name: in the rail, and in the slim bar that only phones see.
      expect(await screen.findAllByText('Almanaam')).toHaveLength(2);
      await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
      const menu = await screen.findByRole('menu');
      expect(within(menu).getByText('Md Yeakub')).toBeInTheDocument();
      expect(within(menu).getByText('On duty')).toBeInTheDocument();

      await userEvent.click(within(menu).getByRole('menuitem', { name: 'Dark mode' }));
      expect(document.documentElement).toHaveClass('dark');

      await userEvent.click(screen.getByRole('button', { name: /Account menu/ }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Preferences' }));
      expect(await screen.findByRole('heading', { name: 'Preferences' })).toBeInTheDocument();
    });

    it('opens the workspace menu from the sidebar box: workspace settings and invite people', async () => {
      await renderApp();

      await userEvent.click(await screen.findByRole('button', { name: 'Workspace menu: Almanaam' }));
      const menu = await screen.findByRole('menu', { name: 'Workspace menu: Almanaam' });
      expect(within(menu).getByRole('menuitem', { name: 'Invite people' })).toHaveAttribute(
        'href',
        '/settings/team',
      );
      await userEvent.click(within(menu).getByRole('menuitem', { name: 'Workspace settings' }));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(
        await screen.findByRole('heading', { name: 'Workspace settings', level: 1 }),
      ).toBeInTheDocument();
    });

    it('shows open counts in the navigation', async () => {
      fakeInboxApi({ routes: notificationRoutes({ items: seedNotifications() }) });
      await renderApp();

      const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
      // Six open conversations in the fake inbox; six unread notifications.
      await within(nav).findAllByText('6');
      expect(within(nav).getByRole('link', { name: /Inbox/ })).toHaveTextContent('Inbox6');
      const notifications = await within(nav).findByRole('link', { name: /Notifications/ });
      await waitFor(() => expect(notifications).toHaveTextContent('Notifications6'));

      // The entry leads straight to the page, not to a panel.
      await userEvent.click(notifications);
      expect(await screen.findByRole('heading', { name: 'Notifications', level: 1 })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(notifications).toHaveAttribute('aria-current', 'page');
    });

    it('collapses the sidebar to icons and keeps every link named, with a tooltip on focus', async () => {
      useUiStore.setState({ sidebarCollapsed: false });
      fakeInboxApi();
      await renderApp();
      const nav = await screen.findByRole('navigation', { name: 'Main navigation' });

      await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
      const expand = screen.getByRole('button', { name: 'Expand sidebar' });
      expect(expand).toHaveAttribute('aria-expanded', 'false');
      // The label is screen-reader text now, so the link name and its open count are unchanged.
      const orders = within(nav).getByRole('link', { name: 'Orders' });
      expect(within(nav).getByRole('link', { name: /Inbox/ })).toHaveTextContent('Inbox6');
      // Only the current page looks selected (the tooltip wrapper once turned every link into a card).
      const current = within(nav)
        .getAllByRole('link')
        .find((link) => link.getAttribute('aria-current') === 'page');
      expect(current).toHaveClass('bg-surface');
      expect(orders).not.toHaveClass('shadow-sm');

      orders.focus();
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Orders');

      await userEvent.click(expand);
      expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
    });

    it('shows a placeholder for sections that are not built yet', async () => {
      await renderApp('/analytics');

      expect(await screen.findByRole('heading', { name: 'Analytics' })).toBeInTheDocument();
      expect(screen.getByText('This section is coming soon.')).toBeInTheDocument();
    });

    it('shows not found for unknown routes', async () => {
      await renderApp('/missing');

      expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    });
  });
});
