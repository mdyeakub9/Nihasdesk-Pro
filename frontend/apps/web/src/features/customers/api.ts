import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { ApiError, apiFetch, apiGet, apiPost } from '../../lib/api';
import { inboxKeys } from '../inbox/api';
import { leadKeys, type Tag } from '../leads/api';
import { orderKeys } from '../orders/api';
import type { Channel } from '../inbox/types';
import type { LeadStatus } from '../leads/status';

/*
 * Customers (Issue #168 PR 4): every contact with their confirmed-order totals. The server filters,
 * sorts and pages; the dashboard only sends allow-listed values (SEC-21) and never a workspace id (rule 1).
 */

export type CustomerSummary = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  language: string | null;
  leadStatus: LeadStatus;
  channels: Channel[];
  tags: Tag[];
  ordersCount: number;
  /** Minor units (cents) of `currency`; 0 before the first confirmed order. */
  totalSpent: number;
  currency: string | null;
  lastOrderAt: string | null;
  lastActivityAt: string;
  createdAt: string;
};

export type CustomerCounts = { all: number; customers: number; repeat: number };

export const customerTabs = ['customers', 'repeat', 'all'] as const;
export type CustomerTab = (typeof customerTabs)[number];

export const customerSorts = ['last_order', 'total_spent', 'orders', 'newest'] as const;
export type CustomerSort = (typeof customerSorts)[number];

/** The languages the filter offers; the API takes any code, the dashboard only these (SEC-21). */
export const customerLanguages = ['it', 'en', 'de', 'fr', 'es'] as const;

/** What the menu picked: a tab, or customers on one channel or with one tag. */
export type CustomerScope =
  { kind: CustomerTab } | { kind: 'channel'; channel: Channel } | { kind: 'tag'; tagId: string };

export type CustomerFilters = {
  scope: CustomerScope;
  language: (typeof customerLanguages)[number] | 'all';
  query: string;
  sort: CustomerSort;
};

export const defaultCustomerFilters: CustomerFilters = {
  scope: { kind: 'customers' },
  language: 'all',
  query: '',
  sort: 'last_order',
};

/** The list's query string for these filters (without cursor and limit). */
export function customerParams(filters: CustomerFilters): URLSearchParams {
  const params = new URLSearchParams();
  const { scope } = filters;
  // A channel or a tag narrows the customers, as in the menu.
  params.set('tab', scope.kind === 'channel' || scope.kind === 'tag' ? 'customers' : scope.kind);
  if (scope.kind === 'channel') params.set('channel', scope.channel);
  if (scope.kind === 'tag') params.set('tag', scope.tagId);
  if (filters.language !== 'all') params.set('language', filters.language);
  if (filters.query) params.set('q', filters.query);
  params.set('sort', filters.sort);
  return params;
}

export const customerKeys = {
  all: ['customers'] as const,
  list: (params: string) => [...customerKeys.all, 'list', params] as const,
  counts: () => [...customerKeys.all, 'counts'] as const,
  detail: (id: string) => [...customerKeys.all, 'detail', id] as const,
  duplicates: () => [...customerKeys.all, 'duplicates'] as const,
};

type Page = { items: CustomerSummary[]; nextCursor: string | null };

export function useCustomers(filters: CustomerFilters) {
  const params = customerParams(filters).toString();
  return useInfiniteQuery({
    queryKey: customerKeys.list(params),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams(params);
      query.set('limit', '30');
      if (pageParam) query.set('cursor', pageParam);
      return apiGet<Page>(`/api/v1/customers?${query}`);
    },
    getNextPageParam: (last) => last.nextCursor,
    // Keep the old rows while a new filter loads, so the table doesn't jump.
    placeholderData: keepPreviousData,
  });
}

export function useCustomerCounts() {
  return useQuery({
    queryKey: customerKeys.counts(),
    queryFn: () => apiGet<CustomerCounts>('/api/v1/customers/counts'),
  });
}

/** One customer with their totals; null when they don't exist (or are another workspace's, SEC-06). */
export function useCustomer(id: string) {
  return useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: async () => {
      try {
        return await apiGet<CustomerSummary>(`/api/v1/customers/${encodeURIComponent(id)}`);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

/** Owner and Admin download customers (docs/standards/permissions.md, `customers.export`); the API checks it again. */
export const canExportCustomers = (role: string | undefined) => role === 'owner' || role === 'admin';

/** Downloads the filtered customers as CSV (Owner and Admin); true when the server cut it at 5000 rows. */
export async function downloadCustomersCsv(filters: CustomerFilters): Promise<{ truncated: boolean }> {
  const response = await apiFetch(`/api/v1/customers/export.csv?${customerParams(filters)}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nihasdesk-customers.csv';
  link.click();
  // Some browsers start the download after the click returns; free the file a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
  return { truncated: response.headers.get('X-Export-Truncated') === 'true' };
}

/** Merge and dismiss are for Owner and Admin (docs/standards/permissions.md, ADR 0035); the API checks it again. */
export const canMergeCustomers = (role: string | undefined) => role === 'owner' || role === 'admin';

/** What two suggested contacts share. */
export type DuplicateMatch = 'email' | 'phone';

/** A suggested pair (ADR 0035 §2): `keep` is the older contact, the suggested one to keep. */
export type DuplicatePair = { keep: CustomerSummary; merge: CustomerSummary; matches: DuplicateMatch[] };

/** Possible duplicates; only asked for when the user may merge. */
export function useDuplicates(enabled: boolean) {
  return useQuery({
    queryKey: customerKeys.duplicates(),
    enabled,
    queryFn: async () => (await apiGet<{ items: DuplicatePair[] }>('/api/v1/customers/duplicates')).items,
  });
}

/** A merge or a dismissal changes the customers, the leads and (merge) the chats and orders. */
function useCustomerMutation<TArgs, TResult>(mutationFn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      void queryClient.invalidateQueries({ queryKey: leadKeys.all });
      void queryClient.invalidateQueries({ queryKey: inboxKeys.all });
      void queryClient.invalidateQueries({ queryKey: orderKeys.all });
    },
  });
}

/** "Not the same person": the pair is no longer suggested. */
export const useDismissDuplicate = () =>
  useCustomerMutation((contactIds: [string, string]) =>
    apiPost<undefined>('/api/v1/customers/duplicates/dismiss', { contactIds }),
  );

/** Moves everything of `mergeId` into `keepId` and deletes `mergeId`; returns the kept customer. */
export const useMergeContacts = () =>
  useCustomerMutation(({ keepId, mergeId }: { keepId: string; mergeId: string }) =>
    apiPost<CustomerSummary>(`/api/v1/customers/${encodeURIComponent(keepId)}/merge`, { mergeId }),
  );

/** Channels both contacts have; the API refuses those merges (owner decision, ADR 0035). */
export function sharedChannels(a: CustomerSummary, b: CustomerSummary): Channel[] {
  return a.channels.filter((channel) => b.channels.includes(channel));
}
