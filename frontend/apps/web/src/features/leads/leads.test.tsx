import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { callsTo, fakeApi, json, testSession } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';
import type { LeadSummary } from './api';
import { followUpText } from './when';

const lead = (patch: Partial<LeadSummary> & Pick<LeadSummary, 'id' | 'name'>): LeadSummary => ({
  phone: null,
  email: null,
  status: 'new',
  lostReason: null,
  customStatusId: null,
  ownerId: null,
  sourceChannel: 'messenger',
  channels: ['messenger'],
  tags: [],
  followUpAt: null,
  followUpNote: null,
  lastActivityAt: new Date(Date.now() - 2 * 60_000).toISOString(),
  statusChangedAt: null,
  createdAt: new Date(Date.now() - 86_400_000).toISOString(),
  ...patch,
});

const giulia = lead({
  id: 'l-giulia',
  name: 'Giulia Rossi',
  phone: '+39 333 000 1111',
  status: 'hot',
  ownerId: 'u-1',
  tags: [{ id: 't-vip', name: 'VIP' }],
  followUpAt: new Date(Date.now() - 60 * 60_000).toISOString(),
  followUpNote: 'Send the tan photos',
});
const marco = lead({
  id: 'l-marco',
  name: 'Marco Romano',
  channels: ['whatsapp'],
  sourceChannel: 'whatsapp',
});

const members = [
  {
    userId: 'u-1',
    name: 'Md Yeakub',
    email: 'owner@example.com',
    role: 'owner',
    joinedAt: '2026-10-01T00:00:00Z',
  },
  {
    userId: 'u-2',
    name: 'Sara Neri',
    email: 'sara@example.com',
    role: 'member',
    joinedAt: '2026-10-02T00:00:00Z',
  },
];

