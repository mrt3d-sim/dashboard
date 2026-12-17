import { Film, WifiOff } from 'lucide-react';
import { useAppContext } from '../AppContext';
import { useControlsOff } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { IncidentControls } from './IncidentControls';
import { TimeControls } from './TimeControls';

/** Why every control is off: a recording, or no connection (DESIGN "Controls panel"). */
function OffNote() {
  const { t } = useI18n();
  const { config } = useAppContext();
  const off = useControlsOff();
  if (off === null) return null;
  if (off === 'offline') {
    return (
      <div className="off-note" data-tone="bad">
        <WifiOff size={16} aria-hidden="true" />
        <p>{t('control.offline')}</p>
      </div>
    );
  }
  return (
    <div className="off-note">
      <Film size={16} aria-hidden="true" />
      <p>
        {t('mock.notice')}
        {config.mockRate !== 1 ? <> {t('mock.rate', { rate: config.mockRate })}</> : null}
      </p>
    </div>
  );
}

export function ControlsPanel() {
  const { t } = useI18n();
  return (
    <div className="controls-body">
      <OffNote />
      <TimeControls />
      <h3 className="control-subhead">{t('control.incidents')}</h3>
      <IncidentControls />
    </div>
  );
}

export function IncidentPanel() {
  return (
    <div className="controls-body">
      <OffNote />
      <IncidentControls />
    </div>
  );
}
