import { cn, initials } from '@nihasdesk/ui';
import {
  Bell,
  ChartColumn,
  Inbox,
  LayoutGrid,
  Package,
  Settings,
  ShoppingBag,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { countByView } from '../features/inbox/filters';
import { useConversations } from '../features/inbox/api';
import { ApiStatus } from '../features/health/ApiStatus';
import { isOpen, useNotifications } from '../features/notifications/api';
import { useSession } from '../features/session/useSession';
import { useUiStore } from '../stores/ui-store';
import { UserMenu } from './UserMenu';

type NavItem = { to: string; label: string; icon: LucideIcon; count?: number };

/** One rail entry: icon with a short visible label under it (ADR 0033), so the link name is always on screen. */
function RailLink({ to, label, icon: Icon, count }: NavItem) {
  const { t } = useTranslation();
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={closeSidebar}
      className={({ isActive }) =>
        cn(
          'relative flex w-full flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-2xs font-medium text-secondary-foreground hover:bg-surface/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          // On the grey canvas the current page is a small white card (Intercom pattern).
          isActive &&
            'bg-surface text-selected-foreground shadow-sm hover:bg-surface hover:text-selected-foreground',
        )
      }
    >
      <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="w-full truncate text-center">{t(label)}</span>
      {count !== undefined && count > 0 && (
        <span className="absolute top-0.5 right-2 min-w-4 rounded-full bg-primary px-1 text-center text-2xs leading-4 font-semibold text-primary-foreground">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </NavLink>
  );
}

/**
 * Narrow icon rail on the canvas (Intercom / ClickUp / Plane pattern): the workspace on top, pages
 * in the middle, Settings, API status and the account menu at the foot. There is no top bar.
 */
export function NavRail() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { data: conversations = [] } = useConversations();
  const { data: notifications = [] } = useNotifications();

  const main: NavItem[] = [
    { to: '/', label: 'nav.overview', icon: LayoutGrid },
    { to: '/inbox', label: 'nav.inbox', icon: Inbox, count: countByView(conversations).open },
    {
      to: '/notifications',
      label: 'nav.notifications',
      icon: Bell,
      count: notifications.filter(isOpen).length,
    },
    { to: '/orders', label: 'nav.orders', icon: ShoppingBag },
    { to: '/leads', label: 'nav.leads', icon: Target },
    { to: '/customers', label: 'nav.customers', icon: Users },
    { to: '/products', label: 'nav.products', icon: Package },
    { to: '/analytics', label: 'nav.analytics', icon: ChartColumn },
  ];

  return (
    <div className="flex h-full w-18 flex-col items-center overflow-y-auto py-3">
      {session && (
        // Workspace switcher returns with multiple workspaces.
        <span
          title={session.workspace.name}
          className="mb-3 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground"
        >
          <span aria-hidden="true">{initials(session.workspace.name)}</span>
          <span className="sr-only">{session.workspace.name}</span>
        </span>
      )}
      <nav aria-label={t('sidebar.navigation')} className="flex w-full flex-1 flex-col gap-1 px-2">
        {main.map((item) => (
          <RailLink key={item.to} {...item} />
        ))}
        <div className="flex-1" />
        <RailLink to="/settings" label="nav.settings" icon={Settings} />
      </nav>
      <div className="mt-2 flex flex-col items-center gap-1">
        <ApiStatus />
        <UserMenu />
      </div>
    </div>
  );
}
