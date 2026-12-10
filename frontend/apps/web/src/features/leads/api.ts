import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { ApiError, apiDelete, apiFetch, apiGet, apiPost, apiPut } from '../../lib/api';
import { inboxKeys } from '../inbox/api';
import type { Channel, ConversationSummary, ProductInterest } from '../inbox/types';
import type { LeadStatus, LostReason } from './status';

/*
 * Leads (Issue #157, ADR 0034 §4b): a lead is a contact. The server filters, sorts and pages; the
 * dashboard only sends allow-listed values (SEC-21) and never a workspace id (rule 1).
 */

export type Tag = { id: string; name: string };
export type TagWithCount = Tag & { leads: number };

export type LeadSummary = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  status: LeadStatus;
  lostReason: LostReason | null;
  /** The workspace's own status within `status` (ADR 0037), or null. */
  customStatusId: string | null;
  ownerId: string | null;
  sourceChannel: Channel | null;
  channels: Channel[];
  tags: Tag[];
  followUpAt: string | null;
  followUpNote: string | null;
  lastActivityAt: string;
  statusChangedAt: string | null;
  createdAt: string;
};

export type LeadCounts = {
  byStatus: Record<LeadStatus, number>;
  unassigned: number;
  mine: number;
  followUpsDue: number;
  /** Leads per custom status; statuses without leads are missing. */
  byCustomStatus: Record<string, number>;
};

export type LeadSort = 'recent' | 'newest' | 'follow_up';

/** What the menu picked: a view, one status, one custom status or one tag. */
export type LeadScope =
  | { kind: 'all' | 'mine' | 'unassigned' | 'today' }
  | { kind: 'status'; status: LeadStatus }
  | { kind: 'customStatus'; id: string }
  | { kind: 'tag'; tagId: string };

export type LeadFilters = {
  scope: LeadScope;
  channel: Channel | 'all';
  query: string;
  sort: LeadSort;
};

export const defaultLeadFilters: LeadFilters = {
  scope: { kind: 'all' },
  channel: 'all',
  query: '',
  sort: 'recent',
};

/** The end of the user's today, so "follow-up today" includes overdue ones and the rest of the day. */
export function endOfToday(now = new Date()): string {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return end.toISOString();
}

/** The list's query string for these filters (without cursor and limit). */
export function leadParams(filters: LeadFilters, now = new Date()): URLSearchParams {
  const params = new URLSearchParams();
  const { scope } = filters;
  if (scope.kind === 'mine') params.set('owner', 'me');
  // "Unassigned" counts only leads still to win, so the list matches its count.
  if (scope.kind === 'unassigned') {
    params.set('owner', 'unassigned');
    params.set('status', 'new,warm,hot');
  }
  if (scope.kind === 'today') params.set('followUpBefore', endOfToday(now));
  if (scope.kind === 'status') params.set('status', scope.status);
  if (scope.kind === 'tag') params.set('tag', scope.tagId);
  if (scope.kind === 'customStatus') params.set('customStatus', scope.id);
  if (filters.channel !== 'all') params.set('channel', filters.channel);
  const query = filters.query.trim();
  if (query) params.set('q', query);
  // Follow-ups due today read best soonest first.
  const sort = scope.kind === 'today' && filters.sort === 'recent' ? 'follow_up' : filters.sort;
  if (sort !== 'recent') params.set('sort', sort);
  return params;
}

export const leadKeys = {
  all: ['leads'] as const,
  list: (params: string) => [...leadKeys.all, 'list', params] as const,
  counts: () => [...leadKeys.all, 'counts'] as const,
  detail: (id: string) => [...leadKeys.all, 'detail', id] as const,
  conversations: (id: string) => [...leadKeys.all, 'conversations', id] as const,
  tags: ['tags'] as const,
};

type Page = { items: LeadSummary[]; nextCursor: string | null };

