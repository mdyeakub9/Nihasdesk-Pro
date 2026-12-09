import { channels, type Channel, type ConversationSummary } from './types';

/** Inbox menu views (ADR 0033, Intercom-style): one is picked at a time, then a channel narrows it. */
export const inboxViews = ['mine', 'unassigned', 'open', 'unread', 'waiting', 'ai', 'done'] as const;
export type InboxView = (typeof inboxViews)[number];

export type InboxFilters = {
  view: InboxView;
  channel: Channel | 'all';
  query: string;
};

export const defaultFilters: InboxFilters = { view: 'open', channel: 'all', query: '' };

export function inView(conversation: ConversationSummary, view: InboxView) {
  const open = conversation.status !== 'done';
  switch (view) {
    case 'mine':
      return open && conversation.assignedToMe;
    case 'unassigned':
      return open && !conversation.assigneeId;
    case 'open':
      return open;
    case 'unread':
      return open && conversation.unread;
    case 'waiting':
      return conversation.status === 'waiting';
    case 'ai':
      return open && conversation.responder === 'ai';
    case 'done':
      return !open;
  }
}

export function filterConversations(list: ConversationSummary[], filters: InboxFilters) {
  const query = filters.query.trim().toLocaleLowerCase();
  return list.filter(
    (c) =>
      inView(c, filters.view) &&
      (filters.channel === 'all' || c.channel === filters.channel) &&
      (!query ||
        c.contactName.toLocaleLowerCase().includes(query) ||
        c.preview.toLocaleLowerCase().includes(query)),
  );
}

export function countByView(list: ConversationSummary[]): Record<InboxView, number> {
  return Object.fromEntries(
    inboxViews.map((view) => [view, list.filter((c) => inView(c, view)).length]),
  ) as Record<InboxView, number>;
}

/** Conversations per channel inside the picked view, for the menu's channel counts. */
export function countByChannel(list: ConversationSummary[], view: InboxView): Record<Channel, number> {
  const shown = list.filter((c) => inView(c, view));
  return Object.fromEntries(
    channels.map((channel) => [channel, shown.filter((c) => c.channel === channel).length]),
  ) as Record<Channel, number>;
}
