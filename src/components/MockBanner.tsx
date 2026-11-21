import { Film } from 'lucide-react';
import { useAppContext } from '../AppContext';
import { useI18n } from '../i18n/I18nProvider';

export function MockBanner() {
  const { t } = useI18n();
  const { config } = useAppContext();
  return (
    <div className="mock-banner" role="status">
      <Film size={16} aria-hidden="true" />
      <span>{t('mock.notice')}</span>
      {config.mockRate !== 1 ? <span>{t('mock.rate', { rate: config.mockRate })}</span> : null}
    </div>
  );
}