export function useLeads(filters: LeadFilters) {
  const params = leadParams(filters).toString();
  return useInfiniteQuery({
    queryKey: leadKeys.list(params),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams(params);
      query.set('limit', '30');
      if (pageParam) query.set('cursor', pageParam);
      return apiGet<Page>(`/api/v1/leads?${query}`);
    },
    getNextPageParam: (last) => last.nextCursor,
    // Keep the old rows while a new filter loads, so the table doesn't jump.
    placeholderData: keepPreviousData,
  });
}

export function useLeadCounts() {
  return useQuery({
    queryKey: leadKeys.counts(),
    queryFn: () =>
      apiGet<LeadCounts>(`/api/v1/leads/counts?${new URLSearchParams({ followUpBefore: endOfToday() })}`),
  });
}

export function useTags() {
  return useQuery({ queryKey: leadKeys.tags, queryFn: () => apiGet<TagWithCount[]>('/api/v1/tags') });
}

/** Lead changes refresh the leads, the tag counts and the inbox (it shows the status too). */
function useLeadMutation<TArgs, TResult>(mutationFn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: leadKeys.all });
      void queryClient.invalidateQueries({ queryKey: leadKeys.tags });
      void queryClient.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
}

/** A group with an optional custom status of that group (ADR 0037); the group alone clears it. */
export type StatusChange = {
  status: LeadStatus;
  lostReason: LostReason | null;
  customStatusId?: string | null;
};

export const useSetLeadStatus = () =>
  useLeadMutation(({ id, ...change }: StatusChange & { id: string }) =>
    apiPut<unknown>(`/api/v1/leads/${encodeURIComponent(id)}/status`, change),
  );

export const useSetLeadOwner = () =>
  useLeadMutation(({ id, userId }: { id: string; userId: string | null }) =>
    apiPut<unknown>(`/api/v1/leads/${encodeURIComponent(id)}/owner`, { userId }),
  );

export type BulkAction =
  | ({ action: 'status' } & StatusChange)
  | { action: 'owner'; userId: string | null }
  | { action: 'add_tag' | 'remove_tag'; tagId: string };

export const useBulkLeads = () =>
  useLeadMutation((body: BulkAction & { contactIds: string[] }) =>
    apiPost<{ found: number; changed: number }>('/api/v1/leads/bulk', body),
  );

export const useCreateTag = () =>
  useLeadMutation((name: string) => apiPost<TagWithCount>('/api/v1/tags', { name }));

/** Owner and Admin (docs/standards/permissions.md); the API checks the role again. */
export const useRenameTag = () =>
  useLeadMutation(({ id, name }: { id: string; name: string }) =>
    apiPut<TagWithCount>(`/api/v1/tags/${encodeURIComponent(id)}`, { name }),
  );

/** Owner and Admin; removes the tag from every lead (the timeline keeps its name). */
export const useDeleteTag = () =>
  useLeadMutation((id: string) => apiDelete(`/api/v1/tags/${encodeURIComponent(id)}`));

/** Rename and delete tags: Owner and Admin (docs/standards/permissions.md). */
export const canManageTags = (role: string | undefined) => role === 'owner' || role === 'admin';

/** The newest conversation of a lead, to open it in the inbox; null when there is none. */
export async function latestConversationId(contactId: string): Promise<string | null> {
  const page = await apiGet<{ items: { id: string }[] }>(
    `/api/v1/conversations?${new URLSearchParams({ contactId, limit: '1' })}`,
  );
  return page.items[0]?.id ?? null;
}

