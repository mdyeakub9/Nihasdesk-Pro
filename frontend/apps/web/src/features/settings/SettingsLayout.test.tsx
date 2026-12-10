import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeApi, testSession } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';

const linkNames = (group: HTMLElement) =>
  within(group)
    .getAllByRole('link')
    .map((link) => link.textContent);

const sectionsNav = () => screen.findByRole('navigation', { name: 'Settings sections' });

describe('Settings menu', () => {
  it('shows only the open area, in groups, and heads each page with area, group, title and intro', async () => {
    fakeApi();
    await renderApp('/settings/preferences');

    expect(await screen.findByRole('heading', { name: 'Profile settings', level: 1 })).toBeInTheDocument();
    const nav = await sectionsNav();
    expect(linkNames(within(nav).getByRole('group', { name: 'Account' }))).toEqual(['Security']);
    const dashboard = within(nav).getByRole('group', { name: 'This dashboard' });
    expect(linkNames(dashboard)).toEqual(['Preferences']);
    expect(within(dashboard).getByRole('link', { name: 'Preferences' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).queryByRole('link', { name: 'Team' })).not.toBeInTheDocument();

    const header = screen
      .getByRole('heading', { name: 'Preferences', level: 2 })
      .closest('header') as HTMLElement;
    expect(header).toHaveTextContent('Profile settings · This dashboard');
    expect(header).toHaveTextContent('How the dashboard looks for you.');
  });

  it('splits Workspace settings into General, Inbox & chat and Channels', async () => {
    fakeApi();
    await renderApp('/settings/preferences');
    await userEvent.click(await screen.findByRole('button', { name: 'Switch settings' }));
    await userEvent.click(await screen.findByRole('link', { name: /Workspace settings/ }));

    expect(await screen.findByRole('heading', { name: 'Workspace settings', level: 1 })).toBeInTheDocument();
    const nav = await sectionsNav();
    expect(linkNames(within(nav).getByRole('group', { name: 'General' }))).toEqual(['Team']);
    expect(linkNames(within(nav).getByRole('group', { name: 'Inbox & chat' }))).toEqual([
      'AI agent',
      'Shop knowledge',
      'Saved replies',
      'Tags',
      'Statuses',
    ]);
    expect(linkNames(within(nav).getByRole('group', { name: 'Channels' }))).toEqual(['Channels']);
  });

  it('hides Channels and AI agent from Members', async () => {
    fakeApi({ session: { ...testSession, role: 'member' } });
    await renderApp('/settings/preferences');
    await userEvent.click(await screen.findByRole('button', { name: 'Switch settings' }));
    await userEvent.click(await screen.findByRole('link', { name: /Workspace settings/ }));

    const nav = await sectionsNav();
    await within(nav).findByRole('group', { name: 'Inbox & chat' });
    expect(linkNames(within(nav).getByRole('group', { name: 'Inbox & chat' }))).toEqual([
      'Shop knowledge',
      'Saved replies',
      'Tags',
      'Statuses',
    ]);
    expect(within(nav).queryByRole('group', { name: 'Channels' })).not.toBeInTheDocument();
  });

  it('opens the same menu of the area from one button on phones', async () => {
    fakeApi();
    await renderApp('/settings/preferences');

    await userEvent.click(await screen.findByRole('button', { name: 'Settings section: Preferences' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('group', { name: 'This dashboard' })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: 'Team' })).not.toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Preferences' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Security' }));
    expect(await screen.findByRole('heading', { name: 'Security', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings section: Security' })).toBeInTheDocument();
  });
});

describe('Settings chooser', () => {
  it('opens from Settings in the sidebar and goes to the chosen area', async () => {
    fakeApi();
    await renderApp();

    const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Settings' }));
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(dialog).toHaveAccessibleDescription('Which settings do you want to open?');
    expect(within(dialog).getByRole('link', { name: /Workspace settings/ })).toHaveAttribute(
      'href',
      '/settings/team',
    );
    expect(within(dialog).getByText(/for Almanaam\./)).toBeInTheDocument();

    // The organization has no pages yet: shown to the owner, but not a link.
    expect(within(dialog).getByText('Organization settings')).toBeInTheDocument();
    expect(within(dialog).getByText('Coming soon')).toBeInTheDocument();
    expect(within(dialog).queryByRole('link', { name: /Organization settings/ })).not.toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('link', { name: /Profile settings/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Profile settings', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Security', level: 2 })).toBeInTheDocument();
  });

  it('leaves Organization settings out for everyone but the owner', async () => {
    fakeApi({ session: { ...testSession, role: 'admin' } });
    await renderApp();

    const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Settings' }));
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(2);
    expect(within(dialog).queryByText('Organization settings')).not.toBeInTheDocument();
  });

  it('opens again from Switch with the open area marked, and Escape returns focus to Switch', async () => {
    fakeApi();
    await renderApp('/settings/preferences');

    const switchButton = await screen.findByRole('button', { name: 'Switch settings' });
    await userEvent.click(switchButton);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(within(dialog).getByRole('link', { name: /Profile settings/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(within(dialog).getByRole('link', { name: /Workspace settings/ })).not.toHaveAttribute(
      'aria-current',
    );

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(switchButton).toHaveFocus();
  });
});
