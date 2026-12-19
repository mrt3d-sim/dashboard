import { Film } from 'lucide-react';
import { useState } from 'react';
import { useAppContext } from '../AppContext';
import { PillRadioGroup } from '../components/PillRadioGroup';
import { usePlayback } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { formatHm } from '../panels/format';
import { useFacilityName } from '../reference/facilityName';
import type { Player } from '../source/recording';
import { useStation } from '../state/StoreProvider';
import { PauseButton } from './Pause';
import { SPEEDS } from './TimeControls';

/** "Kembali ke langsung"; a mock build has no live stream to go back to. */
export function BackToLive() {
  const { t } = useI18n();
  const { config, live } = useAppContext();
  if (config.mockMode) return null;
  return (
    <button type="button" className="btn" onClick={live}>
      {t('recording.live')}
    </button>
  );
}

/** Goes to just before the recorded outage and plays from there. */
export function IncidentPreset({ player }: { player: Player }) {
  const { t, lang } = useI18n();
  const name = useFacilityName();
  const { preset } = player;
  if (!preset) return null;
  return (
    <div className="control-row">
      <span className="control-label" id="preset-label">
        {t('recording.preset.label')}
      </span>
      <button
        type="button"
        className="btn"
        aria-describedby="preset-hint"
        onClick={() => {
          player.jump(preset.at);
          player.resume();
        }}
      >
        {t('recording.preset')}
      </button>
      <p id="preset-hint" className="control-hint">
        {t('recording.preset.hint', { t: formatHm(preset.at, lang, true), facility: name(preset.facility) })}
      </p>
    </div>
  );
}

function Jump({ player }: { player: Player }) {
  const { t, lang } = useI18n();
  const now = useStation((s) => s.station?.snapshot.sim_time ?? '').slice(0, 5);
  const [draft, setDraft] = useState<string | null>(null);
  const [from, to] = [player.range.from.slice(0, 5), player.range.to.slice(0, 5)];
  const time = draft ?? now;
  const inside = time >= from && time <= to;
  return (
    <form
      className="control-row"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!inside) return;
        player.jump(`${time}:00`);
        setDraft(null);
      }}
    >
      <label className="control-label" htmlFor="jump-time">
        {t('control.jump')}
      </label>
      <input
        id="jump-time"
        type="time"
        step={60}
        min={from}
        max={to}
        className="field"
        value={time}
        aria-invalid={!inside || undefined}
        aria-describedby="jump-hint"
        onChange={(e) => setDraft(e.target.value)}
      />
      <button type="submit" className="btn" aria-disabled={!inside || undefined}>
        {t('control.jump.apply')}
      </button>
      <p id="jump-hint" className="control-hint" data-tone={inside ? undefined : 'bad'}>
        {t('control.jump.range', { from: formatHm(from, lang), to: formatHm(to, lang) })}
      </p>
    </form>
  );
}

export function RecordingNote() {
  const { t } = useI18n();
  return (
    <div className="off-note">
      <Film size={16} aria-hidden="true" />
      <p>{t('recording.note')}</p>
    </div>
  );
}

/** Controls of the recording this browser plays (decision 232): nothing here reaches the api. */
export function RecordingControls({ player }: { player: Player }) {
  const { t } = useI18n();
  const { rate } = usePlayback();
  return (
    <div className="control-group">
      <RecordingNote />
      <div className="control-row">
        <PauseButton group="time" primary />
        <BackToLive />
      </div>
      <div className="control-row">
        <span className="control-label">{t('control.speed')}</span>
        <PillRadioGroup labelKey="control.speed" options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))} value={rate} onChange={player.setRate} />
      </div>
      <Jump player={player} />
      <IncidentPreset player={player} />
      <p className="control-hint">{t('recording.limits')}</p>
    </div>
  );
}
