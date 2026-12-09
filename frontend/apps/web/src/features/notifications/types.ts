import type { Channel } from '../inbox/types';

/** Every type the notification center raises (ADR 0036). */
export const notificationTypes = [
  'handoff',
  'orderRequest',
  'waitingTooLong',
  'hotLead',
  'followUpDue',
  'aiReview',
  'mention',
  'assigned',
] as const;
export type NotificationType = (typeof notificationTypes)[number];

/**
 * One notification as the API sends it: IDs, names and times, never text from chats, notes or the AI
 * (SEC-37). The dashboard writes the words in the member's language. Read and snooze are this member's;
 * resolved is the team's.
 */
export type TeamNotification = {
  id: string;
  type: NotificationType;
  /** Work for a person (handoff, order request …); false for read-only news (mention, assigned). */
  requiresAction: boolean;
  /** For this member alone; false = for the whole team. */
  forMe: boolean;
  conversationId: string | null;
  contactId: string | null;
  contactName: string | null;
  orderId: string | null;
  channel: Channel | null;
  actorUserId: string | null;
  actorName: string | null;
  /** Waiting too long: when the wait started (ISO). */
  detail: string | null;
  createdAt: string;
  readAt: string | null;
  snoozedUntil: string | null;
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  resolvedByName: string | null;
  /** When the owner (or owner and admins) were alerted because nobody read it in time. */
  escalatedAt: string | null;
};

export type NotificationSummary = {
  unread: number;
  /** Needs a person, for the team or this member, not snoozed. */
  open: number;
  openForMe: number;
  snoozed: number;
  resolvedToday: number;
};

export type NotificationView = 'open' | 'snoozed' | 'resolved' | 'all';

/** What a list asks the API for; every field optional. */
export type NotificationFilter = {
  view?: NotificationView;
  type?: NotificationType;
  unread?: boolean;
  forMe?: boolean;
};

/** The member's own alert settings (ADR 0036 §8); the page shows them, Settings changes them. */
export type NotificationPreferences = {
  events: { type: NotificationType; inApp: boolean; push: boolean; email: boolean; sound: boolean }[];
  quietHours: { enabled: boolean; from: string; to: string; days: 'every' | 'weekdays' | 'weekends' };
  timeZone: string;
  doNotDisturbUntil: string | null;
  missedUrgentEmail: boolean;
  dailySummaryEmail: boolean;
  dailySummaryAt: string;
  showNamesOutside: boolean;
};
