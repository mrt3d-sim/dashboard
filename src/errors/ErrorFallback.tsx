import { RotateCw, TriangleAlert } from 'lucide-react';
import { DisclaimerBar } from '../components/DisclaimerBar';
import { StatusBadge } from '../components/StatusBadge';
import { BrandMark } from '../header/BrandMark';
import { ThemeMenu } from '../header/ThemeMenu';
import { LanguageMenu } from '../i18n/LanguageMenu';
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
  return (
    <>
      <header className="head">
        <div className="header">
          <span className="brand">
            <BrandMark />
          </span>
          <span className="header-spacer" />
          <LanguageMenu />
          <ThemeMenu />
        </div>
      </header>
      <main className="crash-main">
        <ErrorNotice messageKey="error.app" />
      </main>
      <DisclaimerBar fixed />
    </>
  );
}