/** Downloads the filtered leads as CSV (Owner and Admin); true when the server cut it at 5000 rows. */
export async function downloadLeadsCsv(filters: LeadFilters): Promise<{ truncated: boolean }> {
  const response = await apiFetch(`/api/v1/leads/export.csv?${leadParams(filters)}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nihasdesk-leads.csv';
  link.click();
  // Some browsers start the download after the click returns; free the file a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
  return { truncated: response.headers.get('X-Export-Truncated') === 'true' };
}

/** Why code set the status; null when the team set it (ADR 0034 §2). */
export type LeadReason = 'tapped_buy' | 'order_requested' | 'order_confirmed';

export type LeadEventKind =
  | 'status_changed'
  | 'custom_status_changed'
  | 'owner_changed'
  | 'follow_up_changed'
  | 'tag_added'
  | 'tag_removed'
  | 'merged';

/**
 * One timeline entry. From and to: statuses, user IDs, ISO times or a tag name, by kind (empty or
 * null = none). `userId` null means code changed it.
 */
export type LeadEvent = {
  id: string;
  kind: LeadEventKind;
  from: string | null;
  to: string | null;
  reason: string | null;
  productId: string | null;
  productTitle: string | null;
  orderId: string | null;
  userId: string | null;
  at: string;
};

export type LeadDetail = {
  lead: LeadSummary;
  reason: LeadReason | null;
  reasonProductId: string | null;
  reasonProductTitle: string | null;
  reasonOrderId: string | null;
  reasonAt: string | null;
  language: string | null;
  notes: string | null;
  interests: ProductInterest[];
  timeline: LeadEvent[];
};

/** One lead with its timeline; null when it doesn't exist (or is another workspace's, SEC-06). */
export function useLead(id: string | null) {
  return useQuery({
    queryKey: leadKeys.detail(id ?? ''),
    enabled: id !== null,
    queryFn: async () => {
      try {
        return await apiGet<LeadDetail>(`/api/v1/leads/${encodeURIComponent(id ?? '')}`);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

export type LeadConversation = Pick<ConversationSummary, 'id' | 'channel' | 'preview' | 'lastMessageAt'>;

/** The person's conversations on every channel, newest first. */
export function useLeadConversations(contactId: string) {
  return useQuery({
    queryKey: leadKeys.conversations(contactId),
    queryFn: async () =>
      (
        await apiGet<{ items: LeadConversation[] }>(
          `/api/v1/conversations?${new URLSearchParams({ contactId, limit: '20' })}`,
        )
      ).items,
  });
}

/** A null time clears the follow-up and its note. */
export const useSetFollowUp = () =>
  useLeadMutation(({ id, at, note }: { id: string; at: string | null; note: string | null }) =>
    apiPut<unknown>(`/api/v1/leads/${encodeURIComponent(id)}/follow-up`, { at, note }),
  );

/** Replaces the lead's tags. */
export const useSetLeadTags = () =>
  useLeadMutation(({ id, tagIds }: { id: string; tagIds: string[] }) =>
    apiPut<unknown>(`/api/v1/leads/${encodeURIComponent(id)}/tags`, { tagIds }),
  );

export type ContactInput = {
  name: string | null;
  phone: string | null;
  email: string | null;
  language: string | null;
  notes: string | null;
};

/** Saves the contact's facts; every field is sent, an empty one clears it. */
export const useUpdateContact = () =>
  useLeadMutation(({ id, ...contact }: ContactInput & { id: string }) =>
    apiPut<unknown>(`/api/v1/contacts/${encodeURIComponent(id)}`, contact),
  );

/**
 * Follow-ups due by the end of today, soonest first, for Home: every lead's for Owner and Admin, the
 * user's own and those without an owner for Agents (owner decision, PR 4).
 */
export function useFollowUpsToday(everyone: boolean, limit = 5) {
  return useQuery({
    queryKey: [...leadKeys.all, 'followUpsToday', everyone, limit] as const,
    queryFn: async () => {
      const page = (owner?: string) => {
        const params = new URLSearchParams({
          followUpBefore: endOfToday(),
          sort: 'follow_up',
          limit: String(limit),
        });
        if (owner) params.set('owner', owner);
        return apiGet<Page>(`/api/v1/leads?${params}`);
      };
      const pages = everyone ? [await page()] : await Promise.all([page('me'), page('unassigned')]);
      return pages
        .flatMap((p) => p.items)
        .sort((a, b) => Date.parse(a.followUpAt ?? '') - Date.parse(b.followUpAt ?? ''))
        .slice(0, limit);
    },
  });
}
