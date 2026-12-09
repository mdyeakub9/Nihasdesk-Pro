import { describe, expect, it } from 'vitest';
import { countByChannel, countByView, defaultFilters, filterConversations } from './filters';
import type { ConversationSummary } from './types';

const base: ConversationSummary = {
  id: 'x',
  contactName: 'Giulia Rossi',
  channel: 'messenger',
  status: 'open',
  responder: 'ai',
  unread: false,
  assignedToMe: false,
  assigneeId: null,
  leadStatus: 'new',
  preview: 'Is this available in black?',
  lastMessageAt: '2026-10-26T14:28:00Z',
};

const list: ConversationSummary[] = [
  base,
  {
    ...base,
    id: 'w',
    contactName: 'Sofia Conti',
    preview: 'Can I change my address?',
    status: 'waiting',
    unread: true,
    assignedToMe: true,
    assigneeId: 'me',
    channel: 'instagram',
  },
  { ...base, id: 'd', contactName: 'Chiara Esposito', status: 'done', unread: true, channel: 'whatsapp' },
  {
    ...base,
    id: 'h',
    contactName: 'Marco Romano',
    preview: 'Thanks!',
    responder: 'human',
    assigneeId: 'luca',
  },
];

const ids = (result: ConversationSummary[]) => result.map((c) => c.id);

describe('filterConversations', () => {
  it('open includes waiting but not done', () => {
    expect(ids(filterConversations(list, defaultFilters))).toEqual(['x', 'w', 'h']);
  });

  it('unread ignores done conversations', () => {
    expect(ids(filterConversations(list, { ...defaultFilters, view: 'unread' }))).toEqual(['w']);
  });

  it('mine and AI answering leave out done conversations', () => {
    expect(ids(filterConversations(list, { ...defaultFilters, view: 'mine' }))).toEqual(['w']);
    expect(ids(filterConversations(list, { ...defaultFilters, view: 'ai' }))).toEqual(['x', 'w']);
  });

  it('unassigned shows open conversations nobody is assigned to', () => {
    expect(ids(filterConversations(list, { ...defaultFilters, view: 'unassigned' }))).toEqual(['x']);
  });

  it('combines view, channel and search', () => {
    expect(ids(filterConversations(list, { ...defaultFilters, channel: 'instagram' }))).toEqual(['w']);
    expect(ids(filterConversations(list, { view: 'done', channel: 'whatsapp', query: '' }))).toEqual(['d']);
    expect(ids(filterConversations(list, { ...defaultFilters, query: 'BLACK' }))).toEqual(['x']);
  });

  it('counts every view, and channels inside a view', () => {
    expect(countByView(list)).toEqual({
      mine: 1,
      unassigned: 1,
      open: 3,
      unread: 1,
      waiting: 1,
      ai: 2,
      done: 1,
    });
    expect(countByChannel(list, 'open')).toEqual({ messenger: 2, instagram: 1, whatsapp: 0 });
  });
});
