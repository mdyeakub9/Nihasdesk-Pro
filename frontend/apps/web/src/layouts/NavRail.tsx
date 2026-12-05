import { cn, initials, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@nihasdesk/ui';
import {
  Bell,
  ChevronsUpDown,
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
import { Link, NavLink, useMatch, useResolvedPath } from 'react-router';
import { Logo } from '../components/Logo';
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
 * The class is a plain string: the tooltip's Slot joins class names as strings and would turn
 * NavLink's class function into text.
 */
function SidebarLink({ to, label, icon: Icon, count, collapsed }: NavItem & { collapsed: boolean }) {
  const { t } = useTranslation();
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  const { pathname } = useResolvedPath(to);
  const isActive = useMatch({ path: pathname, end: to === '/' }) !== null;
  const link = (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={closeSidebar}
      className={cn(
        'relative flex h-8.5 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-secondary-foreground hover:bg-surface/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        collapsed && 'md:justify-center md:px-0',
        isActive &&
          'bg-surface font-semibold text-foreground shadow-sm ring-1 ring-foreground/5 hover:bg-surface hover:text-foreground',
      )}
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
 * The sidebar on the canvas (ADR 0033, design canvas): the NihasDesk logo and the workspace on top,
 * pages in the middle, Settings and the account menu at the foot. On wide screens it collapses to
 * icons only; on phones it is a drawer and always shows labels.
 */
export function NavRail() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { data: conversations = [] } = useConversations();
  const { data: notifications = [] } = useNotifications();
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleCollapsed = useUiStore((state) => state.toggleSidebarCollapsed);
  const closeSidebar = useUiStore((state) => state.closeSidebar);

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
          'flex h-full w-58 flex-col border-r transition-[width] duration-200',
          collapsed && 'md:w-14',
        )}
      >
        <div
          className={cn(
            'flex items-center justify-between gap-2 py-3.5 pr-2.5 pl-3',
            collapsed && 'md:flex-col md:px-0',
          )}
        >
          <Link
            to="/"
            onClick={closeSidebar}
            className="min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Logo hideWordmark={collapsed} />
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')}
            title={t(collapsed ? 'nav.expand' : 'nav.collapse')}
            aria-controls="app-sidebar"
            aria-expanded={!collapsed}
            className="hidden size-7 shrink-0 items-center justify-center rounded-md text-secondary-foreground hover:bg-surface/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {session && (
          <div className="px-2 pb-2">
            {/* Workspace switcher returns with multiple workspaces; for now it opens workspace settings. */}
            <Link
              to="/settings"
              onClick={closeSidebar}
              title={t('sidebar.workspaceSettings')}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg border bg-surface/55 p-1.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                collapsed && 'md:justify-center md:border-transparent md:bg-transparent md:px-0',
              )}
            >
              <span
                aria-hidden="true"
                className="flex size-6.5 shrink-0 items-center justify-center rounded-md bg-selected text-2xs font-bold text-selected-foreground"
              >
                {initials(session.workspace.name)}
              </span>
              <span
                className={cn('min-w-0 flex-1 truncate text-sm font-semibold', collapsed && 'md:sr-only')}
              >
                <span className="sr-only">{t('sidebar.workspaceSettings')}: </span>
                {session.workspace.name}
              </span>
              <ChevronsUpDown
                className={cn('size-3.5 shrink-0 text-secondary-foreground', collapsed && 'md:hidden')}
                aria-hidden="true"
              />
            </Link>
          </div>
        )}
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
        <div className={cn('mx-2 flex border-t py-2', collapsed && 'md:justify-center')}>
          <UserMenu collapsed={collapsed} />
          <ApiStatus />
        </div>
      </div>
    </TooltipProvider>
  );
}
