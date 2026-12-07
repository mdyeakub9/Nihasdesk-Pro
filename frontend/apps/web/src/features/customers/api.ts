import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ApiError, apiFetch, apiGet } from '../../lib/api';
import type { Channel } from '../inbox/types';
import type { Tag } from '../leads/api';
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
