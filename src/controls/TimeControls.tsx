import { useState } from 'react';
import { useAppContext } from '../AppContext';
import { ControlResult } from '../components/ControlResult';
import { PillRadioGroup } from '../components/PillRadioGroup';
import type { DayType } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';
import { useControl } from './useControl';

const SPEEDS = [1, 10, 30, 60] as const;
const DAY_TYPES: DayType[] = ['weekday', 'weekend_holiday'];

export function TimeControls() {
  const { t } = useI18n();
  const { client, config } = useAppContext();
  const clock = useStation((s) => s.station?.snapshot.clock);
  const simTime = useStation((s) => s.station?.snapshot.sim_time);
  const { run, pending, outcome } = useControl();
  const [draft, setDraft] = useState<string | null>(null);
  const time = draft ?? (simTime ?? '').slice(0, 5);
  const off = config.mockMode;

  const paused = clock?.paused ?? false;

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
        <button
          type="button"
          className="btn"
          disabled={off}
          aria-disabled={pending || undefined}
          onClick={() => void run(() => (paused ? client.resume() : client.pause()))}
        >
          {paused ? t('control.resume') : t('control.pause')}
        </button>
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
      <ControlResult outcome={outcome} pending={pending} />
    </div>
  );
}
