import { Film } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

export function MockBanner() {
  const { t } = useI18n();
  return (
    <div className="mock-banner" role="status">
      <Film size={16} aria-hidden="true" />
      <span>{t('mock.notice')}</span>
    </div>
  );
}
