import { cn } from '@nihasdesk/ui';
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
import { isOpen, useNotifications } from '../features/notifications/api';
import { useUiStore } from '../stores/ui-store';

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
          'relative flex w-full flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-2xs font-medium text-secondary-foreground hover:bg-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isActive && 'bg-selected text-selected-foreground hover:bg-selected hover:text-selected-foreground',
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

/** Narrow icon rail (Intercom / ClickUp / Plane pattern); each page brings its own menu next to it. */
export function NavRail() {
  const { t } = useTranslation();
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
    <div className="flex h-full w-18 flex-col items-center overflow-y-auto border-r bg-surface py-3">
      <span
        aria-hidden="true"
        title={t('app.name')}
        className="mb-3 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground"
      >
        N
      </span>
      <nav aria-label={t('sidebar.navigation')} className="flex w-full flex-1 flex-col gap-1 px-2">
        {main.map((item) => (
          <RailLink key={item.to} {...item} />
        ))}
        <div className="flex-1" />
        <RailLink to="/settings" label="nav.settings" icon={Settings} />
      </nav>
    </div>
  );
}
