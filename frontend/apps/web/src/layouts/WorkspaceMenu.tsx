import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  initials,
} from '@nihasdesk/ui';
import { ChevronsUpDown, Settings, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSession } from '../features/session/useSession';
import { can } from '../features/team/permissions';
import { useUiStore } from '../stores/ui-store';

/**
 * The workspace box at the top of the sidebar and its menu (design canvas "Dropdowns"): Workspace
 * settings and, for those who may, Invite people. Organization items and switching workspaces come
 * with the organization pages and agency mode (ADR 0003).
 */
export function WorkspaceMenu({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const closeSidebar = useUiStore((state) => state.closeSidebar);

  if (!session) return null;
  const name = session.workspace.name;

  return (
    <DropdownMenu>
      {/* The name starts with what the menu is and contains the visible workspace name (WCAG 2.5.3). */}
      <DropdownMenuTrigger
        aria-label={`${t('sidebar.workspaceMenu')}: ${name}`}
        title={collapsed ? name : undefined}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-lg border bg-surface/55 p-1.5 text-left hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-surface',
          collapsed && 'md:justify-center md:border-transparent md:bg-transparent md:px-0',
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-6.5 shrink-0 items-center justify-center rounded-md bg-selected text-2xs font-bold text-selected-foreground"
        >
          {initials(name)}
        </span>
        <span className={cn('min-w-0 flex-1 truncate text-sm font-semibold', collapsed && 'md:sr-only')}>
          {name}
        </span>
        <ChevronsUpDown
          className={cn('size-3.5 shrink-0 text-secondary-foreground', collapsed && 'md:hidden')}
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={collapsed ? 'right' : 'bottom'} align="start">
        <DropdownMenuLabel>{t('sidebar.workspace')}</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link to="/settings" onClick={closeSidebar}>
            <Settings aria-hidden="true" />
            {t('sidebar.workspaceSettings')}
          </Link>
        </DropdownMenuItem>
        {can(session.role, 'invite') && (
          <DropdownMenuItem asChild>
            <Link to="/settings/team" onClick={closeSidebar}>
              <UserPlus aria-hidden="true" />
              {t('sidebar.invitePeople')}
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
