import { RotateCw, TriangleAlert } from 'lucide-react';
import logo from '../assets/brand/logo-white.png';
import { DisclaimerBar } from '../components/DisclaimerBar';
import { StatusBadge } from '../components/StatusBadge';
import { LanguageToggle } from '../i18n/LanguageToggle';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

function ErrorNotice({ messageKey }: { messageKey: MessageKey }) {
  const { t } = useI18n();
  return (
    <div className="error-notice" role="alert">
      <StatusBadge tone="bad" icon={TriangleAlert} label={t('error.status')} />
      <p>{t(messageKey)}</p>
      <button type="button" className="btn error-reload" onClick={() => location.reload()}>
        <RotateCw size={14} aria-hidden="true" />
        {t('error.reload')}
      </button>
    </div>
  );
}

export function PanelCrash() {
  return <ErrorNotice messageKey="error.panel" />;
}

/** Store-free on purpose: the full Header needs the store and app context, either of which may be what failed. */
export function CrashScreen() {
  const { t } = useI18n();
  return (
    <>
      <header className="app-header">
        <div className="sign-band">
          <div className="sign-brand">
            <img src={logo} alt={t('brand.logo_alt')} height={20} />
            <span className="sign-divider" aria-hidden="true" />
            <span className="sign-title">{t('app.title')}</span>
          </div>
          <div className="sign-status">
            <LanguageToggle />
          </div>
        </div>
        <div className="queue-rule" />
        <DisclaimerBar />
      </header>
      <main className="crash-main">
        <ErrorNotice messageKey="error.app" />
      </main>
    </>
  );
}
