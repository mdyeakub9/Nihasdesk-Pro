import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { ThemeToggle } from '../../components/ThemeToggle';

/**
 * Your own dashboard settings (ADR 0033, design canvas "Settings"): language and theme, as rows of
 * one card like Security. The page's title and intro are in the settings header.
 */
export function PreferencesPage() {
  const { t } = useTranslation();
  const rows = [
    { label: t('language.label'), hint: t('preferences.languageHint'), control: <LanguageSwitcher /> },
    { label: t('theme.label'), hint: t('preferences.themeHint'), control: <ThemeToggle /> },
  ];

  return (
    <div className="flex flex-col rounded-lg border bg-surface">
      {rows.map(({ label, hint, control }) => (
        <div key={label} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b p-4 last:border-b-0">
          <div className="flex min-w-60 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold">{label}</span>
            <span className="text-xs text-secondary-foreground">{hint}</span>
          </div>
          {control}
        </div>
      ))}
    </div>
  );
}
