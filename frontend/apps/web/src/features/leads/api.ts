import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiFetch, apiGet, apiPost, apiPut } from '../../lib/api';
import { inboxKeys } from '../inbox/api';
import type { Channel } from '../inbox/types';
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
};

export type LeadSort = 'recent' | 'newest' | 'follow_up';

/** What the menu picked: a view, one status or one tag. */
export type LeadScope =
  | { kind: 'all' | 'mine' | 'unassigned' | 'today' }
  | { kind: 'status'; status: LeadStatus }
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

export type StatusChange = { status: LeadStatus; lostReason: LostReason | null };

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
