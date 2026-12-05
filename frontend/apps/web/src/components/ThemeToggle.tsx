import { cn } from '@nihasdesk/ui';
import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useUiStore, type Theme } from '../stores/ui-store';

const options: { value: Theme; icon: typeof Sun }[] = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
];

/**
 * Light or dark, as a segmented control (design canvas "Settings"): a grey track with the chosen
 * side on a white card. The word always shows, so each button keeps its name on phones too.
 */
export function ThemeToggle() {
  const { t } = useTranslation();
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);

  return (
    <div role="group" aria-label={t('theme.label')} className="flex gap-0.5 rounded-lg bg-subtle p-0.75">
      {options.map(({ value, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => setTheme(value)}
          className={cn(
            'flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-secondary-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            theme === value && 'bg-surface text-foreground shadow-sm',
          )}
        >
          <Icon className="size-3.5" aria-hidden="true" />
          {t(`theme.${value}`)}
        </button>
      ))}
    </div>
  );
}
