import { useState } from 'react';
import { useAppContext } from '../AppContext';
import { SignInLink } from '../header/Account';
import { useI18n } from '../i18n/I18nProvider';

/** In place of the live controls for a visitor, or a person without the permission: why, the way in, and the recording (DASH-17). */
export function Gate() {
  const { t } = useI18n();
  const { config, session, play } = useAppContext();
  const [loading, setLoading] = useState<boolean | 'failed'>(false);
  const { user, ended } = session;
  if (user === undefined) return <p className="panel-waiting">{t('panel.waiting')}</p>;
  const why = user ? 'gate.no_permission' : ended ? 'gate.ended' : config.authUrl ? 'gate.visitor' : 'gate.no_auth';
  return (
    <>
      <p className="gate-why">{t(why)}</p>
      <div className="control-row">
        {user ? null : <SignInLink className="btn btn-primary" />}
        <button
          type="button"
          className="btn"
          aria-disabled={loading === true || undefined}
          onClick={() => {
            if (loading === true) return;
            setLoading(true);
            void play().then((playing) => {
              if (!playing) setLoading('failed');
            });
          }}
        >
          {t('recording.play')}
        </button>
      </div>
      <p className="control-hint" role="status" data-tone={loading === 'failed' ? 'bad' : undefined}>
        {loading === true ? t('recording.loading') : loading === 'failed' ? t('recording.failed') : null}
      </p>
    </>
  );
}
