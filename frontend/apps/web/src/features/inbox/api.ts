import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiPostForm, apiPut, apiUrl } from '../../lib/api';
import { useSession } from '../session/useSession';
import type {
  Attachment,
  Channel,
  Conversation,
  ConversationPatch,
  ConversationSummary,
  LeadStatus,
  LeadInfo,
  Message,
  ProductInterest,
  TeamNotes,
} from './types';

/*
 * Data access for the inbox (Inbox API, ADR 0016). The API's shapes are mapped to the types the
 * components already use, so components keep using the hooks below.
 */

type ApiConversationSummary = {
  id: string;
  contactId: string;
  contactName: string | null;
  channel: Channel;
  status: ConversationSummary['status'];
  responder: ConversationSummary['responder'];
  aiEnabled: boolean;
  leadStatus: LeadStatus;
  assigneeId: string | null;
  unread: boolean;
  preview: string;
  lastMessageAt: string;
};

type ApiContact = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  language: string | null;
  createdAt: string;
};

type ApiLead = {
  reason: LeadInfo['reason'];
  reasonProductId: string | null;
  reasonProductTitle: string | null;
  reasonAt: string | null;
  interests: ProductInterest[];
};

const toLead = (lead: ApiLead | undefined): LeadInfo => ({
  reason: lead?.reason ?? null,
  reasonProductTitle: lead?.reasonProductTitle ?? null,
  reasonAt: lead?.reasonAt ?? null,
  interests: lead?.interests ?? [],
});

type ApiMessage = {
  id: string;
  author: Message['author'];
  authorUserId: string | null;
  authorName: string | null;
  text: string;
  internal: boolean;
  sentAt: string;
  delivery: 'none' | 'pending' | 'sent' | 'failed';
  mentionedUserIds: string[];
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  product: {
    productId: string;
    variantId: string;
    title: string;
    variant: string;
    sku: string | null;
    price: number;
    currency: string;
  } | null;
  /** Missing in older fakes and replies that have no media. */
  attachments?: ApiAttachment[];
};

type ApiAttachment = {
  id: string;
  kind: Attachment['kind'];
  status: Attachment['status'];
  failureCode: Attachment['failureCode'] | null;
  contentType: string | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  fileName: string | null;
  url: string | null;
  thumbnailUrl: string | null;
};

/** While media is being downloaded, the open conversation reloads this often (ADR 0031 §10). */
export const pendingMediaRefreshMs = 3_000;

function toAttachment(a: ApiAttachment): Attachment {
  return {
    id: a.id,
    kind: a.kind,
    status: a.status,
    failureCode: a.failureCode ?? undefined,
    contentType: a.contentType ?? undefined,
    sizeBytes: a.sizeBytes ?? undefined,
    width: a.width ?? undefined,
    height: a.height ?? undefined,
    fileName: a.fileName ?? undefined,
    // Relative API paths; in production the API is on its own origin (cookies go with <img>/<audio>).
    url: a.url ? apiUrl(a.url) : undefined,
    thumbnailUrl: a.thumbnailUrl ? apiUrl(a.thumbnailUrl) : undefined,
  };
}

type ConversationPage = { items: ApiConversationSummary[]; nextCursor: string | null };
type MessagePage = { items: ApiMessage[]; before: string | null };

/** The inbox list shows the newest conversations; filters and counts work on these in the browser. */
export const listLimit = 100;

const path = (id: string) => `/api/v1/conversations/${encodeURIComponent(id)}`;

/** Fields the list needs per user; filled in by the hooks (the API sends IDs, not names for the viewer). */
type Raw<T> = Omit<T, 'assignedToMe'>;

function toSummary(c: ApiConversationSummary): Raw<ConversationSummary> {
  return {
    id: c.id,
    contactName: c.contactName ?? '',
    channel: c.channel,
    status: c.status,
    responder: c.responder,
    unread: c.unread,
    assigneeId: c.assigneeId,
    leadStatus: c.leadStatus,
    preview: c.preview,
    lastMessageAt: c.lastMessageAt,
  };
}

