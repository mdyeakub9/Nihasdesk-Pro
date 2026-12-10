import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fakeApi, json, problem, testSession } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';
import { chooseOption } from '../../test/select';
import type { LeadDetail, LeadSummary } from '../leads/api';
import type { CustomerSummary } from './api';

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
  channels: ['messenger', 'whatsapp'],
  tags: [{ id: 't-vip', name: 'VIP' }],
  ordersCount: 3,
  totalSpent: 41200,
  currency: 'EUR',
  lastOrderAt: daysAgo(2),
});
const luca = customer({
  id: 'c-luca',
  name: 'Luca Bianchi',
  email: 'luca.b@example.com',
  channels: ['instagram'],
  ordersCount: 1,
  totalSpent: 4500,
  currency: 'EUR',
  lastOrderAt: daysAgo(30),
});
const sofia = customer({ id: 'c-sofia', name: 'Sofia Conti', leadStatus: 'warm' });

const leadOf = (c: CustomerSummary): LeadDetail => ({
  lead: {
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    status: c.leadStatus,
    lostReason: null,
    customStatusId: null,
    ownerId: null,
    sourceChannel: c.channels[0] ?? null,
    channels: c.channels,
    tags: c.tags,
    followUpAt: null,
    followUpNote: null,
    lastActivityAt: c.lastActivityAt,
    statusChangedAt: null,
    createdAt: c.createdAt,
  } satisfies LeadSummary,
  reason: 'order_confirmed',
  reasonProductId: null,
  reasonProductTitle: null,
  reasonOrderId: null,
  reasonAt: c.lastOrderAt,
  language: 'it',
  notes: 'Size M',
  interests: [],
  timeline: [],
});

function fakeCustomers(options: { role?: 'owner' | 'member'; truncated?: boolean } = {}) {
  return fakeApi({
    session: { ...testSession, role: options.role ?? 'owner' },
    routes: {
      'GET /api/v1/customers': (_body, url) => {
        const tab = url.searchParams.get('tab');
        const items = tab === 'all' ? [giulia, luca, sofia] : tab === 'repeat' ? [giulia] : [giulia, luca];
        return json({ items, nextCursor: null });
      },
      'GET /api/v1/customers/counts': () => json({ all: 3, customers: 2, repeat: 1 }),
      'GET /api/v1/customers/c-giulia': () => json(giulia),
      'GET /api/v1/customers/c-gone': () => problem(404, 'customer.not_found'),
      'GET /api/v1/leads/c-giulia': () => json(leadOf(giulia)),
      'GET /api/v1/leads/c-gone': () => problem(404, 'lead.not_found'),
      'GET /api/v1/tags': () => json([{ id: 't-vip', name: 'VIP', leads: 1 }]),
      'GET /api/v1/team/members': () => json([]),
      'GET /api/v1/conversations': () => json({ items: [], nextCursor: null }),
      'GET /api/v1/orders': () => json({ items: [], nextCursor: null }),
      'GET /api/v1/customers/export.csv': () =>
        new Response('Name\r\n', {
          headers: {
            'Content-Type': 'text/csv',
            ...(options.truncated ? { 'X-Export-Truncated': 'true' } : {}),
          },
        }),
    },
  });
}

const rowOf = async (name: string) =>
  (await screen.findByRole('button', { name })).closest('tr') as HTMLElement;
const lastCall = (fetchMock: ReturnType<typeof fakeApi>, path: string) =>
  fetchMock.mock.calls
    .map(([input]) => new URL(String(input), 'http://localhost'))
    .filter((url) => url.pathname === path)
    .at(-1);

