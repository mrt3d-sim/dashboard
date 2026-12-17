import { Film } from 'lucide-react';
import { useAppContext } from '../AppContext';
import { useRecording } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { IncidentControls } from './IncidentControls';
import { TimeControls } from './TimeControls';

/** Why every control is off in a recording (DESIGN "Controls panel"). */
function RecordingNote() {
  const { t } = useI18n();
  const { config } = useAppContext();
  if (!useRecording()) return null;
  return (
    <div className="recording-note">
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
      <RecordingNote />
      <TimeControls />
      <h3 className="control-subhead">{t('control.incidents')}</h3>
      <IncidentControls />
    </div>
  );
}

export function IncidentPanel() {
  return (
    <div className="controls-body">
      <RecordingNote />
      <IncidentControls />
    </div>
  );
}