function toMessage(m: ApiMessage): Message {
  return {
    id: m.id,
    author: m.author,
    text: m.text,
    sentAt: m.sentAt,
    ...(m.authorName ? { authorName: m.authorName } : {}),
    ...(m.authorUserId ? { authorUserId: m.authorUserId } : {}),
    ...(m.internal ? { internal: true } : {}),
    ...(m.mentionedUserIds?.length ? { mentionedUserIds: m.mentionedUserIds } : {}),
    ...(m.resolvedAt ? { resolvedAt: m.resolvedAt } : {}),
    ...(m.resolvedByUserId ? { resolvedByUserId: m.resolvedByUserId } : {}),
    ...(m.product
      ? {
          product: {
            name: m.product.title,
            variant: m.product.variant,
            ...(m.product.sku ? { sku: m.product.sku } : {}),
            // Cents from the API, units for formatting.
            price: { amount: m.product.price / 100, currency: m.product.currency },
          },
        }
      : {}),
    ...(m.delivery !== 'none' ? { delivery: m.delivery } : {}),
    ...(m.attachments?.length ? { attachments: m.attachments.map(toAttachment) } : {}),
  };
}

const hasPendingMedia = (c: { messages: Message[] } | null | undefined) =>
  !!c?.messages.some((m) => m.attachments?.some((a) => a.status === 'pending'));

async function listConversations(): Promise<Raw<ConversationSummary>[]> {
  const page = await apiGet<ConversationPage>(`/api/v1/conversations?limit=${listLimit}`);
  return page.items.map(toSummary);
}

async function getConversation(id: string): Promise<Raw<Conversation> | null> {
  try {
    const [detail, messages] = await Promise.all([
      apiGet<{ conversation: ApiConversationSummary; contact: ApiContact | null; lead?: ApiLead }>(path(id)),
      apiGet<MessagePage>(`${path(id)}/messages?limit=50`),
    ]);
    const c = detail.conversation;
    return {
      ...toSummary(c),
      aiEnabled: c.aiEnabled,
      lead: toLead(detail.lead),
      contact: {
        id: c.contactId,
        name: detail.contact?.name ?? '',
        ...(detail.contact?.phone ? { phone: detail.contact.phone } : {}),
        ...(detail.contact?.email ? { email: detail.contact.email } : {}),
        language: detail.contact?.language ?? '',
        firstSeenAt: detail.contact?.createdAt ?? c.lastMessageAt,
        lastActiveAt: c.lastMessageAt,
      },
      messages: messages.items.map(toMessage),
      ...(messages.before ? { olderCursor: messages.before } : {}),
      labels: [],
      handoffCount: 0,
    };
  } catch (error) {
    // Unknown IDs and other workspaces' IDs both answer 404 (SEC-06).
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

function withoutCursor<T extends { olderCursor?: string }>(value: T): Omit<T, 'olderCursor'> {
  const copy = { ...value };
  delete copy.olderCursor;
  return copy;
}

export const inboxKeys = {
  all: ['inbox'] as const,
  list: () => [...inboxKeys.all, 'list'] as const,
  detail: (id: string) => [...inboxKeys.all, 'detail', id] as const,
  notes: (id: string) => [...inboxKeys.all, 'notes', id] as const,
};

/** Display name for people without one yet (the channel didn't share it). */
function useViewer() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  return {
    userId: session?.user.id,
    name: (name: string) => name || t('inbox.unknownCustomer'),
  };
}

export function useConversations() {
  const viewer = useViewer();
  return useQuery({
    queryKey: inboxKeys.list(),
    queryFn: listConversations,
    select: (list): ConversationSummary[] =>
      list.map((c) => ({
        ...c,
        contactName: viewer.name(c.contactName),
        assignedToMe: !!c.assigneeId && c.assigneeId === viewer.userId,
      })),
  });
}

export function useConversation(id: string) {
  const queryClient = useQueryClient();
  const viewer = useViewer();
  return useQuery({
    queryKey: inboxKeys.detail(id),
    queryFn: async () => {
      const conversation = await getConversation(id);
      if (conversation?.unread) {
        // Opening marks it read for this member; the list's unread state follows.
        await apiPost(`${path(id)}/read`);
        void queryClient.invalidateQueries({ queryKey: inboxKeys.list() });
      }
      return conversation;
    },
    // The download job runs in Workers, which has no SignalR, so poll until the media is in.
    // React Query stops polling while the tab is in the background.
    refetchInterval: (query) => (hasPendingMedia(query.state.data) ? pendingMediaRefreshMs : false),
    select: (c): Conversation | null =>
      c && {
        ...c,
        unread: false,
        contactName: viewer.name(c.contactName),
        contact: { ...c.contact, name: viewer.name(c.contact.name) },
        assignedToMe: !!c.assigneeId && c.assigneeId === viewer.userId,
      },
  });
}

/** Loads the next older page of messages into the open conversation. */
export function useOlderMessages(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cursor: string) =>
      apiGet<MessagePage>(`${path(id)}/messages?limit=50&before=${encodeURIComponent(cursor)}`),
    onSuccess: (page) =>
      queryClient.setQueryData<Raw<Conversation> | null>(
        inboxKeys.detail(id),
        (current) =>
          current && {
            ...withoutCursor(current),
            messages: [...page.items.map(toMessage), ...current.messages],
            ...(page.before ? { olderCursor: page.before } : {}),
          },
      ),
  });
}

