import { supportedLanguages } from '@nihasdesk/i18n';
import { Select } from '@nihasdesk/ui';
import { useTranslation } from 'react-i18next';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

  return (
    <Select
      aria-label={t('language.label')}
      className="w-auto"
      value={i18n.resolvedLanguage ?? 'en'}
      onValueChange={(language) => void i18n.changeLanguage(language)}
      options={supportedLanguages.map((language) => ({ value: language, label: t(`language.${language}`) }))}
    />
  );
}
