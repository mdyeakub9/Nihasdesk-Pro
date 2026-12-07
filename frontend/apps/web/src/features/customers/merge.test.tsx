import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo, fakeApi, json, problem, testSession } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';
import type { CustomerSummary, DuplicatePair } from './api';

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const customer = (
  patch: Partial<CustomerSummary> & Pick<CustomerSummary, 'id' | 'name'>,
): CustomerSummary => ({
  phone: null,
  email: null,
  language: 'it',
  leadStatus: 'customer',
  channels: ['messenger'],
  tags: [],
  ordersCount: 0,
  totalSpent: 0,
  currency: null,
  lastOrderAt: null,
  lastActivityAt: daysAgo(0.01),
  createdAt: daysAgo(60),
  ...patch,
});

const giulia = customer({
  id: 'c-giulia',
  name: 'Giulia Rossi',
  phone: '+39 333 000 1111',
  tags: [{ id: 't-vip', name: 'VIP' }],
  ordersCount: 3,
  totalSpent: 41200,
  currency: 'EUR',
  lastOrderAt: daysAgo(2),
});
const giuliaWa = customer({
  id: 'c-giulia-wa',
  name: 'Giulia R.',
  phone: '+39 333 000 1111',
  channels: ['whatsapp'],
  tags: [{ id: 't-bags', name: 'Bags' }],
  createdAt: daysAgo(1),
});
const sofia = customer({
  id: 'c-sofia',
  name: 'Sofia Conti',
  email: 'sofia.c@example.com',
  leadStatus: 'warm',
});
const sofiaToo = customer({
  id: 'c-sofia-2',
  name: 'Sofia C.',
  email: 'sofia.c@example.com',
  createdAt: daysAgo(3),
});

const pairs: DuplicatePair[] = [
  { keep: giulia, merge: giuliaWa, matches: ['phone'] },
  { keep: sofia, merge: sofiaToo, matches: ['email'] },
];

function fakeMergeApi(options: { role?: 'owner' | 'admin' | 'member'; mergeStatus?: number } = {}) {
  let items = [...pairs];
  return fakeApi({
    session: { ...testSession, role: options.role ?? 'owner' },
    routes: {
      'GET /api/v1/customers': () => json({ items: [giulia], nextCursor: null }),
      'GET /api/v1/customers/counts': () => json({ all: 4, customers: 1, repeat: 1 }),
      'GET /api/v1/customers/duplicates': () => json({ items }),
      'POST /api/v1/customers/duplicates/dismiss': (body) => {
        const ids = (body as { contactIds: string[] }).contactIds;
        items = items.filter((p) => !ids.includes(p.keep.id));
        return new Response(null, { status: 204 });
      },
      'POST /api/v1/customers/c-giulia/merge': () => {
        if (options.mergeStatus === 409) return problem(409, 'customer.merge_same_channel');
        items = items.filter((p) => p.keep.id !== 'c-giulia');
        return json({ ...giulia, channels: ['messenger', 'whatsapp'] });
      },
      'POST /api/v1/customers/c-giulia-wa/merge': () => json(giuliaWa),
      'GET /api/v1/tags': () => json([]),
    },
  });
}

const openDuplicates = async () => {
  const menu = await screen.findByRole('navigation', { name: 'Customer views' });
  await userEvent.click(await within(menu).findByRole('button', { name: /Possible duplicates\s*2/ }));
  expect(await screen.findByRole('heading', { name: 'Possible duplicates', level: 1 })).toBeInTheDocument();
};
const pairOf = (name: RegExp) => screen.findByRole('listitem', { name });

