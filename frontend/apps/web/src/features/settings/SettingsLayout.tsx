import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@nihasdesk/ui';
import {
  BookOpen,
  Check,
  ChevronDown,
  MessageSquare,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useMatch } from 'react-router';
import { useSession } from '../session/useSession';
import type { Role } from '../session/types';

type Section = {
  to: string;
  /** Key under `settings.` for the label and under `settings.intros.` for the line under the title. */
  key: string;
  icon: LucideIcon;
  roles?: Role[];
};

/**
 * The settings menu (design canvas "Settings"), grouped by what a section belongs to. `roles` only
 * hides; the API decides. Organization, General and Profile join once they have a backend.
 */
const groups: { key: 'workspace' | 'profile'; sections: Section[] }[] = [
  {
    key: 'workspace',
    sections: [
      { to: 'team', key: 'team', icon: Users },
      { to: 'channels', key: 'channels', icon: MessageSquare, roles: ['owner', 'admin'] },
      { to: 'ai', key: 'ai', icon: Sparkles, roles: ['owner', 'admin'] },
      { to: 'knowledge', key: 'knowledge', icon: BookOpen },
      { to: 'saved-replies', key: 'savedReplies', icon: Zap },
    ],
  },
  {
    key: 'profile',
    sections: [
      { to: 'security', key: 'security', icon: Shield },
      { to: 'preferences', key: 'preferences', icon: SlidersHorizontal },
    ],
  },
];

function find(to: string | undefined) {
  for (const group of groups) {
    const section = group.sections.find((s) => s.to === to);
    if (section) return { group: group.key, section };
  }
  return undefined;
}

export function SettingsLayout() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const visible = groups
    .map((group) => ({
      ...group,
      sections: group.sections.filter(({ roles }) => !roles || (session && roles.includes(session.role))),
    }))
    .filter((group) => group.sections.length > 0);
  // The section in the menu, also on its sub-pages; the header only on the section's own page.
  const current = find(useMatch('/settings/:section/*')?.params.section);
  const page = find(useMatch('/settings/:section')?.params.section);
  const CurrentIcon = current?.section.icon;
  const currentLabel = current ? t(`settings.${current.section.key}`) : t('settings.sections');

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="flex shrink-0 flex-col gap-3 border-b bg-subtle/50 p-4 md:w-60 md:gap-4.5 md:overflow-y-auto md:border-r md:border-b-0 md:px-3 md:py-5.5">
        <h1 className="px-2.5 text-lg font-bold tracking-tight">{t('nav.settings')}</h1>

        <nav aria-label={t('settings.sections')} className="hidden flex-col gap-4.5 md:flex">
          {visible.map((group) => (
            <div
              key={group.key}
              role="group"
              aria-labelledby={`settings-group-${group.key}`}
              className="flex flex-col gap-0.5"
            >
              <h2
                id={`settings-group-${group.key}`}
                className="mb-1 px-2.5 text-2xs font-semibold tracking-wider text-muted-foreground uppercase"
              >
                {t(`settings.groups.${group.key}`)}
              </h2>
              {group.sections.map(({ to, key, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    cn(
                      'flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-secondary-foreground hover:bg-surface/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      isActive &&
                        'bg-surface font-semibold text-foreground shadow-sm ring-1 ring-foreground/5 hover:bg-surface',
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  {t(`settings.${key}`)}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {/* Phones: the same menu behind one button. Links in a menu, so moving through it never leaves the page. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="justify-between bg-surface md:hidden"
              aria-label={t('settings.current', { section: currentLabel })}
            >
              <span className="flex items-center gap-2">
                {CurrentIcon && <CurrentIcon aria-hidden="true" />}
                {currentLabel}
              </span>
              <ChevronDown aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width)">
            {visible.map((group) => (
              <DropdownMenuGroup key={group.key} aria-labelledby={`settings-menu-${group.key}`}>
                <DropdownMenuLabel id={`settings-menu-${group.key}`}>
                  {t(`settings.groups.${group.key}`)}
                </DropdownMenuLabel>
                {group.sections.map(({ to, key, icon: Icon }) => (
                  <DropdownMenuItem key={to} asChild>
                    <Link to={to} aria-current={current?.section.to === to ? 'page' : undefined}>
                      <Icon aria-hidden="true" />
                      <span className="flex-1">{t(`settings.${key}`)}</span>
                      {current?.section.to === to && <Check aria-hidden="true" />}
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* `relative` keeps hidden inputs and sr-only text inside this scroll box (see the product editor). */}
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="flex max-w-205 flex-col gap-5.5 px-4 pt-6 pb-10 md:px-9 md:pt-7 md:pb-12">
          {page && (
            <header>
              <p className="mb-1 text-xs font-semibold text-secondary-foreground">
                {t(`settings.groups.${page.group}`)}
              </p>
              <h2 className="text-xl font-bold tracking-tight">{t(`settings.${page.section.key}`)}</h2>
              <p className="mt-1 text-sm text-secondary-foreground">
                {t(`settings.intros.${page.section.key}`)}
              </p>
            </header>
          )}
          <Outlet />
        </div>
      </div>
    </div>
  );
}
