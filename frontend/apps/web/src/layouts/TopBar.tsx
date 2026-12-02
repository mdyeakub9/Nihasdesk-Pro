import { Avatar, Badge, Button } from '@nihasdesk/ui';
import { LogOut, Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeToggle } from '../components/ThemeToggle';
import { ApiStatus } from '../features/health/ApiStatus';
import { useLogout, useSession } from '../features/session/useSession';
import { useUiStore } from '../stores/ui-store';

/** Slim top bar: workspace on the left; status, preferences and the signed-in person on the right. */
export function TopBar() {
  const { t } = useTranslation();
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const { data: session } = useSession();
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-surface px-3 md:px-4">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={toggleSidebar}
        aria-expanded={sidebarOpen}
        aria-controls="app-sidebar"
        aria-label={t('nav.toggleSidebar')}
      >
        <Menu aria-hidden="true" />
      </Button>
      {session && (
        <div className="flex min-w-0 items-center gap-2">
          {/* Workspace switcher returns with multiple workspaces. */}
          <Avatar name={session.workspace.name} />
          <span className="truncate text-sm font-semibold">{session.workspace.name}</span>
        </div>
      )}
      <div className="flex-1" />
      {session && (
        <Badge tone="success" className="hidden sm:inline-flex">
          {t('sidebar.onDuty')}
        </Badge>
      )}
      <LanguageSwitcher />
      <ThemeToggle />
      <ApiStatus />
      {session && (
        <div className="flex items-center gap-2 border-l pl-2 md:pl-3">
          <Avatar name={session.user.name} />
          <div className="hidden min-w-0 flex-col md:flex">
            <span className="truncate text-xs font-medium">{session.user.name}</span>
            <span className="text-2xs text-muted-foreground">{t(`roles.${session.role}`)}</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('auth.logout')}
            title={t('auth.logout')}
            disabled={logout.isPending}
            onClick={() =>
              logout.mutate(undefined, { onSettled: () => void navigate('/login', { replace: true }) })
            }
          >
            <LogOut aria-hidden="true" />
          </Button>
        </div>
      )}
    </header>
  );
}
