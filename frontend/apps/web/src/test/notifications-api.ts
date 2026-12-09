/**
 * A small, stateful fake of the Notifications API in its real JSON shapes (ADR 0036). Every app render
 * gets an empty one through fakeApi; tests that need notifications pass `notificationRoutes(...)`.
 * All people are fictional.
 */
import type {
  NotificationPreferences,
  NotificationType,
  TeamNotification,
} from '../features/notifications/types';
import { json } from './fake-api';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export function notification(
  id: string,
  type: NotificationType,
  minutes: number,
  extra: Partial<TeamNotification> = {},
): TeamNotification {
  const work = ['handoff', 'orderRequest', 'waitingTooLong', 'hotLead', 'followUpDue', 'aiReview'].includes(
    type,
  );
  return {
    id,
    type,
    requiresAction: work,
    forMe: false,
    conversationId: null,
    contactId: null,
    contactName: null,
    orderId: null,
    channel: null,
    actorUserId: null,
    actorName: null,
    detail: null,
    createdAt: minutesAgo(minutes),
    readAt: null,
    snoozedUntil: null,
    resolvedAt: null,
    resolvedByUserId: null,
    resolvedByName: null,
    escalatedAt: null,
    ...extra,
  };
}

/** Today's work and some of yesterday's, like the design canvas. */
export function seedNotifications(): TeamNotification[] {
  return [
    notification('n-sofia', 'handoff', 2, {
      conversationId: 'c-sofia',
      contactName: 'Sofia Conti',
      channel: 'instagram',
      forMe: true,
    }),
    notification('n-elena', 'waitingTooLong', 3, {
      conversationId: 'c-elena',
      contactName: 'Elena Ricci',
      channel: 'whatsapp',
      detail: minutesAgo(18),
    }),
    notification('n-giulia', 'orderRequest', 12, {
      conversationId: 'c-giulia',
      orderId: 'o-1',
      contactName: 'Giulia Rossi',
      channel: 'messenger',
      escalatedAt: minutesAgo(2),
    }),
    notification('n-marco-hot', 'hotLead', 25, {
      conversationId: 'c-marco',
      contactId: 'ct-marco',
      contactName: 'Marco Romano',
      channel: 'whatsapp',
    }),
    notification('n-marco-ai', 'aiReview', 52, {
      conversationId: 'c-marco',
      contactId: 'ct-marco',
      contactName: 'Marco Romano',
      channel: 'whatsapp',
    }),
    notification('n-mention', 'mention', 60, {
      conversationId: 'c-luca',
      contactName: 'Chiara Fontana',
      channel: 'messenger',
      actorName: 'Luca Neri',
      forMe: true,
    }),
    notification('n-paolo', 'handoff', 26 * 60, {
      conversationId: 'c-paolo',
      contactName: 'Paolo Greco',
      channel: 'website',
      readAt: minutesAgo(25 * 60),
      resolvedAt: minutesAgo(25 * 60),
      resolvedByName: 'Giada',
    }),
  ];
}

export function defaultPreferences(): NotificationPreferences {
  return {
    events: [],
    quietHours: { enabled: true, from: '22:00', to: '08:00', days: 'every' },
    timeZone: 'Europe/Rome',
    doNotDisturbUntil: null,
    missedUrgentEmail: true,
    dailySummaryEmail: true,
    dailySummaryAt: '08:30',
    showNamesOutside: true,
  };
}

type Handler = (body: unknown, url: URL) => Response;

/** Routes for fakeApi over `state`, which tests can read and change. */
export function notificationRoutes(
  state: { items: TeamNotification[]; preferences?: NotificationPreferences } = { items: [] },
): Record<string, Handler> {
  const preferences = (state.preferences ??= defaultPreferences());
  const now = () => Date.now();
  const snoozed = (n: TeamNotification) => !!n.snoozedUntil && Date.parse(n.snoozedUntil) > now();
  const open = (n: TeamNotification) => n.requiresAction && !n.resolvedAt && !snoozed(n);

  const routes: Record<string, Handler> = {
    'GET /api/v1/notifications': (_, url) => {
      const view = url.searchParams.get('view') ?? 'all';
      const type = url.searchParams.get('type');
      const unread = url.searchParams.get('unread');
      const forMe = url.searchParams.get('forMe') === 'true';
      const limit = Number(url.searchParams.get('limit') ?? 30);
      const items = [...state.items]
        .filter((n) =>
          view === 'open'
            ? open(n)
            : view === 'snoozed'
              ? !n.resolvedAt && snoozed(n)
              : view === 'resolved'
                ? !!n.resolvedAt
                : true,
        )
        .filter((n) => !type || n.type === type)
        .filter((n) => unread === null || (unread === 'true') === !n.readAt)
        .filter((n) => !forMe || n.forMe)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return json({ items: items.slice(0, limit), nextCursor: null });
    },
    'GET /api/v1/notifications/summary': () => {
      const awake = state.items.filter((n) => !snoozed(n));
      const midnight = new Date();
      midnight.setHours(0, 0, 0, 0);
      return json({
        unread: awake.filter((n) => !n.readAt).length,
        open: awake.filter(open).length,
        openForMe: awake.filter((n) => open(n) && n.forMe).length,
        snoozed: state.items.filter((n) => !n.resolvedAt && snoozed(n)).length,
        resolvedToday: state.items.filter(
          (n) => n.resolvedAt && Date.parse(n.resolvedAt) >= midnight.getTime(),
        ).length,
      });
    },
    'POST /api/v1/notifications/read': (body) => {
      const { ids, all, read = true } = body as { ids?: string[]; all?: boolean; read?: boolean };
      for (const n of state.items) {
        if (all || ids?.includes(n.id)) n.readAt = read ? new Date().toISOString() : null;
      }
      return new Response(null, { status: 204 });
    },
    'POST /api/v1/notifications/resolve': (body) => {
      const { ids } = body as { ids: string[] };
      let resolved = 0;
      for (const n of state.items) {
        if (ids.includes(n.id) && n.requiresAction && !n.resolvedAt) {
          n.resolvedAt = new Date().toISOString();
          n.resolvedByName = 'Md Yeakub';
          resolved++;
        }
      }
      return json({ resolved });
    },
    'GET /api/v1/notifications/preferences': () => json(preferences),
    'PUT /api/v1/notifications/do-not-disturb': (body) => {
      preferences.doNotDisturbUntil = (body as { until: string | null }).until;
      return json(preferences);
    },
  };

  for (const n of state.items) {
    routes[`PUT /api/v1/notifications/${n.id}/snooze`] = (body) => {
      n.snoozedUntil = (body as { until: string | null }).until;
      n.readAt ??= new Date().toISOString();
      return json(n);
    };
  }
  return routes;
}
