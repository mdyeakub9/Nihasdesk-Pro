import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo, fakeApi, json, problem, testSession } from '../../test/fake-api';
import { fakeInboxApi, teamMembers } from '../../test/inbox-api';
import { renderApp } from '../../test/render-app';
import type { LeadDetail, LeadSummary } from './api';
import { fromLocalInput, quickTimes, toLocalInput } from './when';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const giulia: LeadSummary = {
  id: 'l-giulia',
  name: 'Giulia Rossi',
  phone: '+39 333 000 1111',
  email: null,
  status: 'hot',
  lostReason: null,
  customStatusId: null,
  ownerId: 'u-2',
  sourceChannel: 'messenger',
  channels: ['messenger'],
  tags: [{ id: 't-vip', name: 'VIP' }],
  followUpAt: minutesAgo(30),
  followUpNote: 'Send the tan photos',
  lastActivityAt: minutesAgo(2),
  statusChangedAt: minutesAgo(600),
  createdAt: minutesAgo(5000),
};

const detail = (lead: LeadSummary = giulia): LeadDetail => ({
  lead,
  reason: 'tapped_buy',
  reasonProductId: 'p-borsa',
  reasonProductTitle: 'Borsa Milano',
  reasonOrderId: null,
  reasonAt: minutesAgo(600),
  language: 'it',
  notes: 'Size M',
  interests: [
    {
      productId: 'p-borsa',
      title: 'Borsa Milano',
      lastAction: 'buy',
      wanted: true,
      taps: 3,
      lastAt: minutesAgo(600),
    },
  ],
  timeline: [
    {
      id: 'e-2',
      kind: 'owner_changed',
      from: '',
      to: 'u-2',
      reason: null,
      productId: null,
      productTitle: null,
      orderId: null,
      userId: 'u-1',
      at: minutesAgo(500),
    },
    {
      id: 'e-1',
      kind: 'status_changed',
      from: 'new',
      to: 'hot',
      reason: 'tapped_buy',
      productId: 'p-borsa',
      productTitle: 'Borsa Milano',
      orderId: null,
      userId: null,
      at: minutesAgo(600),
    },
  ],
});

function fakeLeadApi(options: { role?: 'owner' | 'member'; found?: boolean } = {}) {
  return fakeApi({
    session: { ...testSession, role: options.role ?? 'owner' },
    routes: {
      'GET /api/v1/leads': () => json({ items: [giulia], nextCursor: null }),
      'GET /api/v1/leads/counts': () =>
        json({
          byStatus: { new: 0, warm: 0, hot: 1, customer: 0, lost: 0, support: 0, spam: 0 },
          unassigned: 0,
          mine: 0,
          followUpsDue: 1,
        }),
      'GET /api/v1/leads/l-giulia': () =>
        options.found === false ? problem(404, 'lead.not_found') : json(detail()),
      'GET /api/v1/tags': () =>
        json([
          { id: 't-vip', name: 'VIP', leads: 1 },
          { id: 't-wholesale', name: 'Wholesale', leads: 0 },
        ]),
      'GET /api/v1/team/members': () => json(teamMembers),
      'GET /api/v1/conversations': () =>
        json({
          items: [
            {
              id: 'c-giulia',
              channel: 'messenger',
              preview: 'Send me the photos',
              lastMessageAt: minutesAgo(2),
            },
          ],
          nextCursor: null,
        }),
      'GET /api/v1/orders': () =>
        json({
          items: [
            {
              id: 'o-1',
              number: 1042,
              status: 'pending',
              source: 'ai',
              customerName: 'Giulia Rossi',
              total: 8900,
              currency: 'EUR',
              createdAt: minutesAgo(60),
              itemCount: 1,
            },
          ],
          nextCursor: null,
        }),
      'PUT /api/v1/leads/l-giulia/follow-up': () => json({}),
      'PUT /api/v1/leads/l-giulia/tags': () => json({}),
      'PUT /api/v1/contacts/l-giulia': () => json({}),
    },
  });
}

const drawer = () => screen.findByRole('dialog', { name: 'Giulia Rossi' });
const lastUrl = (fetchMock: ReturnType<typeof fakeApi>, path: string) =>
  fetchMock.mock.calls
    .map(([input]) => new URL(String(input), 'http://localhost'))
    .filter((url) => url.pathname === path)
    .at(-1);