function fakeLeads(options: { role?: 'owner' | 'member'; truncated?: boolean } = {}) {
  return fakeApi({
    session: { ...testSession, role: options.role ?? 'owner' },
    routes: {
      'GET /api/v1/leads': (_body, url) => {
        const status = url.searchParams.get('status');
        const items = [giulia, marco].filter((l) => !status || status.split(',').includes(l.status));
        return json({ items, nextCursor: null });
      },
      'GET /api/v1/leads/counts': () =>
        json({
          byStatus: { new: 1, warm: 0, hot: 1, customer: 0, lost: 0, support: 0, spam: 0 },
          unassigned: 1,
          mine: 1,
          followUpsDue: 1,
        }),
      'GET /api/v1/tags': () => json([{ id: 't-vip', name: 'VIP', leads: 1 }]),
      'GET /api/v1/team/members': () => json(members),
      'PUT /api/v1/leads/l-marco/status': () => json({}),
      'PUT /api/v1/leads/l-marco/owner': () => json({}),
      'POST /api/v1/leads/bulk': () => json({ found: 2, changed: 2 }),
      'POST /api/v1/tags': (body) =>
        json({ id: 't-new', name: (body as { name: string }).name, leads: 0 }, 201),
      'GET /api/v1/conversations': () => json({ items: [{ id: 'c-marco' }], nextCursor: null }),
      'GET /api/v1/leads/l-marco': () =>
        json({
          lead: marco,
          reason: null,
          reasonProductId: null,
          reasonProductTitle: null,
          reasonOrderId: null,
          reasonAt: null,
          language: null,
          notes: null,
          interests: [],
          timeline: [],
        }),
      'GET /api/v1/leads/export.csv': () =>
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

describe('Leads', () => {
  it('lists leads with status, owner, tags and follow-up, and counts each view and status', async () => {
    fakeLeads();
    await renderApp('/leads');

    expect(await screen.findByRole('heading', { name: 'All leads', level: 1 })).toBeInTheDocument();
    const row = await rowOf('Giulia Rossi');
    expect(row).toHaveTextContent('+39 333 000 1111');
    expect(within(row).getByRole('button', { name: /Status of Giulia Rossi: Hot/ })).toBeInTheDocument();
    expect(
      within(row).getByRole('button', { name: /Owner of Giulia Rossi: Md Yeakub \(you\)/ }),
    ).toBeInTheDocument();
    expect(row).toHaveTextContent('VIP');
    expect(row).toHaveTextContent(/Overdue · /);
    expect(row).toHaveTextContent('Send the tan photos');
    expect(
      within(await rowOf('Marco Romano')).getByRole('button', { name: /Owner of Marco Romano: Unassigned/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Showing 2 leads')).toBeInTheDocument();

    const menu = screen.getByRole('navigation', { name: 'Lead views' });
    expect(await within(menu).findByRole('button', { name: /All leads\s*2/ })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /Follow-up today\s*1/ })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /VIP\s*1/ })).toBeInTheDocument();
  });

  it('filters by the menu, search and channel through the server', async () => {
    const fetchMock = fakeLeads();
    await renderApp('/leads');
    const menu = await screen.findByRole('navigation', { name: 'Lead views' });

    await userEvent.click(within(menu).getByRole('button', { name: /^Hot/ }));
    expect(await screen.findByRole('heading', { name: 'Hot leads', level: 1 })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Marco Romano' })).not.toBeInTheDocument(),
    );
    expect(lastCall(fetchMock, '/api/v1/leads')?.searchParams.get('status')).toBe('hot');

    await userEvent.click(within(menu).getByRole('button', { name: /^Unassigned/ }));
    let url = lastCall(fetchMock, '/api/v1/leads');
    expect(url?.searchParams.get('owner')).toBe('unassigned');
    expect(url?.searchParams.get('status')).toBe('new,warm,hot');

    await userEvent.click(within(menu).getByRole('button', { name: /^Follow-up today/ }));
    url = lastCall(fetchMock, '/api/v1/leads');
    expect(url?.searchParams.get('followUpBefore')).toBeTruthy();
    expect(url?.searchParams.get('sort')).toBe('follow_up');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search leads' }), 'rossi');
    await waitFor(() => expect(lastCall(fetchMock, '/api/v1/leads')?.searchParams.get('q')).toBe('rossi'));
  });

  it('changes a status with a lost reason and the owner from the row', async () => {
    const fetchMock = fakeLeads();
    await renderApp('/leads');
    const row = await rowOf('Marco Romano');

    await userEvent.click(within(row).getByRole('button', { name: /Status of Marco Romano/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Price' }));
    await waitFor(() =>
      expect(callsTo(fetchMock, '/api/v1/leads/l-marco/status').at(-1)?.body).toEqual({
        status: 'lost',
        lostReason: 'price',
      }),
    );

    await userEvent.click(within(row).getByRole('button', { name: /Owner of Marco Romano/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sara Neri' }));
    await waitFor(() =>
      expect(callsTo(fetchMock, '/api/v1/leads/l-marco/owner').at(-1)?.body).toEqual({ userId: 'u-2' }),
    );
  });

  it('changes the chosen leads at once from the bulk bar, including a new tag', async () => {
    const fetchMock = fakeLeads();
    await renderApp('/leads');
    await rowOf('Giulia Rossi');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all leads on screen' }));
    const bar = await screen.findByRole('toolbar', { name: 'Change the selected leads' });
    expect(bar).toHaveTextContent('2 selected');

    await userEvent.click(within(bar).getByRole('button', { name: 'Status' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Warm' }));
    await waitFor(() =>
      expect(callsTo(fetchMock, '/api/v1/leads/bulk').at(-1)?.body).toEqual({
        contactIds: ['l-giulia', 'l-marco'],
        action: 'status',
        status: 'warm',
        lostReason: null,
      }),
    );
    // Done: the selection clears and the bar goes away.
    await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Marco Romano' }));
    const again = await screen.findByRole('toolbar', { name: 'Change the selected leads' });
    await userEvent.click(within(again).getByRole('button', { name: 'Add tag' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'New tag' }));
    const dialog = await screen.findByRole('dialog', { name: 'New tag' });
    await userEvent.type(within(dialog).getByLabelText('Tag name'), 'Wholesale');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create tag' }));
    await waitFor(() =>
      expect(
        callsTo(fetchMock, '/api/v1/tags')
          .filter((call) => call.body)
          .at(-1)?.body,
      ).toEqual({
        name: 'Wholesale',
      }),
    );
    await waitFor(() =>
      expect(callsTo(fetchMock, '/api/v1/leads/bulk').at(-1)?.body).toEqual({
        contactIds: ['l-marco'],
        action: 'add_tag',
        tagId: 't-new',
      }),
    );
  });

  it('lets Owner and Admin export the filtered leads, and says when the file was cut', async () => {
    // jsdom has no object URLs; browsers do.
    URL.createObjectURL = vi.fn(() => 'blob:leads');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const fetchMock = fakeLeads({ truncated: true });
    await renderApp('/leads');

    await userEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText(/Only the first 5,000 leads were exported./)).toHaveAttribute(
      'role',
      'status',
    );
    expect(lastCall(fetchMock, '/api/v1/leads/export.csv')).toBeDefined();
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('hides the export from members', async () => {
    fakeLeads({ role: 'member' });
    await renderApp('/leads');
    await rowOf('Giulia Rossi');
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
  });

  it('opens the newest conversation of a lead from the drawer', async () => {
    const fetchMock = fakeLeads();
    await renderApp('/leads');
    await userEvent.click(await screen.findByRole('button', { name: 'Marco Romano' }));
    const drawer = await screen.findByRole('dialog', { name: 'Marco Romano' });
    await userEvent.click(within(drawer).getByRole('button', { name: 'Open chat' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const newest = fetchMock.mock.calls
      .map(([input]) => new URL(String(input), 'http://localhost'))
      .find((url) => url.pathname === '/api/v1/conversations' && url.searchParams.get('limit') === '1');
    expect(newest?.searchParams.get('contactId')).toBe('l-marco');
  });
});

describe('followUpText', () => {
  const t = ((key: string, values: Record<string, string>) =>
    `${key}|${Object.values(values).join('|')}`) as never;
  const now = new Date(2026, 11, 6, 12, 0);

  it('says today, tomorrow, a date, and marks overdue ones', () => {
    expect(followUpText(new Date(2026, 11, 6, 15, 0).toISOString(), 'en', t, now)).toMatch(
      /^leads.when.today/,
    );
    expect(followUpText(new Date(2026, 11, 7, 10, 0).toISOString(), 'en', t, now)).toMatch(
      /^leads.when.tomorrow/,
    );
    expect(followUpText(new Date(2026, 11, 9, 9, 0).toISOString(), 'en', t, now)).toMatch(/^leads.when.date/);
    expect(followUpText(new Date(2026, 11, 6, 9, 0).toISOString(), 'en', t, now)).toMatch(
      /^leads.when.overdue/,
    );
  });
});
