import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { ThemeToggle } from '../../components/ThemeToggle';

/**
 * Your own dashboard settings (ADR 0033): language and theme, moved here from the old top bar.
 * The page's title and intro are in the settings header.
 */
export function PreferencesPage() {
  const { t } = useTranslation();

  return (
    <div className="flex max-w-xl flex-col divide-y rounded-lg border">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">{t('language.label')}</span>
          <span className="text-xs text-secondary-foreground">{t('preferences.languageHint')}</span>
        </div>
        <LanguageSwitcher />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">{t('theme.label')}</span>
          <span className="text-xs text-secondary-foreground">{t('preferences.themeHint')}</span>
        </div>
        <ThemeToggle />
      </div>
    </div>
  );
}
