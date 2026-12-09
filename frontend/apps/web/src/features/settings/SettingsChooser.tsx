import {
  Badge,
  cn,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@nihasdesk/ui';
import { Building2, ChevronRight, Store, UserRound, type LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSession } from '../session/useSession';
import { areas, visibleArea, type AreaKey } from './areas';

const icons: Record<AreaKey, LucideIcon> = { workspace: Store, profile: UserRound };

const optionClass =
  'flex items-center gap-3.5 rounded-xl border p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function Tile({ icon: Icon, muted = false }: { icon: LucideIcon; muted?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-xl',
        muted ? 'bg-subtle text-muted-foreground' : 'bg-selected text-primary',
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}

/**
 * What Settings in the sidebar opens first (Issue 183, design canvas "Settings · chooser"): which
 * settings to open. Render it inside a `Dialog`. `current` marks the area already open. After a
 * choice, focus stays on the new page instead of going back to the button that opened the chooser.
 */
export function SettingsChooserContent({
  current,
  onChoose,
}: {
  current?: AreaKey | undefined;
  onChoose: () => void;
}) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const chosen = useRef(false);
  const options = areas.flatMap((area) => {
    const first = visibleArea(area, session?.role).groups[0]?.sections[0];
    return first ? [{ key: area.key, to: `/settings/${first.to}` }] : [];
  });

  return (
    <DialogContent
      size="md"
      onOpenAutoFocus={() => {
        chosen.current = false;
      }}
      onCloseAutoFocus={(event) => {
        if (chosen.current) event.preventDefault();
      }}
    >
      <DialogHeader closeLabel={t('actions.close')}>
        <DialogTitle>{t('settings.chooser.title')}</DialogTitle>
        <DialogDescription>{t('settings.chooser.text')}</DialogDescription>
      </DialogHeader>
      <DialogBody className="pb-5.5">
        <ul className="flex flex-col gap-2.5">
          {options.map(({ key, to }) => (
            <li key={key} className="flex flex-col">
              <Link
                to={to}
                aria-current={current === key ? 'true' : undefined}
                onClick={() => {
                  chosen.current = true;
                  onChoose();
                }}
                className={cn(
                  optionClass,
                  'hover:border-brand-soft-border hover:bg-brand-softer',
                  current === key ? 'border-brand-soft-border bg-brand-softer' : 'bg-surface',
                )}
              >
                <Tile icon={icons[key]} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-bold">{t(`settings.areas.${key}.title`)}</span>
                  <span className="text-xs text-secondary-foreground">
                    {t(`settings.areas.${key}.text`, { workspace: session?.workspace.name })}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
          {/* Only the owner runs the organization; its pages need a backend first. */}
          {session?.role === 'owner' && (
            <li className={cn(optionClass, 'bg-subtle/60')}>
              <Tile icon={Building2} muted />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-sm font-bold text-secondary-foreground">
                  {t('settings.areas.organization.title')}
                  <Badge>{t('comingSoon.short')}</Badge>
                </span>
                <span className="text-xs text-secondary-foreground">
                  {t('settings.areas.organization.text')}
                </span>
              </span>
            </li>
          )}
        </ul>
      </DialogBody>
    </DialogContent>
  );
}
