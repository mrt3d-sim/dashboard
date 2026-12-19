import { Film, WifiOff } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAppContext } from '../AppContext';
import { useControlsOff } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { Gate } from './Gate';
import { IncidentControls } from './IncidentControls';
import { IncidentPreset, RecordingControls, RecordingNote } from './RecordingControls';
import { TimeControls } from './TimeControls';

/** Why the controls on screen do not work: a recording the api replays, or no connection (DESIGN "Controls panel"). */
function OffNote() {
  const { t } = useI18n();
  const off = useControlsOff();
  if (off !== 'offline' && off !== 'recording') return null;
  const Icon = off === 'offline' ? WifiOff : Film;
  return (
    <div className="off-note" data-tone={off === 'offline' ? 'bad' : undefined}>
      <Icon size={16} aria-hidden="true" />
      <p>{t(off === 'offline' ? 'control.offline' : 'reason.replay_mode')}</p>
    </div>
  );
}

/** The live controls, or the gate in their place. */
function Live({ children }: { children: ReactNode }) {
  const denied = useControlsOff() === 'denied';
  const box = useRef<HTMLDivElement>(null);
  const was = useRef(denied);
  useEffect(() => {
    // The session ended under a control that had the focus: the reason is read out, and the keyboard stays here.
    if (denied && !was.current && document.activeElement === document.body) box.current?.focus();
    was.current = denied;
  }, [denied]);
  return (
    <div ref={box} tabIndex={-1} className="controls-body">
      {denied ? (
        <Gate />
      ) : (
        <>
          <OffNote />
          {children}
        </>
      )}
    </div>
  );
}

export function ControlsPanel() {
  const { t } = useI18n();
  const { player } = useAppContext();
  if (player) return <RecordingControls player={player} />;
  return (
    <Live>
      <TimeControls />
      <h3 className="control-subhead">{t('control.incidents')}</h3>
      <IncidentControls />
    </Live>
  );
}

export function IncidentPanel() {
  const { t } = useI18n();
  const { player } = useAppContext();
  if (player) {
    return (
      <div className="controls-body">
        <RecordingNote />
        <IncidentPreset player={player} />
        <p className="control-hint">{t('recording.limits')}</p>
      </div>
    );
  }
  return (
    <Live>
      <IncidentControls />
    </Live>
  );
}
