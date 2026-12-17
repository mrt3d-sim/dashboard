import { useState } from 'react';
import { useAppContext } from '../AppContext';
import { ControlResult } from '../components/ControlResult';
import { PillRadioGroup } from '../components/PillRadioGroup';
import type { DayType } from '../contracts/types';
import { useRecording } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';
import { useControl } from './useControl';

const SPEEDS = [1, 10, 30, 60] as const;
const DAY_TYPES: DayType[] = ['weekday', 'weekend_holiday'];

export function TimeControls() {
  const { t } = useI18n();
  const { client } = useAppContext();
  const clock = useStation((s) => s.station?.snapshot.clock);
  const simTime = useStation((s) => s.station?.snapshot.sim_time);
  const { run, pending, outcome } = useControl();
  const back = useControl();
  const [draft, setDraft] = useState<string | null>(null);
  const time = draft ?? (simTime ?? '').slice(0, 5);
  const off = useRecording();

  const paused = clock?.paused ?? false;
  /** Stays focusable in real time: the press that got there leaves the keyboard on this button. */
  const inRealtime = clock?.mode === 'realtime' && !paused;

  return (
    <div className="control-group">
      <div className="control-row">
        <span className="control-label">{t('control.speed')}</span>
        <PillRadioGroup
          labelKey="control.speed"
          options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))}
          value={clock?.multiplier}
          onChange={(v) => void run(() => client.setSpeed(v))}
          disabled={off}
        />
      </div>
      <div className="control-row">
        <label className="control-label" htmlFor="jump-time">
          {t('control.jump')}
        </label>
        <input
          id="jump-time"
          type="time"
          step={60}
          className="field"
          value={time}
          disabled={off}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          type="button"
          className="btn"
          disabled={off || time === ''}
          aria-disabled={pending || undefined}
          onClick={() => {
            setDraft(null);
            void run(() => client.jump(`${time}:00`));
          }}
        >
          {t('control.jump.apply')}
        </button>
      </div>
      <div className="control-row">
        <span className="control-label">{t('control.daytype')}</span>
        <PillRadioGroup
          labelKey="control.daytype"
          options={DAY_TYPES.map((d) => ({ value: d, label: t(`daytype.${d}`) }))}
          value={clock?.day_type}
          onChange={(v) => void run(() => client.setDayType(v))}
          disabled={off}
        />
      </div>
      <div className="control-row">
        <button
          type="button"
          className="btn btn-primary"
          disabled={off}
          aria-disabled={pending || undefined}
          onClick={() => void run(() => (paused ? client.resume() : client.pause()))}
        >
          {paused ? t('control.resume') : t('control.pause')}
        </button>
        <button
          type="button"
          className="btn"
          disabled={off}
          aria-disabled={back.pending || inRealtime || undefined}
          aria-describedby="realtime-note"
          onClick={() => {
            if (!inRealtime) void back.run(() => client.returnToRealtime());
          }}
        >
          {t('control.realtime')}
        </button>
        <ControlResult outcome={back.outcome} pending={back.pending} />
        <span id="realtime-note" className="control-hint">
          {t(inRealtime ? 'control.realtime.already' : 'control.realtime.effect')}
        </span>
      </div>
      <ControlResult outcome={outcome} pending={pending} />
    </div>
  );
}
