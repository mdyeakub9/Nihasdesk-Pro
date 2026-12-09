import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo, problem } from '../../test/fake-api';
import {
  customerMessage,
  fakeInboxApi,
  seedConversations,
  type FakeConversation,
} from '../../test/inbox-api';
import { renderApp } from '../../test/render-app';
import { hub } from '../../test/signalr-mock';
import { useUiStore } from '../../stores/ui-store';
import { chooseOption } from '../../test/select';

const conversationList = () => screen.findByRole('list', { name: 'Conversations' });
const names = (list: HTMLElement) =>
  within(list)
    .queryAllByRole('link')
    .map((link) => link.querySelector('.truncate')?.textContent);
const waitForRows = (list: HTMLElement) => within(list).findAllByRole('link');
const messages = () => screen.findByRole('list', { name: 'Messages' });
const giulia = (list: FakeConversation[]) => {
  const found = list.find((c) => c.id === 'c-giulia');
  if (!found) throw new Error('Seed has no c-giulia.');
  return found;
};

describe('Inbox', () => {
  it('lists open conversations from the API, newest first, with a name for unknown customers', async () => {
    fakeInboxApi();
    await renderApp('/inbox');

    const list = await conversationList();
    await waitForRows(list);
    expect(names(list)).toEqual([
      'Giulia Rossi',
      'Luca Bianchi',
      'Sofia Conti',
      'Marco Romano',
      'Elena Ricci',
      'Unknown customer',
    ]);
    expect(screen.getByRole('heading', { name: 'No conversation selected' })).toBeInTheDocument();
  });

  it('filters by view, channel and search from the inbox menu', async () => {
    fakeInboxApi();
    await renderApp('/inbox');
    const list = await conversationList();
    await waitForRows(list);
    const menu = screen.getByRole('navigation', { name: 'Inbox views' });

    expect(within(menu).getByRole('button', { name: /^All open/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(menu).getByRole('button', { name: /^Waiting for team/ }));
    expect(names(list)).toEqual(['Sofia Conti']);

    await userEvent.click(within(menu).getByRole('button', { name: /^Assigned to me/ }));
    expect(names(list)).toEqual(['Giulia Rossi']);

    await userEvent.click(within(menu).getByRole('button', { name: /^Unassigned\s*5/ }));
    expect(names(list)).not.toContain('Giulia Rossi');

    await userEvent.click(within(menu).getByRole('button', { name: /^Handled by AI\s*5/ }));
    expect(names(list)).not.toContain('Sofia Conti');

    await userEvent.click(within(menu).getByRole('button', { name: /^Done\s*\d/ }));
    expect(names(list)).toEqual(['Anna Verdi']);

    await userEvent.click(within(menu).getByRole('button', { name: /^All open/ }));
    await userEvent.click(within(menu).getByRole('button', { name: /^WhatsApp\s*1/ }));
    expect(names(list)).toEqual(['Elena Ricci']);

    await userEvent.click(within(menu).getByRole('button', { name: /^All channels/ }));
    await userEvent.type(screen.getByRole('searchbox'), 'milano');
    expect(names(list)).toEqual(['Marco Romano']);
  });

  it('offers the same view and channel as selects on small screens', async () => {
    fakeInboxApi();
    await renderApp('/inbox');
    const list = await conversationList();
    await waitForRows(list);

    await chooseOption(screen.getByRole('combobox', { name: 'View' }), 'Waiting for team');
    expect(names(list)).toEqual(['Sofia Conti']);
    await chooseOption(screen.getByRole('combobox', { name: 'View' }), 'All open');
    await chooseOption(screen.getByRole('combobox', { name: 'Channel' }), 'WhatsApp');
    expect(names(list)).toEqual(['Elena Ricci']);
    // The menu and the selects share one state.
    expect(screen.getByRole('button', { name: /^WhatsApp/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens a conversation with its messages and marks it read', async () => {
    const { fetchMock } = fakeInboxApi();
    await renderApp('/inbox/c-sofia');

    expect(await screen.findByRole('heading', { name: 'Sofia Conti', level: 2 })).toBeInTheDocument();
    expect(within(await messages()).getByText('Can I change my delivery address?')).toBeInTheDocument();
    await waitFor(() => expect(callsTo(fetchMock, '/api/v1/conversations/c-sofia/read')).toHaveLength(1));
  });

  it('shows customer details and does not mark read conversations again', async () => {
    const { fetchMock } = fakeInboxApi();
    await renderApp('/inbox/c-giulia');
    const details = await screen.findByRole('complementary', { name: 'Customer details' });
    expect(within(details).getByText('giulia.rossi@example.com')).toBeInTheDocument();
    expect(within(details).getByText('Hot lead')).toBeInTheDocument();
    // Already read: no second call.
    expect(callsTo(fetchMock, '/api/v1/conversations/c-giulia/read')).toHaveLength(0);
  });

  it('shows who the customer is in Details: the language by name, the phone, and no product taps yet', async () => {
    fakeInboxApi();
    await renderApp('/inbox/c-giulia');

    const details = await screen.findByRole('complementary', { name: 'Customer details' });
    expect(within(details).getByText('Speaks Italian')).toBeInTheDocument();
    expect(within(details).getByText('Phone').nextElementSibling).toHaveTextContent('+39 333 000 1111');
    expect(within(details).getByText('No product taps yet.')).toBeInTheDocument();
  });

  it('shows why the lead is hot and the products of interest', async () => {
    const conversations = seedConversations();
    giulia(conversations).lead = {
      reason: 'tapped_buy',
      reasonProductId: 'p-borsa',
      reasonProductTitle: 'Borsa Milano',
      reasonAt: '2026-11-09T19:14:00Z',
      interests: [
        {
          productId: 'p-borsa',
          title: 'Borsa Milano',
          lastAction: 'buy',
          wanted: true,
          taps: 2,
          lastAt: '2026-11-09T19:14:00Z',
        },
        {
          productId: 'p-zaino',
          title: 'Zaino Roma',
          lastAction: 'similar',
          wanted: false,
          taps: 1,
          lastAt: '2026-11-09T19:10:00Z',
        },
      ],
    };
    fakeInboxApi({ conversations });
    await renderApp('/inbox/c-giulia');

    const details = await screen.findByRole('complementary', { name: 'Customer details' });
    expect(
      await within(details).findByText(/Tapped “Lo voglio” on Borsa Milano, November 9/),
    ).toBeInTheDocument();
    const interests = within(details).getByRole('list', { name: 'Products of interest' });
    const rows = within(interests).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(['Borsa MilanoWants it2 taps', 'Zaino Roma1 tap']);
  });

  it('explains the lead status when the team set it and nothing was tapped', async () => {
    fakeInboxApi();
    await renderApp('/inbox/c-luca');

    const details = await screen.findByRole('complementary', { name: 'Customer details' });
    expect(
      await within(details).findByText('Classified by the AI; your team can change it.'),
    ).toBeInTheDocument();
    expect(within(details).queryByRole('list', { name: 'Products of interest' })).not.toBeInTheDocument();
  });

  it('takes over and returns the conversation to the AI, without the old text under the composer', async () => {
    const { fetchMock } = fakeInboxApi();
    await renderApp('/inbox/c-giulia');

    expect(await screen.findByText(/AI answering/)).toBeInTheDocument();
    expect(screen.queryByText(/AI is answering this customer\. Sending/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send & take over' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Take over' }));
    expect(await screen.findByText(/Team answering/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Return to AI' }));
    expect(await screen.findByText(/AI answering/)).toBeInTheDocument();
    expect(
      callsTo(fetchMock, '/api/v1/conversations/c-giulia')
        .map((c) => c.body)
        .filter(Boolean),
    ).toEqual([{ responder: 'human' }, { responder: 'ai' }]);
  });

  it('turning AI assistance off hands the conversation to the team', async () => {
    const { fetchMock } = fakeInboxApi();
    await renderApp('/inbox/c-giulia');

    await userEvent.click(await screen.findByRole('switch', { name: 'AI assistance' }));

    expect(await screen.findByText(/Team answering/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Return to AI' })).toBeDisabled();
    expect(
      callsTo(fetchMock, '/api/v1/conversations/c-giulia')
        .map((c) => c.body)
        .filter(Boolean),
    ).toEqual([{ aiEnabled: false, responder: 'human' }]);
  });

  it('tells customer, AI agent and team apart by label and badge; AI handoff notes are team-only event lines', async () => {
    const conversations = seedConversations();
    const base = customerMessage('Quanto costa la spedizione?', 1);
    giulia(conversations).messages.push(
      base,
      { ...base, id: 'm-ai', author: 'ai', text: 'Ciao Giulia! Sì, è disponibile.', delivery: 'sent' },
      {
        ...base,
        id: 'm-handoff',
        author: 'ai',
        internal: true,
        text: 'Handed to the team: shipping question',
        delivery: 'none',
      },
      {
        ...base,
        id: 'm-team',
        author: 'agent',
        authorUserId: 'u-1',
        authorName: 'Md Yeakub',
        text: 'La spedizione è gratuita.',
        delivery: 'sent',
      },
    );
    fakeInboxApi({ conversations });
    await renderApp('/inbox/c-giulia');

    const chat = await messages();
    const row = (text: string) => {
      const item = within(chat).getByText(text).closest('li');
      if (!item) throw new Error(`No message "${text}".`);
      return item;
    };
    const ai = row('Ciao Giulia! Sì, è disponibile.');
    expect(ai).toHaveTextContent('Nihas AI');
    expect(ai).toHaveTextContent('AI agent');
    expect(ai).toHaveTextContent('answered automatically');
    const team = row('La spedizione è gratuita.');
    expect(team).toHaveTextContent('Md Yeakub');
    expect(team).toHaveTextContent('Team');
    expect(team).not.toHaveTextContent('answered automatically');
    const customer = row('Quanto costa la spedizione?');
    expect(customer).not.toHaveTextContent('AI agent');
    expect(customer).not.toHaveTextContent('Team');

    const handoff = within(chat).getByRole('note', { name: 'Internal note' });
    expect(handoff).toHaveTextContent('Handed to the team: shipping question');
    expect(handoff).toHaveTextContent('Only your team sees this');
  });

  it('copies a link to the conversation from the ··· menu', async () => {
    // setup() gives the page a clipboard to write to.
    const user = userEvent.setup();
    fakeInboxApi();
    await renderApp('/inbox/c-giulia');

    await user.click(await screen.findByRole('button', { name: 'Conversation actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Copy link' }));

    expect(await screen.findByText('Link copied')).toHaveAttribute('role', 'status');
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/inbox/c-giulia`);
  });

  it('turns the AI off for one chat from the ··· menu, which hands it to the team', async () => {
    const { fetchMock } = fakeInboxApi();
    await renderApp('/inbox/c-giulia');

    await userEvent.click(await screen.findByRole('button', { name: 'Conversation actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Turn AI off for this chat' }));

    expect(await screen.findByText(/Team answering/)).toBeInTheDocument();
    expect(
      callsTo(fetchMock, '/api/v1/conversations/c-giulia')
        .map((c) => c.body)
        .filter(Boolean),
    ).toEqual([{ aiEnabled: false, responder: 'human' }]);

    await userEvent.click(screen.getByRole('button', { name: 'Conversation actions' }));
    const menu = screen.getByRole('menu', { name: 'Conversation actions' });
    expect(within(menu).getByRole('menuitem', { name: 'Turn AI on for this chat' })).toBeInTheDocument();
  });

  it('assigns a chat to a member from the ··· menu and unassigns it from the details', async () => {
    const { fetchMock } = fakeInboxApi();
    await renderApp('/inbox/c-giulia');
    const assignee = () => callsTo(fetchMock, '/api/v1/conversations/c-giulia/assignee').map((c) => c.body);

    // Giulia is assigned to the viewer: first in the list, ticked, and shown in the details.
    expect(
      await screen.findByRole('button', { name: 'Change who is assigned, now: Md Yeakub' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Conversation actions' }));
    const menu = screen.getByRole('menu', { name: 'Conversation actions' });
    const [me, luca, unassign] = within(menu).getAllByRole('menuitem').slice(-3);
    expect(me).toHaveAccessibleName(/^Md Yeakub \(you\)\s*current$/);
    expect(luca).toHaveAccessibleName('Luca Neri');
    expect(unassign).toHaveAccessibleName('Unassign');

    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Luca Neri' }));
    expect(
      await screen.findByRole('button', { name: 'Change who is assigned, now: Luca Neri' }),
    ).toBeInTheDocument();
    // Assigning leaves the AI as it was.
    expect(callsTo(fetchMock, '/api/v1/conversations/c-giulia').filter((c) => c.body)).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Change who is assigned, now: Luca Neri' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unassign' }));
    expect(
      await screen.findByRole('button', { name: 'Change who is assigned, now: Nobody' }),
    ).toBeInTheDocument();
    expect(assignee()).toEqual([{ userId: 'u-2' }, { userId: null }]);
  });

  it('says so when the server refuses the assignment', async () => {
    fakeInboxApi({
      routes: {
        'PUT /api/v1/conversations/c-giulia/assignee': () => problem(400, 'conversation.assignee_not_member'),
      },
    });
    await renderApp('/inbox/c-giulia');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Change who is assigned, now: Md Yeakub' }),
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'Luca Neri' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't change who is assigned. Try again.");
    expect(
      screen.getByRole('button', { name: 'Change who is assigned, now: Md Yeakub' }),
    ).toBeInTheDocument();
  });

  it('opens the details over the chat on narrower screens with the Details button', async () => {
    useUiStore.setState({ detailsOpen: false });
    fakeInboxApi();
    await renderApp('/inbox/c-giulia');

    const toggle = await screen.findByRole('button', { name: 'Details' });
    const details = screen.getByRole('complementary', { name: 'Customer details' });
    expect(toggle).toHaveAttribute('aria-controls', details.id);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(details).toHaveClass('hidden');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(details).not.toHaveClass('hidden');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('sends a reply to the channel from a composer without a note mode', async () => {
    const { fetchMock } = fakeInboxApi();
    await renderApp('/inbox/c-giulia');

    await userEvent.type(
      await screen.findByRole('textbox', { name: 'Reply' }),
      'Sì, ce l’abbiamo.{Control>}{Enter}{/Control}',
    );
    expect(await within(await messages()).findByText('Sì, ce l’abbiamo.')).toBeInTheDocument();
    expect(within(await messages()).getByText('Sending…')).toBeInTheDocument();
    expect(callsTo(fetchMock, '/api/v1/conversations/c-giulia/messages').at(-1)?.body).toEqual({
      text: 'Sì, ce l’abbiamo.',
    });
    expect(screen.queryByRole('tab', { name: 'Internal note' })).not.toBeInTheDocument();
  });

  it('explains the 24-hour window and shows replies that were not delivered', async () => {
    const conversations = seedConversations();
    giulia(conversations).messages.push({
      ...customerMessage('Earlier reply', 1),
      author: 'agent',
      authorName: 'Md Yeakub',
      delivery: 'failed',
    });
    fakeInboxApi({ conversations, reply: () => problem(409, 'conversation.outside_window') });
    await renderApp('/inbox/c-giulia');

    expect(await within(await messages()).findByText('Not delivered')).toBeInTheDocument();
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Reply' }),
      'Too late{Control>}{Enter}{/Control}',
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('more than 24 hours old');
    // The way out: a team note, one click away in the same box.
    await userEvent.click(screen.getByRole('button', { name: 'Write a team note' }));
    expect(screen.getByRole('tab', { name: 'Note' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('textbox', { name: 'Add a team note' })).toHaveFocus();
  });

  it('loads older messages', async () => {
    const conversations = seedConversations();
    giulia(conversations).messages = [
      customerMessage('The very first message', 90),
      customerMessage('A newer one', 3),
    ];
    fakeInboxApi({ conversations, pageSize: 1 });
    await renderApp('/inbox/c-giulia');

    expect(await within(await messages()).findByText('A newer one')).toBeInTheDocument();
    expect(within(await messages()).queryByText('The very first message')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Load older messages' }));
    expect(await within(await messages()).findByText('The very first message')).toBeInTheDocument();
  });

  it('marks a conversation done and moves it to the Done tab', async () => {
    fakeInboxApi();
    await renderApp('/inbox/c-giulia');

    await userEvent.click(await screen.findByRole('button', { name: 'Done' }));

    expect(await screen.findByRole('button', { name: 'Reopen' })).toBeInTheDocument();
    const list = await conversationList();
    await waitFor(() => expect(names(list)).not.toContain('Giulia Rossi'));
  });

  it('shows new conversations as soon as the hub says something changed', async () => {
    const { state } = fakeInboxApi();
    await renderApp('/inbox');
    const list = await conversationList();
    await waitForRows(list);
    await waitFor(() => expect(hub.started).toBe(1));
    expect(hub.options).toMatchObject({
      withCredentials: true,
      headers: { 'X-XSRF-TOKEN': 'test-csrf-token' },
    });

    state.conversations.push({
      ...giulia(seedConversations()),
      id: 'c-new',
      contactName: 'Nuovo Cliente',
      unread: true,
      lastMessageAt: new Date().toISOString(),
    });
    hub.emit('conversationChanged', { conversationId: 'c-new' });

    await waitFor(() => expect(names(list)[0]).toBe('Nuovo Cliente'));
  });

  it('shows not found for an unknown conversation', async () => {
    fakeInboxApi();
    await renderApp('/inbox/missing');

    expect(await screen.findByRole('heading', { name: 'Conversation not found' })).toBeInTheDocument();
  });
});
