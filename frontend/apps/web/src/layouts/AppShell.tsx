import { cn } from '@nihasdesk/ui';
import { useTranslation } from 'react-i18next';
import { Outlet, useMatches } from 'react-router';
import { NotificationPermissionBanner } from '../components/NotificationPermissionBanner';
import { useDocumentSettings } from '../components/useDocumentSettings';
import { MfaReminder } from '../features/account/MfaReminder';
import { OfflineBanner } from '../features/health/ApiStatus';
import { ReauthDialog } from '../features/account/ReauthDialog';
import { MentionAlert } from '../features/inbox/MentionAlert';
import { NotificationToast } from '../features/notifications/NotificationToast';
import { useInboxRealtime } from '../features/inbox/realtime';
import { OrderRequestAlert } from '../features/orders/OrderRequestAlert';
import { useUiStore } from '../stores/ui-store';
import { MobileBar } from './MobileBar';
import { NavRail } from './NavRail';

/** Routes whose page lays out its own panels on the canvas (the inbox); others get one panel. */
type ShellHandle = { panels?: boolean };

/**
 * The dashboard frame (ADR 0033): a warm grey canvas with a soft brand glow, the sidebar straight on
 * it, and the page in white rounded panels. No top bar; banners sit above the page as rounded strips.
 */
export function AppShell() {
  useInboxRealtime();
  const { t } = useTranslation();
  const panels = useMatches().some((match) => (match.handle as ShellHandle | undefined)?.panels);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  useDocumentSettings();

  return (
    <div className="canvas-glow flex h-dvh overflow-hidden">
      {sidebarOpen && (
        <button
          type="button"
          aria-label={t('nav.closeSidebar')}
          className="fixed inset-0 z-30 bg-overlay md:hidden"
          onClick={closeSidebar}
        />
      )}
      <aside
        id="app-sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-40 shrink-0 bg-background md:static md:block md:bg-transparent',
          sidebarOpen ? 'block' : 'hidden',
        )}
      >
        <NavRail />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileBar />
        <div className="flex flex-col gap-2 px-2 pt-2 empty:hidden">
          <OfflineBanner />
          <MfaReminder />
          <NotificationPermissionBanner />
        </div>
        <main className="flex min-h-0 flex-1 flex-col p-2">
          {panels ? (
            <Outlet />
          ) : (
            /* `relative` keeps absolute children (sr-only text, hidden inputs) inside this scroll panel.
               Without it they are placed against the page, and the whole window scrolls (Issue 166).
               A page with its own scroll box makes that box `relative` too. */
            <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto rounded-xl border bg-surface shadow-sm">
              <Outlet />
            </div>
          )}
        </main>
      </div>
      <ReauthDialog />
      <MentionAlert />
      <OrderRequestAlert />
      <NotificationToast />
    </div>
  );
}