describe('Possible duplicates and merge', () => {
  it('lists pairs with what they share, and hides the list filters and export', async () => {
    fakeMergeApi();
    await renderApp('/customers');
    await openDuplicates();

    const pair = await pairOf(/Same phone: Giulia Rossi and Giulia R\./);
    expect(pair).toHaveTextContent('3 orders · €412.00');
    expect(pair).toHaveTextContent('No orders');
    expect(await pairOf(/Same email: Sofia Conti and Sofia C\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: 'Search customers' })).not.toBeInTheDocument();
  });

  it('marks a pair as different people', async () => {
    const fetchMock = fakeMergeApi();
    await renderApp('/customers');
    await openDuplicates();

    const pair = await pairOf(/Sofia Conti/);
    await userEvent.click(within(pair).getByRole('button', { name: 'Not the same person' }));

    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: /Sofia Conti/ })).not.toBeInTheDocument(),
    );
    expect(callsTo(fetchMock, '/api/v1/customers/duplicates/dismiss')[0]?.body).toEqual({
      contactIds: ['c-sofia', 'c-sofia-2'],
    });
  });

  it('merges into the suggested contact, with a preview of the result', async () => {
    const fetchMock = fakeMergeApi();
    await renderApp('/customers');
    await openDuplicates();

    await userEvent.click(within(await pairOf(/Giulia Rossi/)).getByRole('button', { name: 'Merge…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Merge two contacts' });
    expect(within(dialog).getByRole('radio', { name: /^Keep this one/ })).toBeChecked();
    const after = within(dialog).getByRole('region', { name: 'After the merge' });
    expect(after).toHaveTextContent('NameGiulia Rossi');
    expect(after).toHaveTextContent('Messenger, WhatsApp');
    expect(after).toHaveTextContent('3 · €412.00');
    expect(after).toHaveTextContent('VIP, Bags');
    expect(dialog).toHaveTextContent('Giulia R. is deleted once its data has moved.');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Merge contacts' }));

    expect(await screen.findByText('Merged into Giulia Rossi.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(fetchMock, '/api/v1/customers/c-giulia/merge')[0]?.body).toEqual({
      mergeId: 'c-giulia-wa',
    });
    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: /Giulia Rossi/ })).not.toBeInTheDocument(),
    );
  });

  it('lets the user keep the other contact instead', async () => {
    const fetchMock = fakeMergeApi();
    await renderApp('/customers');
    await openDuplicates();

    await userEvent.click(within(await pairOf(/Giulia Rossi/)).getByRole('button', { name: 'Merge…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Merge two contacts' });
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Move into the other one/ }));
    expect(within(dialog).getByRole('region', { name: 'After the merge' })).toHaveTextContent(
      'NameGiulia R.',
    );
    expect(dialog).toHaveTextContent('Giulia Rossi is deleted once its data has moved.');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Merge contacts' }));
    await waitFor(() =>
      expect(callsTo(fetchMock, '/api/v1/customers/c-giulia-wa/merge')[0]?.body).toEqual({
        mergeId: 'c-giulia',
      }),
    );
  });

  it('refuses two contacts on the same channel before asking the server', async () => {
    const fetchMock = fakeMergeApi();
    await renderApp('/customers');
    await openDuplicates();

    await userEvent.click(within(await pairOf(/Sofia Conti/)).getByRole('button', { name: 'Merge…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Merge two contacts' });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Both contacts have a Messenger chat.');
    expect(within(dialog).getByRole('button', { name: 'Merge contacts' })).toBeDisabled();
    expect(within(dialog).queryByRole('region', { name: 'After the merge' })).not.toBeInTheDocument();
    expect(callsTo(fetchMock, '/merge')).toHaveLength(0);
  });

  it('shows the same reason when the server refuses the merge', async () => {
    fakeMergeApi({ mergeStatus: 409 });
    await renderApp('/customers');
    await openDuplicates();

    await userEvent.click(within(await pairOf(/Giulia Rossi/)).getByRole('button', { name: 'Merge…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Merge two contacts' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Merge contacts' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('These can’t be merged.');
    expect(within(dialog).getByRole('button', { name: 'Merge contacts' })).toBeDisabled();
  });

  it('hides the duplicates from members and never asks for them', async () => {
    const fetchMock = fakeMergeApi({ role: 'member' });
    await renderApp('/customers');
    const menu = await screen.findByRole('navigation', { name: 'Customer views' });
    await within(menu).findByRole('button', { name: /Customers\s*1/ });

    expect(within(menu).queryByRole('button', { name: /Possible duplicates/ })).not.toBeInTheDocument();
    expect(callsTo(fetchMock, '/api/v1/customers/duplicates')).toHaveLength(0);
  });
});
