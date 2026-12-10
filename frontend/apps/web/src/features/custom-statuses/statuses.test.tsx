import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo, fakeApi, json, problem, testSession } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';
import type { LeadSummary } from '../leads/api';
import type { CustomStatus } from '../leads/customStatus';

const payment: CustomStatus = {
  id: 's-pay',
  name: 'Payment pending',
  group: 'hot',
  color: 'amber',
  position: 0,
  leads: 2,
};
const size: CustomStatus = {
  id: 's-size',
  name: 'Size confirmed',
  group: 'hot',
  color: 'blue',
  position: 1,
  leads: 0,
};

function fakeStatuses(initial: CustomStatus[] = [], role: 'owner' | 'admin' | 'member' = 'owner') {
  let statuses = [...initial];
  let next = 1;
  return fakeApi({
    session: { ...testSession, role },
    routes: {
      'GET /api/v1/lead-statuses': () => json(statuses),
      'POST /api/v1/lead-statuses': (body) => {
        const input = body as Pick<CustomStatus, 'name' | 'group' | 'color'>;
        if (statuses.some((s) => s.name.toLowerCase() === input.name.toLowerCase()))
          return problem(409, 'lead_status.exists');
        const created = { ...input, id: `s-${next++}`, position: statuses.length, leads: 0 };
        statuses.push(created);
        return json(created, 201);
      },
      'PUT /api/v1/lead-statuses/s-pay': (body) => {
        statuses = statuses.map((s) => (s.id === 's-pay' ? { ...s, ...(body as object) } : s));
        return json(statuses.find((s) => s.id === 's-pay'));
      },
      'PUT /api/v1/lead-statuses/order': (body) => {
        const { ids } = body as { ids: string[] };
        statuses = statuses.map((s) => ({ ...s, position: ids.indexOf(s.id) }));
        return json(statuses);
      },
      'DELETE /api/v1/lead-statuses/s-pay': () => {
        statuses = statuses.filter((s) => s.id !== 's-pay');
        return new Response(null, { status: 204 });
      },
    },
  });
}

describe('Settings → Statuses', () => {
  it('shows every group with its own statuses, in the settings menu', async () => {
    fakeStatuses([payment]);
    await renderApp('/settings/statuses');

    expect(await screen.findByRole('link', { name: 'Statuses' })).toBeInTheDocument();
    const hot = await screen.findByRole('list', { name: 'Statuses in Hot' });
    expect(within(hot).getByText('Payment pending')).toBeInTheDocument();
    expect(within(hot).getByText('2 leads')).toBeInTheDocument();
    for (const group of ['New', 'Warm', 'Customer', 'Lost', 'Support', 'Spam'])
      expect(screen.getByRole('heading', { name: group })).toBeInTheDocument();
  });

  it('adds a status to a group with a colour and explains a name that exists', async () => {
    const fetchMock = fakeStatuses([payment]);
    await renderApp('/settings/statuses');

    await userEvent.click(await screen.findByRole('button', { name: 'Add a status to Support' }));
    const name = screen.getByRole('textbox', { name: 'Name' });
    await userEvent.type(name, 'payment PENDING');
    await userEvent.click(screen.getByRole('button', { name: 'Add status' }));
    expect(await screen.findByText('A status with this name already exists.')).toBeInTheDocument();

    await userEvent.clear(name);
    await userEvent.type(name, 'Return in progress');
    await userEvent.click(screen.getByRole('radio', { name: 'Blue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add status' }));

    const support = await screen.findByRole('list', { name: 'Statuses in Support' });
    expect(await within(support).findByText('Return in progress')).toBeInTheDocument();
    expect(
      callsTo(fetchMock, '/api/v1/lead-statuses')
        .filter((c) => c.body)
        .at(-1)?.body,
    ).toEqual({
      name: 'Return in progress',
      group: 'support',
      color: 'blue',
    });
  });

  it('edits, moves and deletes a status after saying where its leads go', async () => {
    const fetchMock = fakeStatuses([payment, size]);
    await renderApp('/settings/statuses');

    const hot = await screen.findByRole('list', { name: 'Statuses in Hot' });
    expect(within(hot).getByRole('button', { name: 'Move Payment pending up' })).toBeDisabled();
    await userEvent.click(within(hot).getByRole('button', { name: 'Move Payment pending down' }));
    await waitFor(() =>
      expect(callsTo(fetchMock, '/api/v1/lead-statuses/order')[0]?.body).toEqual({
        ids: ['s-size', 's-pay'],
      }),
    );

    await userEvent.click(within(hot).getByRole('button', { name: 'Edit Payment pending' }));
    const name = within(hot).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Waiting for payment');
    await userEvent.click(within(hot).getByRole('button', { name: 'Save' }));
    expect(await within(hot).findByText('Waiting for payment')).toBeInTheDocument();
    expect(callsTo(fetchMock, '/api/v1/lead-statuses/s-pay')[0]?.body).toEqual({
      name: 'Waiting for payment',
      color: 'amber',
    });

    await userEvent.click(within(hot).getByRole('button', { name: 'Delete Waiting for payment' }));
    expect(within(hot).getByText('Delete? 2 leads go back to Hot.')).toBeInTheDocument();
    await userEvent.click(within(hot).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(within(hot).queryByText('Waiting for payment')).not.toBeInTheDocument());
  });

  it('shows members the statuses without changes', async () => {
    fakeStatuses([payment], 'member');
    await renderApp('/settings/statuses');

    const hot = await screen.findByRole('list', { name: 'Statuses in Hot' });
    expect(within(hot).getByText('Payment pending')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add a status/ })).not.toBeInTheDocument();
    expect(within(hot).queryByRole('button', { name: 'Edit Payment pending' })).not.toBeInTheDocument();
  });
});

