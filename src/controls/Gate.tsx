import { useAppContext } from '../AppContext';
import { SignInLink } from '../header/Account';
import { useI18n } from '../i18n/I18nProvider';
import { PlayRecording } from './PlayRecording';

/** In place of the live controls for a visitor, or a person without the permission: why, the way in, and the recording (DASH-17). */
export function Gate() {
  const { t } = useI18n();
  const { config, session } = useAppContext();
  const { user, ended } = session;
  if (user === undefined) return <p className="panel-waiting">{t('panel.waiting')}</p>;
  const why = user ? 'gate.no_permission' : ended ? 'gate.ended' : config.authUrl ? 'gate.visitor' : 'gate.no_auth';
  return (
    <>
      <p className="gate-why">{t(why)}</p>
      <PlayRecording>{user ? null : <SignInLink className="btn btn-primary" />}</PlayRecording>
    </>
  );
}
