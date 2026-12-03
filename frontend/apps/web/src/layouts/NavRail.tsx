import { cn, initials, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@nihasdesk/ui';
import {
  Bell,
  ChartColumn,
  Inbox,
  LayoutGrid,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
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

/**
 * One entry: icon and label in a row. Collapsed (wide screens only), the label stays as
 * screen-reader text, so the link keeps its name, and a tooltip shows it on hover and focus.
 */
function SidebarLink({ to, label, icon: Icon, count, collapsed }: NavItem & { collapsed: boolean }) {
  const { t } = useTranslation();
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  const link = (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={closeSidebar}
      className={({ isActive }) =>
        cn(
          'relative flex h-8 items-center gap-2.5 rounded-md px-2 text-sm font-medium text-secondary-foreground hover:bg-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          collapsed && 'md:justify-center md:px-0',
          isActive && 'bg-selected text-selected-foreground hover:bg-selected hover:text-selected-foreground',
        )
      }
    >
      <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className={cn('flex-1 truncate', collapsed && 'md:sr-only')}>{t(label)}</span>
      {count !== undefined && count > 0 && (
        <span
          className={cn(
            'min-w-5 rounded-full bg-primary px-1.5 text-center text-2xs leading-4 font-semibold text-primary-foreground',
            collapsed && 'md:absolute md:-top-1 md:-right-1 md:min-w-4 md:px-1',
          )}
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </NavLink>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{t(label)}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The floating sidebar (ADR 0033): a white panel on the canvas with the workspace on top, pages in
 * the middle, and Settings, API status and the account menu at the foot. On wide screens it
 * collapses to icons only; on phones it is a drawer and always shows labels.
 */
export function NavRail() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { data: conversations = [] } = useConversations();
  const { data: notifications = [] } = useNotifications();
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleCollapsed = useUiStore((state) => state.toggleSidebarCollapsed);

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
    <TooltipProvider delayDuration={150}>
      <div
        className={cn(
          'flex h-full w-60 flex-col rounded-xl border bg-surface shadow-sm transition-[width] duration-200',
          collapsed && 'md:w-14',
        )}
      >
        <div className={cn('flex items-center gap-2 p-2', collapsed && 'md:flex-col')}>
          {session && (
            // Workspace switcher returns with multiple workspaces.
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground"
              >
                {initials(session.workspace.name)}
              </span>
              <span className={cn('truncate text-sm font-semibold', collapsed && 'md:sr-only')}>
                {session.workspace.name}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')}
            title={t(collapsed ? 'nav.expand' : 'nav.collapse')}
            aria-controls="app-sidebar"
            aria-expanded={!collapsed}
            className="hidden size-8 shrink-0 items-center justify-center rounded-md text-secondary-foreground hover:bg-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
        <nav
          aria-label={t('sidebar.navigation')}
          className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-1"
        >
          {main.map((item) => (
            <SidebarLink key={item.to} {...item} collapsed={collapsed} />
          ))}
          <div className="flex-1" />
          <SidebarLink to="/settings" label="nav.settings" icon={Settings} collapsed={collapsed} />
        </nav>
        <div className={cn('flex items-center gap-1 border-t p-2', collapsed && 'md:flex-col')}>
          <UserMenu collapsed={collapsed} />
          <ApiStatus />
        </div>
      </div>
    </TooltipProvider>
  );
}