const anna: LeadSummary = {
  id: 'l-anna',
  name: 'Anna Bianchi',
  phone: null,
  email: null,
  status: 'hot',
  lostReason: null,
  customStatusId: 's-pay',
  ownerId: null,
  sourceChannel: 'messenger',
  channels: ['messenger'],
  tags: [],
  followUpAt: null,
  followUpNote: null,
  lastActivityAt: new Date().toISOString(),
  statusChangedAt: null,
  createdAt: new Date().toISOString(),
};

describe('Custom statuses on the Leads page', () => {
  it('shows the custom status on the pill, picks another one and filters by it from the menu', async () => {
    const fetchMock = fakeApi({
      routes: {
        'GET /api/v1/lead-statuses': () => json([payment, size]),
        'GET /api/v1/leads': () => json({ items: [anna], nextCursor: null }),
        'GET /api/v1/leads/counts': () =>
          json({
            byStatus: { new: 0, warm: 0, hot: 1, customer: 0, lost: 0, support: 0, spam: 0 },
            unassigned: 1,
            mine: 0,
            followUpsDue: 0,
            byCustomStatus: { 's-pay': 1 },
          }),
        'GET /api/v1/tags': () => json([]),
        'GET /api/v1/team/members': () => json([]),
        'PUT /api/v1/leads/l-anna/status': () => json({}),
      },
    });
    await renderApp('/leads');

    const pill = await screen.findByRole('button', {
      name: 'Status of Anna Bianchi: Payment pending (Hot). Change',
    });
    expect(pill).toHaveTextContent('Payment pending');
    expect(pill).toHaveAttribute('title', 'Hot');

    await userEvent.click(pill);
    const items = await screen.findAllByRole('menuitem');
    const names = items.map((item) => item.textContent);
    expect(names.indexOf('Size confirmed')).toBe(names.indexOf('Hot') + 2);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Size confirmed' }));
    await waitFor(() =>
      expect(callsTo(fetchMock, '/api/v1/leads/l-anna/status')[0]?.body).toEqual({
        status: 'hot',
        lostReason: null,
        customStatusId: 's-size',
      }),
    );

    const menu = screen.getByRole('navigation', { name: 'Lead views' });
    await userEvent.click(within(menu).getByRole('button', { name: /Payment pending/ }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls
          .map(([input]) => new URL(String(input), 'http://localhost'))
          .some(
            (url) => url.pathname === '/api/v1/leads' && url.searchParams.get('customStatus') === 's-pay',
          ),
      ).toBe(true),
    );
  });
});
