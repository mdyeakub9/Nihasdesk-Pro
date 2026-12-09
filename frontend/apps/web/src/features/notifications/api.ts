import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from '../../lib/api';
import type {
  NotificationFilter,
  NotificationPreferences,
  NotificationSummary,
  TeamNotification,
} from './types';

/*
 * The notification center (PRD 4.10, ADR 0036). Live events only say that something changed; every
 * list and count is read again from the API, so the bell, the page and the sidebar always agree.
 */

type Page = { items: TeamNotification[]; nextCursor: string | null };

const base = '/api/v1/notifications';

export const notificationKeys = {
  all: ['notifications'] as const,
  summary: () => [...notificationKeys.all, 'summary'] as const,
  list: (filter: NotificationFilter, pageSize: number) =>
    [...notificationKeys.all, 'list', filter, pageSize] as const,
  preferences: () => [...notificationKeys.all, 'preferences'] as const,
};

/** Unread, open, open for me, snoozed and resolved today, for the bell, the sidebar and the page. */
export function useNotificationSummary() {
  return useQuery({
    queryKey: notificationKeys.summary(),
    queryFn: () => apiGet<NotificationSummary>(`${base}/summary`),
  });
}

/** Newest first, page by page. */
export function useNotificationPages(filter: NotificationFilter, pageSize = 30) {
  return useInfiniteQuery({
    queryKey: notificationKeys.list(filter, pageSize),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(pageSize) });
      if (filter.view) params.set('view', filter.view);
      if (filter.type) params.set('type', filter.type);
      if (filter.unread !== undefined) params.set('unread', String(filter.unread));
      if (filter.forMe) params.set('forMe', 'true');
      if (pageParam) params.set('cursor', pageParam);
      return apiGet<Page>(`${base}?${params}`);
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function usePreferences() {
  return useQuery({
    queryKey: notificationKeys.preferences(),
    queryFn: () => apiGet<NotificationPreferences>(`${base}/preferences`),
  });
}

/** After any change every notification list and count is read again. */
function useNotificationMutation<T, R = unknown>(mutationFn: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkRead() {
  return useNotificationMutation(({ ids, read = true }: { ids: string[]; read?: boolean }) =>
    apiPost(`${base}/read`, { ids, read }),
  );
}

export function useMarkAllRead() {
  return useNotificationMutation(() => apiPost(`${base}/read`, { all: true }));
}

export function useResolveNotifications() {
  return useNotificationMutation((ids: string[]) =>
    apiPost<{ resolved: number }>(`${base}/resolve`, { ids }),
  );
}

/** `until` null brings it back now. */
export function useSnooze() {
  return useNotificationMutation(({ id, until }: { id: string; until: string | null }) =>
    apiPut(`${base}/${encodeURIComponent(id)}/snooze`, { until }),
  );
}

/** `until` null ends do not disturb. */
export function useDoNotDisturb() {
  return useNotificationMutation((until: string | null) => apiPut(`${base}/do-not-disturb`, { until }));
}

export const isUnread = (n: TeamNotification) => !n.readAt;

/** Still needs a person: work that is not resolved. */
export const isOpen = (n: TeamNotification) => n.requiresAction && !n.resolvedAt;

export const isSnoozed = (n: TeamNotification, now = Date.now()) =>
  !!n.snoozedUntil && Date.parse(n.snoozedUntil) > now;

/** Do not disturb is on until this time, or null. */
export function doNotDisturbUntil(preferences: NotificationPreferences | undefined, now = Date.now()) {
  const until = preferences?.doNotDisturbUntil;
  return until && Date.parse(until) > now ? until : null;
}
