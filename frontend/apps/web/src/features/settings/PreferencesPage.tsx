import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { ThemeToggle } from '../../components/ThemeToggle';

/** Your own dashboard settings (ADR 0033): language and theme, moved here from the old top bar. */
export function PreferencesPage() {
  const { t } = useTranslation();

  return (
    <section aria-labelledby="preferences-heading" className="flex max-w-xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="preferences-heading" className="text-base font-semibold">
          {t('preferences.title')}
        </h2>
        <p className="text-sm text-secondary-foreground">{t('preferences.intro')}</p>
      </div>
      <div className="flex flex-col divide-y rounded-lg border">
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
    </section>
  );
}
