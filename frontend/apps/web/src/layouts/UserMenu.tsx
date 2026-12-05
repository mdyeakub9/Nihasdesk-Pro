import {
  Avatar,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@nihasdesk/ui';
import { LogOut, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { ApiStatusDot } from '../features/health/ApiStatus';
import { useLogout, useSession } from '../features/session/useSession';
import { useUiStore } from '../stores/ui-store';

/**
 * The signed-in person's menu at the foot of the sidebar (ADR 0033, design canvas "Dropdowns"): who
 * you are, on duty, Preferences, a quick light/dark switch and sign out. Language lives in Preferences.
 */
export function UserMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const logout = useLogout();
  const navigate = useNavigate();
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const closeSidebar = useUiStore((state) => state.closeSidebar);

  if (!session) return null;
  const dark = theme === 'dark';

  return (
    <DropdownMenu>
      {/* The visible name is part of the button's name (WCAG 2.5.3); collapsed, it stays as screen-reader text. */}
      <DropdownMenuTrigger
        className={cn(
          'flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left hover:bg-surface/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          collapsed && 'md:flex-none md:justify-center',
        )}
      >
        <Avatar name={session.user.name} badge={<ApiStatusDot />} />
        <span className="sr-only">{t('userMenu.open')}</span>
        <span className={cn('flex min-w-0 flex-col', collapsed && 'md:sr-only')}>
          <span className="truncate text-xs font-semibold">{session.user.name}</span>
          <span className="truncate text-2xs text-secondary-foreground">
            {t(`roles.${session.role}`)} · {t('sidebar.onDuty')}
          </span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end">
        {/* Who you are (design canvas "Dropdowns"): name, email, then on duty and the role. */}
        <div className="flex items-center gap-2.5 px-2.5 pt-2 pb-1.5">
          <Avatar name={session.user.name} size="md" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-bold">{session.user.name}</span>
            <span className="truncate text-xs text-secondary-foreground">{session.user.email}</span>
          </span>
        </div>
        <p className="flex items-center gap-1.5 px-2.5 pb-2 text-xs text-secondary-foreground">
          <span aria-hidden="true" className="size-2 rounded-full bg-success-foreground" />
          <span>{t('sidebar.onDuty')}</span>
          <span aria-hidden="true">·</span>
          <span>{t(`roles.${session.role}`)}</span>
        </p>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings/preferences" onClick={closeSidebar}>
            <SlidersHorizontal aria-hidden="true" />
            {t('settings.preferences')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme(dark ? 'light' : 'dark')}>
          {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          {t(dark ? 'userMenu.lightMode' : 'userMenu.darkMode')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={logout.isPending}
          onSelect={() =>
            logout.mutate(undefined, { onSettled: () => void navigate('/login', { replace: true }) })
          }
        >
          <LogOut aria-hidden="true" />
          {t('auth.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
