import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeApi } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';
import { chooseOption } from '../../test/select';

/** The cards; the toolbar (search, type, Select all) sits above the list. */
function notificationList() {
  return screen.findByRole('list', { name: 'Notifications' });
}

describe('Notifications', () => {
  beforeEach(() => {
    fakeApi();
  });

  it('lists open notifications with links to the right place', async () => {
    await renderApp('/notifications');
    const list = await notificationList();

    expect(await within(list).findByText('Sofia wants to speak with your team')).toBeInTheDocument();
    expect(within(list).getByText('New order request from Giulia')).toBeInTheDocument();
    expect(within(list).getByText('AI needs an answer about your return policy')).toBeInTheDocument();
    expect(within(list).queryByText('Luca wants to speak with your team')).not.toBeInTheDocument();
    // The title and detail are one link, as on the design canvas.
    expect(within(list).getByRole('link', { name: /^Sofia wants to speak with your team/ })).toHaveAttribute(
      'href',
      '/inbox/c-sofia',
    );
    expect(within(list).getByRole('link', { name: /^New order request from Giulia/ })).toHaveAttribute(
      'href',
      '/orders',
    );
  });

  it('resolving moves a notification to the Resolved tab', async () => {
    await renderApp('/notifications');
    const list = await notificationList();
    await within(list).findByText('Sofia wants to speak with your team');

    const row = within(list).getByText('Sofia wants to speak with your team').closest('li');
    if (!row) throw new Error('row not found');
    await userEvent.click(within(row).getByRole('button', { name: 'Resolve' }));

    expect(await screen.findByRole('tab', { name: /Action needed\s*3/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Resolved/ }));
    const resolved = await notificationList();
    const card = (await within(resolved).findByText('Sofia wants to speak with your team')).closest('li');
    if (!card) throw new Error('card not found');
    expect(card).toHaveTextContent('Resolved');
    expect(within(card).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('resolves selected notifications in one go', async () => {
    await renderApp('/notifications');
    const list = await notificationList();
    await within(list).findByText('Sofia wants to speak with your team');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    await userEvent.click(screen.getByRole('button', { name: 'Resolve selected' }));

    expect(await screen.findByText("Nothing here. You're all caught up.")).toBeInTheDocument();
  });

  it('filters by type', async () => {
    await renderApp('/notifications');
    const list = await notificationList();
    await within(list).findByText('Sofia wants to speak with your team');

    await chooseOption(screen.getByRole('combobox', { name: 'Notification type' }), 'Hot leads');

    expect(within(list).getByText('Elena is a hot lead')).toBeInTheDocument();
    expect(within(list).queryByText('Sofia wants to speak with your team')).not.toBeInTheDocument();
  });

  it('counts what is open in the three tiles and labels each card with its type', async () => {
    await renderApp('/notifications');
    const list = await notificationList();
    await within(list).findByText('Sofia wants to speak with your team');

    const summary = screen.getByRole('region', { name: 'Summary' });
    const tile = (label: string) => within(summary).getByText(label).nextElementSibling;
    await waitFor(() => expect(tile('Action needed')).toHaveTextContent('4'));
    expect(tile('Assigned to you')).toHaveTextContent('2');
    expect(tile('AI needs review')).toHaveTextContent('1');

    const hot = within(list).getByText('Elena is a hot lead').closest('li');
    if (!hot) throw new Error('card not found');
    expect(hot).toHaveTextContent('Hot lead');
    expect(hot).toHaveTextContent('Elena Ricci · WhatsApp · Assigned to you');
  });
});