describe('Customers', () => {
  it('opens on the customers tab with order totals, and counts each tab', async () => {
    const fetchMock = fakeCustomers();
    await renderApp('/customers');

    expect(await screen.findByRole('heading', { name: 'Customers', level: 1 })).toBeInTheDocument();
    const row = await rowOf('Giulia Rossi');
    expect(row).toHaveTextContent('+39 333 000 1111');
    expect(row).toHaveTextContent('3');
    expect(row).toHaveTextContent('€412.00');
    expect(row).toHaveTextContent('Customer');
    expect(row).toHaveTextContent('VIP');
    expect(await rowOf('Luca Bianchi')).toHaveTextContent('€45.00');
    expect(screen.queryByRole('button', { name: 'Sofia Conti' })).not.toBeInTheDocument();
    expect(screen.getByText('Showing 2 people')).toBeInTheDocument();

    const params = lastCall(fetchMock, '/api/v1/customers')?.searchParams;
    expect(params?.get('tab')).toBe('customers');
    expect(params?.get('sort')).toBe('last_order');
    expect(params?.has('tenantId')).toBe(false);

    const menu = await screen.findByRole('navigation', { name: 'Customer views' });
    expect(await within(menu).findByRole('button', { name: /Customers\s*2/ })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /Repeat buyers\s*1/ })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /All contacts\s*3/ })).toBeInTheDocument();
  });

  it('shows people without an order under all contacts, with a dash for what they spent', async () => {
    fakeCustomers();
    await renderApp('/customers');
    const menu = await screen.findByRole('navigation', { name: 'Customer views' });

    await userEvent.click(await within(menu).findByRole('button', { name: /All contacts/ }));

    expect(await screen.findByRole('heading', { name: 'All contacts', level: 1 })).toBeInTheDocument();
    const row = await rowOf('Sofia Conti');
    expect(row).toHaveTextContent('Warm');
    expect(row).toHaveTextContent('—');
  });

  it('filters by channel, tag and language, searches and sorts with allow-listed values', async () => {
    const fetchMock = fakeCustomers();
    await renderApp('/customers');
    const menu = await screen.findByRole('navigation', { name: 'Customer views' });
    await rowOf('Giulia Rossi');

    await userEvent.click(within(menu).getByRole('button', { name: 'WhatsApp' }));
    await waitFor(() =>
      expect(lastCall(fetchMock, '/api/v1/customers')?.searchParams.get('channel')).toBe('whatsapp'),
    );
    expect(screen.getByRole('heading', { name: 'Customers on WhatsApp', level: 1 })).toBeInTheDocument();

    await userEvent.click(await within(menu).findByRole('button', { name: 'VIP' }));
    await waitFor(() =>
      expect(lastCall(fetchMock, '/api/v1/customers')?.searchParams.get('tag')).toBe('t-vip'),
    );
    expect(lastCall(fetchMock, '/api/v1/customers')?.searchParams.get('tab')).toBe('customers');

    await chooseOption(screen.getByRole('combobox', { name: 'Language' }), 'Italian');
    await chooseOption(screen.getByRole('combobox', { name: 'Sort customers' }), 'Total spent');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search customers' }), 'giu');

    await waitFor(() => {
      const params = lastCall(fetchMock, '/api/v1/customers')?.searchParams;
      expect(params?.get('language')).toBe('it');
      expect(params?.get('sort')).toBe('total_spent');
      expect(params?.get('q')).toBe('giu');
    });
  });

  it('opens the profile with totals, contact, orders and a link to the lead', async () => {
    fakeCustomers();
    await renderApp('/customers');

    await userEvent.click(await screen.findByRole('button', { name: 'Giulia Rossi' }));

    const drawer = await screen.findByRole('dialog', { name: 'Giulia Rossi' });
    const totals = within(drawer).getByRole('region', { name: 'Order totals' });
    expect(totals).toHaveTextContent('Orders3');
    expect(totals).toHaveTextContent('Total spent€412.00');
    expect(totals).toHaveTextContent('Average order€137.33');
    expect(within(drawer).getByText('Size M')).toBeInTheDocument();
    expect(within(drawer).getByText('Totals count confirmed orders only.')).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Open lead' })).toHaveAttribute(
      'href',
      '/leads?lead=c-giulia',
    );

    await userEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says when the customer no longer exists', async () => {
    fakeCustomers();
    await renderApp('/customers?customer=c-gone');

    const drawer = await screen.findByRole('dialog');
    expect(await within(drawer).findByText('This customer no longer exists.')).toBeInTheDocument();
  });

  it('lets Owner and Admin export the filtered customers, and says when the file was cut', async () => {
    // jsdom has no object URLs; browsers do.
    URL.createObjectURL = vi.fn(() => 'blob:customers');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const fetchMock = fakeCustomers({ truncated: true });
    await renderApp('/customers');

    await userEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText(/Only the first 5,000 customers were exported./)).toHaveAttribute(
      'role',
      'status',
    );
    expect(lastCall(fetchMock, '/api/v1/customers/export.csv')?.searchParams.get('tab')).toBe('customers');
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('hides the export from members', async () => {
    fakeCustomers({ role: 'member' });
    await renderApp('/customers');
    await rowOf('Giulia Rossi');
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
  });
});