export function useUpdateConversation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: ConversationPatch) => apiPatch(path(id), patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  });
}

/**
 * Assigns the conversation to a team member, or to nobody with null (ADR 0016). The server checks that
 * the member is in this workspace and tells them. The AI keeps answering if it was (owner, Issue 179).
 */
export function useAssignConversation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string | null) => apiPut(`${path(id)}/assignee`, { userId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  });
}

/** A reply to the customer. Team notes are added from the side panel (useAddNote). */
export function useSendMessage(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => apiPost(`${path(id)}/messages`, { text }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  });
}

/** Photos the team may send (ADR 0031 §6); the server checks the content again. */
export const sendablePhotoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/** The server's photo limit (10 MB); checked here first so nobody waits for an upload that is refused. */
export const photoMaxBytes = 10 * 1024 * 1024;

/** A photo from the + menu: checked, re-encoded and sent like a team reply (24-hour window only). */
export function useSendImage(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return apiPostForm(`${path(id)}/images`, form);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  });
}

/** Team notes (PRD 4.4, ADR 0021) for the side panel's Notes section, newest first. */
export function useNotes(id: string) {
  return useQuery({
    queryKey: inboxKeys.notes(id),
    queryFn: async (): Promise<TeamNotes> => {
      const notes = await apiGet<{ items: ApiMessage[] }>(`${path(id)}/notes`);
      return { items: notes.items.map(toMessage) };
    },
  });
}

export function useAddNote(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (note: { text: string; mentionedUserIds: string[] }) => apiPost(`${path(id)}/notes`, note),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  });
}

/** The author, an Owner or an Admin deletes a note for good (the server checks). */
export function useDeleteNote(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (noteId: string) => apiDelete(`${path(id)}/notes/${encodeURIComponent(noteId)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  });
}

export function useResolveNote(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ noteId, resolved }: { noteId: string; resolved: boolean }) => {
      const resolve = `${path(id)}/notes/${encodeURIComponent(noteId)}/resolve`;
      return resolved ? apiPut(resolve, {}) : apiDelete(resolve);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  });
}

/** What the AI assistant knew the reply from (ADR 0023). */
export type AssistSource = {
  kind: 'catalog' | 'shipping' | 'policy' | 'answer' | 'document';
  label: string | null;
};

/** A draft for the team: never sent by itself. `reply` is null when it was held back (`blocked`). */
export type AssistResult = {
  summary: string | null;
  reply: string | null;
  sources: AssistSource[];
  blocked: string | null;
  failed: string | null;
};

export type AssistStyle = 'default' | 'shorter' | 'friendlier';

/** Asks the AI assistant for a summary and a suggested reply (metered like other AI runs). */
export function useAssist(id: string) {
  const { i18n } = useTranslation();
  return useMutation({
    mutationFn: (style: AssistStyle) =>
      apiPost<AssistResult>(`${path(id)}/assist`, {
        style,
        language: i18n.resolvedLanguage === 'it' ? 'it' : 'en',
      }),
  });
}

/** The running summary of a long conversation (ADR 0026 §4); null until there is one. */
export type ConversationMemory = { summary: string | null; updatedAt: string | null };

export function useConversationMemory(id: string) {
  return useQuery({
    queryKey: [...inboxKeys.detail(id), 'memory'],
    queryFn: () => apiGet<ConversationMemory>(`${path(id)}/memory`),
  });
}

/** Catalog variants to send as product cards (ADR 0024); names and prices come from the server. */
export function useSendProducts(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: { productId: string; variantId: string }[]) =>
      apiPost(`${path(id)}/products`, { items }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKeys.all }),
  });
}
