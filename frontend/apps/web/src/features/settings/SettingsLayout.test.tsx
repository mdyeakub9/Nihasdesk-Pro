import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeApi, json, testSession } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';

const linkNames = (group: HTMLElement) =>
  within(group)
    .getAllByRole('link')
    .map((link) => link.textContent);

describe('Settings menu', () => {
  it('groups the sections and heads each page with its group, title and intro', async () => {
    fakeApi();
    await renderApp('/settings/preferences');

    expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(linkNames(within(nav).getByRole('group', { name: 'Workspace' }))).toEqual([
      'Team',
      'Channels',
      'AI agent',
      'Shop knowledge',
      'Saved replies',
    ]);
    const profile = within(nav).getByRole('group', { name: 'Your profile' });
    expect(linkNames(profile)).toEqual(['Security', 'Preferences']);
    expect(within(profile).getByRole('link', { name: 'Preferences' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const header = screen
      .getByRole('heading', { name: 'Preferences', level: 2 })
      .closest('header') as HTMLElement;
    expect(header).toHaveTextContent('Your profile');
    expect(header).toHaveTextContent('How the dashboard looks for you.');
  });

  it('hides Channels and AI agent from Members', async () => {
    fakeApi({ session: { ...testSession, role: 'member' } });
    await renderApp('/settings/preferences');

    const nav = await screen.findByRole('navigation', { name: 'Settings sections' });
    expect(linkNames(within(nav).getByRole('group', { name: 'Workspace' }))).toEqual([
      'Team',
      'Shop knowledge',
      'Saved replies',
    ]);
  });

  it('opens the same grouped menu from one button on phones', async () => {
    fakeApi({ routes: { 'GET /api/v1/saved-replies': () => json([]) } });
    await renderApp('/settings/preferences');

    await userEvent.click(await screen.findByRole('button', { name: 'Settings section: Preferences' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('group', { name: 'Workspace' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Preferences' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Saved replies' }));
    expect(await screen.findByRole('heading', { name: 'Saved replies', level: 2 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings section: Saved replies' })).toBeInTheDocument();
  });
});
