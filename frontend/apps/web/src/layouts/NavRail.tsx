import {
  cn,
  Dialog,
  DialogTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@nihasdesk/ui';
import {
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
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useMatch, useResolvedPath } from 'react-router';
import { Logo } from '../components/Logo';
import { countByView } from '../features/inbox/filters';
import { useConversations } from '../features/inbox/api';
import { ApiStatus } from '../features/health/ApiStatus';
import { NotificationBell } from '../features/notifications/NotificationBell';
import { findSection } from '../features/settings/areas';
import { SettingsChooserContent } from '../features/settings/SettingsChooser';
import { useUiStore } from '../stores/ui-store';
import { SidebarItemContent } from './sidebarItem';
import { sidebarItemClass } from './sidebarItemClass';
import { UserMenu } from './UserMenu';
import { WorkspaceMenu } from './WorkspaceMenu';

type NavItem = { to: string; label: string; icon: LucideIcon; count?: number };

/**
 * One entry: icon and label in a row. Collapsed (wide screens only), the label stays as
 * screen-reader text, so the link keeps its name, and a tooltip shows it on hover and focus.
 * The class is a plain string: the tooltip's Slot joins class names as strings and would turn
 * NavLink's class function into text.
 */
function SidebarLink({ to, label, icon, count, collapsed }: NavItem & { collapsed: boolean }) {
  const { t } = useTranslation();
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  const { pathname } = useResolvedPath(to);
  const isActive = useMatch({ path: pathname, end: to === '/' }) !== null;
  const link = (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={closeSidebar}
      className={sidebarItemClass(collapsed, isActive)}
    >
      <SidebarItemContent icon={icon} label={t(label)} count={count} collapsed={collapsed} />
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
 * Settings opens the chooser first (Issue 183): Workspace, Profile or Organization settings. So the
 * entry is a button that opens a dialog, lit while a settings page is open.
 */
function SettingsEntry({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const closeSidebar = useUiStore((state) => state.closeSidebar);
  const section = useMatch('/settings/:section/*')?.params.section;
  const onSettings = section !== undefined;
  const trigger = (
    <DialogTrigger className={sidebarItemClass(collapsed, onSettings || open)}>
      <SidebarItemContent icon={Settings} label={t('nav.settings')} collapsed={collapsed} />
    </DialogTrigger>
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="right">{t('nav.settings')}</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <SettingsChooserContent
        current={findSection(section)?.area}
        onChoose={() => {
          setOpen(false);
          closeSidebar();
        }}
      />
    </Dialog>
  );
}

/**
 * The sidebar on the canvas (ADR 0033, design canvas): the NihasDesk logo and the workspace on top,
 * pages in the middle, Settings and the account menu at the foot. On wide screens it collapses to
 * icons only; on phones it is a drawer and always shows labels.
 */
export function NavRail() {
  const { t } = useTranslation();
  const { data: conversations = [] } = useConversations();
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleCollapsed = useUiStore((state) => state.toggleSidebarCollapsed);
  const closeSidebar = useUiStore((state) => state.closeSidebar);

  const main: NavItem[] = [
    { to: '/', label: 'nav.overview', icon: LayoutGrid },
    { to: '/inbox', label: 'nav.inbox', icon: Inbox, count: countByView(conversations).open },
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
        <div className="px-2 pb-2">
          <WorkspaceMenu collapsed={collapsed} />
        </div>
        <nav
          aria-label={t('sidebar.navigation')}
          className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-1"
        >
          {main.map((item) => (
            <Fragment key={item.to}>
              <SidebarLink {...item} collapsed={collapsed} />
              {/* The bell opens its panel next to the sidebar; "See all" leads to the page. */}
              {item.to === '/inbox' && <NotificationBell collapsed={collapsed} />}
            </Fragment>
          ))}
          <div className="flex-1" />
          <SettingsEntry collapsed={collapsed} />
        </nav>
        <div className={cn('mx-2 flex border-t py-2', collapsed && 'md:justify-center')}>
          <UserMenu collapsed={collapsed} />
          <ApiStatus />
        </div>
      </div>
    </TooltipProvider>
  );
}
