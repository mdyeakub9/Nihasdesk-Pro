import { create } from 'zustand';
import { notificationTypes, type NotificationType } from './types';

/**
 * Work that needs a person and came in while the dashboard is open (design canvas "Notifications bell").
 * The hub sends the ID and type only; the toast reads the rest through the API. Mentions and order
 * requests keep their own alerts, so they are not toasted twice.
 */
const toasted = new Set<NotificationType>(['handoff', 'waitingTooLong', 'hotLead', 'followUpDue']);

type Toast = { id: string; type: NotificationType };

type ToastState = {
  latest: Toast | null;
  received: (event: { notificationId?: unknown; type?: unknown }) => void;
  dismiss: () => void;
};

export const useNotificationToastStore = create<ToastState>()((set) => ({
  latest: null,
  received: (event) => {
    const type = notificationTypes.find((t) => t === event?.type);
    if (typeof event?.notificationId === 'string' && type && toasted.has(type)) {
      set({ latest: { id: event.notificationId, type } });
    }
  },
  dismiss: () => set({ latest: null }),
}));
