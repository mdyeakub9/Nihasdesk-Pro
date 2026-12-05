import { create } from 'zustand';

/** Client-only UI state. Server data belongs in TanStack Query, not here (ADR 0007). */
export type Theme = 'light' | 'dark';

type UiState = {
  /** Mobile navigation drawer; the sidebar is always visible on wide screens. */
  sidebarOpen: boolean;
  /** Wide screens: the floating sidebar shows icons only (ADR 0033). Session only, like the theme. */
  sidebarCollapsed: boolean;
  /**
   * Inbox, narrower than 1536px: the conversation's details open over the chat. From 1536px they
   * are always beside it. Session only.
   */
  detailsOpen: boolean;
  /** Starts from the system setting; not persisted until user preferences exist server side (SEC-14). */
  theme: Theme;
  notificationBannerDismissed: boolean;
  /** Owner reminder to turn on two-step sign-in (ADR 0015); session only. */
  mfaReminderDismissed: boolean;
  toggleSidebar: () => void;
  closeSidebar: () => void;
  toggleSidebarCollapsed: () => void;
  toggleDetails: () => void;
  setTheme: (theme: Theme) => void;
  dismissNotificationBanner: () => void;
  dismissMfaReminder: () => void;
};

function systemTheme(): Theme {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export const useUiStore = create<UiState>()((set) => ({
  sidebarOpen: false,
  sidebarCollapsed: false,
  detailsOpen: false,
  theme: systemTheme(),
  notificationBannerDismissed: false,
  mfaReminderDismissed: false,
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  closeSidebar: () => set({ sidebarOpen: false }),
  toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  toggleDetails: () => set((state) => ({ detailsOpen: !state.detailsOpen })),
  setTheme: (theme) => set({ theme }),
  dismissNotificationBanner: () => set({ notificationBannerDismissed: true }),
  dismissMfaReminder: () => set({ mfaReminderDismissed: true }),
}));
