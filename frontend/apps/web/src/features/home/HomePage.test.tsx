import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { callsTo, json, testSession } from '../../test/fake-api';
import { fakeInboxApi } from '../../test/inbox-api';
import { renderApp } from '../../test/render-app';
import type { OrderSummary } from '../orders/api';
import type { Role } from '../session/types';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const request: OrderSummary = {
  id: 'o-1',
  number: 1001,
  status: 'pending',
  source: 'ai',
  customerName: 'Giulia Rossi',
  total: 18500,
  currency: 'EUR',
  createdAt: minutesAgo(5),
  itemCount: 2,
};

const confirmed: OrderSummary = {
  ...request,
  id: 'o-0',
  number: 1000,
  status: 'confirmed',
  source: 'team',
  customerName: 'Marco Romano',
  total: 4200,
  createdAt: minutesAgo(90),
};

const messengerPage = {
  id: 'ch-1',
  kind: 'messenger',
  name: 'Bottega Verde',
  externalAccountId: '1001',
  connectedAt: '2026-10-28T10:00:00Z',
};

/** The seeded inbox (Sofia waits for the team, Giulia is hot) plus one order request and one confirmed order. */
function homeApi(role: Role = 'owner') {
  return fakeInboxApi({
    session: { ...testSession, role },
    routes: {
      'GET /api/v1/orders': (_body, url) => {
        const status = url.searchParams.get('status');
        const all = [request, confirmed];
        return json({ items: status ? all.filter((o) => o.status === status) : all, nextCursor: null });
      },
      'GET /api/v1/orders/counts': () => json({ pending: 1, confirmed: 1, rejected: 0 }),
      'GET /api/v1/channels': () => json([messengerPage]),
    },
  }).fetchMock;
}

describe('Home', () => {
  it('greets the signed-in person by first name', async () => {
    homeApi();
    await renderApp('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), Md$/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New order' })).toBeInTheDocument();
  });

  it('sums up under the greeting what waits for the team and what the AI handles', async () => {
    homeApi();
    await renderApp('/');

    // Sofia waits for the team and one order request waits; the AI handles the other five chats.
    expect(
      await screen.findByText(
        '1 chat waits for the team and 1 order needs approval. The AI is handling 5 chats.',
      ),
    ).toBeInTheDocument();
  });

  it('says all is caught up when nothing waits', async () => {
    fakeInboxApi({
      conversations: [],
      routes: {
        'GET /api/v1/orders': () => json({ items: [], nextCursor: null }),
        'GET /api/v1/orders/counts': () => json({ pending: 0, confirmed: 0, rejected: 0 }),
        'GET /api/v1/channels': () => json([]),
      },
    });
    await renderApp('/');

    expect(await screen.findByText('All caught up: nothing waits for the team.')).toBeInTheDocument();
    const needs = screen.getByRole('region', { name: 'Needs you' });
    expect(await within(needs).findByText('All caught up')).toBeInTheDocument();
    expect(within(needs).getByText('Nothing needs you right now.')).toBeInTheDocument();
  });

  it('lists handoffs and order requests under "Needs you", newest first', async () => {
    homeApi();
    await renderApp('/');

    const needs = await screen.findByRole('region', { name: 'Needs you' });
    expect(await within(needs).findByText('2 things wait for the team')).toBeInTheDocument();
    expect(within(needs).getByRole('link', { name: 'Open inbox' })).toHaveAttribute('href', '/inbox');
    const links = within(within(needs).getByRole('list')).getAllByRole('link');
    expect(links).toHaveLength(2);

    expect(links[0]).toHaveAttribute('href', '/orders/o-1');
    expect(links[0]).toHaveTextContent('Order request');
    expect(links[0]).toHaveTextContent('Giulia Rossi · #1001');
    expect(links[0]).toHaveTextContent('Created by the AI from the chat · a person approves it');
    expect(links[0]).toHaveTextContent('Review');

    expect(links[1]).toHaveAttribute('href', '/inbox/c-sofia');
    expect(links[1]).toHaveTextContent('Handoff');
    expect(links[1]).toHaveTextContent('Sofia Conti');
    expect(links[1]).toHaveTextContent('Messenger · Can I change my delivery address?');
    expect(links[1]).toHaveTextContent('Open');
  });

  it("shows today's numbers from the inbox and the orders", async () => {
    homeApi();
    await renderApp('/');

    const today = await screen.findByRole('region', { name: 'Today' });
    // The label is a link that covers its tile; the tile holds the number and the note.
    const tile = (label: string) => within(today).getByText(label).closest('div') as HTMLElement;
    // Six open chats (Anna is done); Sofia waits for the team, so the AI handles five.
    expect(await within(tile('Open conversations')).findByText('6')).toBeInTheDocument();
    expect(tile('Open conversations')).toHaveTextContent('1 waiting for the team');
    expect(within(tile('The AI is handling')).getByText('5')).toBeInTheDocument();
    expect(await within(tile('Order requests')).findByText('1')).toBeInTheDocument();
    expect(within(tile('Hot leads')).getByText('1')).toBeInTheDocument();
    expect(within(today).getByRole('link', { name: 'Order requests' })).toHaveAttribute('href', '/orders');
    expect(within(today).getByRole('link', { name: 'Open conversations' })).toHaveAttribute('href', '/inbox');
  });

  it('shows the newest orders in any status', async () => {
    homeApi();
    await renderApp('/');

    const table = await screen.findByRole('table', { name: 'Recent orders' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    const [newest, older] = rows as [HTMLElement, HTMLElement];
    expect(within(newest).getByRole('link', { name: '#1001' })).toHaveAttribute('href', '/orders/o-1');
    expect(newest).toHaveTextContent('Giulia Rossi');
    expect(newest).toHaveTextContent('Pending approval');
    // The AI created Giulia's order from the chat; the team created Marco's.
    expect(within(newest).getByText('AI')).toBeInTheDocument();
    expect(older).toHaveTextContent('Marco Romano');
    expect(older).toHaveTextContent('Confirmed');
    expect(within(older).queryByText('AI')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/orders');
  });

  it('shows owners which channels are connected', async () => {
    homeApi('owner');
    await renderApp('/');

    const channels = await screen.findByRole('region', { name: 'Channels' });
    const [messenger, instagram] = (await within(channels).findAllByRole('listitem')) as [
      HTMLElement,
      HTMLElement,
    ];
    expect(within(messenger).getByText('Connected')).toBeInTheDocument();
    expect(messenger).toHaveTextContent('Messenger');
    expect(messenger).toHaveTextContent('Bottega Verde');
    expect(instagram).toHaveTextContent('Instagram');
    expect(instagram).toHaveTextContent('Coming soon');
    expect(within(channels).getByRole('link', { name: 'Manage channels' })).toHaveAttribute(
      'href',
      '/settings/channels',
    );
  });

  it('leaves the Channels card out for members', async () => {
    const fetchMock = homeApi('member');
    await renderApp('/');

    expect(await screen.findByRole('table', { name: 'Recent orders' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Channels' })).not.toBeInTheDocument();
    expect(callsTo(fetchMock, '/api/v1/channels')).toHaveLength(0);
  });
});