const bodyOf = (fetchMock: ReturnType<typeof fakeApi>, path: string) =>
  callsTo(fetchMock, path)
    .filter((call) => call.body !== undefined)
    .at(-1)?.body;

describe('Lead drawer', () => {
  it('opens from the name and shows the reason, contact, interests, chats, orders and timeline', async () => {
    const fetchMock = fakeLeadApi();
    await renderApp('/leads');
    await userEvent.click(await screen.findByRole('button', { name: 'Giulia Rossi' }));

    const panel = await drawer();
    expect(panel).toHaveTextContent('Tapped “Lo voglio” on Borsa Milano');
    expect(panel).toHaveTextContent('Size M');
    expect(panel).toHaveTextContent('Italian');
    expect(await within(panel).findByRole('link', { name: /Send me the photos/ })).toHaveAttribute(
      'href',
      '/inbox/c-giulia',
    );
    expect(await within(panel).findByRole('link', { name: /#1042/ })).toHaveAttribute('href', '/orders/o-1');
    expect(lastUrl(fetchMock, '/api/v1/orders')?.searchParams.get('contactId')).toBe('l-giulia');
    expect(panel).toHaveTextContent('Status New → Hot · tapped “Lo voglio” on Borsa Milano');
    expect(panel).toHaveTextContent('Automatic');
    expect(await within(panel).findByText('Owner set to Luca Neri')).toBeInTheDocument();
    expect(
      within(panel).getByRole('button', { name: /Owner of Giulia Rossi: Luca Neri/ }),
    ).toBeInTheDocument();

    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('saves a follow-up from a quick time with a note, and clears it', async () => {
    const fetchMock = fakeLeadApi();
    await renderApp('/leads?lead=l-giulia');
    const panel = await drawer();
    expect(panel).toHaveTextContent(/Overdue · /);

    await userEvent.click(within(panel).getByRole('button', { name: 'Tomorrow 9:00' }));
    const note = within(panel).getByLabelText('Note');
    await userEvent.clear(note);
    await userEvent.type(note, 'Call her');
    await userEvent.click(within(panel).getByRole('button', { name: 'Save follow-up' }));
    const tomorrow = quickTimes()
      .find((quick) => quick.key === 'tomorrow')
      ?.at.toISOString();
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/api/v1/leads/l-giulia/follow-up')).toEqual({
        at: tomorrow,
        note: 'Call her',
      }),
    );

    await userEvent.click(within(panel).getByRole('button', { name: 'Clear' }));
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/api/v1/leads/l-giulia/follow-up')).toEqual({ at: null, note: null }),
    );
  });

  it('removes a tag and adds another', async () => {
    const fetchMock = fakeLeadApi();
    await renderApp('/leads?lead=l-giulia');
    const panel = await drawer();

    await userEvent.click(within(panel).getByRole('button', { name: 'Remove tag VIP' }));
    await waitFor(() => expect(bodyOf(fetchMock, '/api/v1/leads/l-giulia/tags')).toEqual({ tagIds: [] }));

    await userEvent.click(within(panel).getByRole('button', { name: 'Add tag' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Wholesale' }));
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/api/v1/leads/l-giulia/tags')).toEqual({ tagIds: ['t-vip', 't-wholesale'] }),
    );
  });

  it('edits the contact facts', async () => {
    const fetchMock = fakeLeadApi();
    await renderApp('/leads?lead=l-giulia');
    const panel = await drawer();

    await userEvent.click(within(panel).getByRole('button', { name: 'Edit' }));
    const email = within(panel).getByLabelText('Email');
    await userEvent.type(email, 'giulia@example.com');
    await userEvent.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodyOf(fetchMock, '/api/v1/contacts/l-giulia')).toEqual({
        name: 'Giulia Rossi',
        phone: '+39 333 000 1111',
        email: 'giulia@example.com',
        language: 'it',
        notes: 'Size M',
      }),
    );
  });

  it('says so when the lead does not exist', async () => {
    fakeLeadApi({ found: false });
    await renderApp('/leads?lead=l-giulia');
    expect(
      await screen.findByRole('dialog', { name: 'This lead doesn’t exist any more.' }),
    ).toBeInTheDocument();
  });
});

describe('Follow-ups today on Home', () => {
  it('lists every lead’s follow-ups for owners and links to the drawer', async () => {
    const fetchMock = fakeLeadApi();
    await renderApp('/');
    const card = await screen.findByRole('region', { name: 'Follow-ups today' });
    const link = await within(card).findByRole('link', { name: /Giulia Rossi/ });
    expect(link).toHaveAttribute('href', '/leads?lead=l-giulia');
    expect(link).toHaveTextContent(/Overdue · /);
    expect(link).toHaveTextContent('Send the tan photos');
    const urls = fetchMock.mock.calls
      .map(([input]) => new URL(String(input), 'http://localhost'))
      .filter((url) => url.pathname === '/api/v1/leads' && url.searchParams.has('followUpBefore'));
    expect(urls.map((url) => url.searchParams.get('owner'))).toEqual([null]);
  });

  it('shows members their own and unowned follow-ups', async () => {
    const fetchMock = fakeLeadApi({ role: 'member' });
    await renderApp('/');
    await screen.findByRole('region', { name: 'Follow-ups today' });
    await waitFor(() => {
      const owners = fetchMock.mock.calls
        .map(([input]) => new URL(String(input), 'http://localhost'))
        .filter((url) => url.pathname === '/api/v1/leads' && url.searchParams.has('followUpBefore'))
        .map((url) => url.searchParams.get('owner'));
      expect(owners.sort()).toEqual(['me', 'unassigned']);
    });
  });
});

describe('Lead in the customer panel', () => {
  it('shows the owner, follow-up and tags with a link to the lead', async () => {
    fakeInboxApi({
      routes: { 'GET /api/v1/leads/k-c-giulia': () => json(detail({ ...giulia, id: 'k-c-giulia' })) },
    });
    await renderApp('/inbox/c-giulia');
    const panel = await screen.findByRole('complementary', { name: 'Customer details' });
    expect(await within(panel).findByRole('link', { name: 'Open lead' })).toHaveAttribute(
      'href',
      '/leads?lead=k-c-giulia',
    );
    expect(panel).toHaveTextContent('Luca Neri');
    expect(panel).toHaveTextContent('Send the tan photos');
    expect(panel).toHaveTextContent('VIP');
  });

  it('puts a tag on the customer right from the inbox (Issue 185)', async () => {
    const { fetchMock } = fakeInboxApi({
      routes: {
        'GET /api/v1/leads/k-c-giulia': () => json(detail({ ...giulia, id: 'k-c-giulia' })),
        'GET /api/v1/tags': () =>
          json([
            { id: 't-vip', name: 'VIP', leads: 1 },
            { id: 't-wholesale', name: 'Wholesale', leads: 0 },
          ]),
        'PUT /api/v1/leads/k-c-giulia/tags': () => json({}),
      },
    });
    await renderApp('/inbox/c-giulia');
    const panel = await screen.findByRole('complementary', { name: 'Customer details' });
    await userEvent.click(await within(panel).findByRole('button', { name: 'Add tag' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Wholesale' }));
    await waitFor(() =>
      expect(callsTo(fetchMock, '/api/v1/leads/k-c-giulia/tags')[0]?.body).toEqual({
        tagIds: ['t-vip', 't-wholesale'],
      }),
    );
  });
});

describe('follow-up times', () => {
  it('offers this evening only before 17:00 and next week on a Monday', () => {
    const morning = new Date(2026, 11, 9, 10, 0); // Wednesday
    const keys = quickTimes(morning).map((quick) => quick.key);
    expect(keys).toEqual(['evening', 'tomorrow', 'inThreeDays', 'nextWeek']);
    const nextWeek = quickTimes(morning).find((quick) => quick.key === 'nextWeek')?.at;
    expect([nextWeek?.getDay(), nextWeek?.getDate(), nextWeek?.getHours()]).toEqual([1, 14, 9]);
    expect(quickTimes(new Date(2026, 11, 9, 18, 0)).map((quick) => quick.key)).not.toContain('evening');
  });

  it('turns datetime-local values into ISO times and back', () => {
    const at = new Date(2026, 11, 6, 15, 30);
    expect(toLocalInput(at)).toBe('2026-12-06T15:30');
    expect(fromLocalInput('2026-12-06T15:30')).toBe(at.toISOString());
    expect(fromLocalInput('')).toBeNull();
  });
});
