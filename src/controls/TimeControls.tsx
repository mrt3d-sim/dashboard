import { useState } from 'react';
import { useAppContext } from '../AppContext';
import { PillRadioGroup } from '../components/PillRadioGroup';
import type { DayType } from '../contracts/types';
import { useControlsOff, useMode } from '../header/mode';
import { useI18n, type Translate } from '../i18n/I18nProvider';
import { formatHm } from '../panels/format';
import { useStation } from '../state/StoreProvider';
import { ConfirmLabel, ConfirmNote, useConfirm } from './Confirm';
import { ControlResult } from './ControlResult';
import { PauseButton } from './Pause';
import { useControl } from './useControl';

export const SPEEDS = [1, 10, 30, 60] as const;
/** SIM-04: simulated time runs from 05:00:00 to 23:59:59. */
const OPENS = '05:00';
const DAY_TYPES: DayType[] = ['weekday', 'weekend_holiday'];
const JUMP = 'jump ';

export function TimeControls() {
  const { t, lang } = useI18n();
  const { client } = useAppContext();
  const clock = useStation((s) => s.station?.snapshot.clock);
  const simTime = useStation((s) => s.station?.snapshot.sim_time);
  const { run, rebuild, pending } = useControl('time');
  const back = useControl('realtime');
  const [draft, setDraft] = useState<string | null>(null);
  const clockTime = (simTime ?? '').slice(0, 5);
  const { armed, press, disarm } = useConfirm();
  // The clock runs on while the jump waits for its second press; the time it named stays.
  const asked = armed?.startsWith(JUMP) ? armed.slice(JUMP.length) : null;
  const time = draft ?? asked ?? (clockTime < OPENS ? OPENS : clockTime);
  const open = time >= OPENS;
  const { speed } = useMode();
  const incidents = useStation((s) => s.station?.snapshot.incidents.length ?? 0);
  const off = useControlsOff() !== null;

  const paused = clock?.paused ?? false;
  /** Stays focusable in real time: the press that got there leaves the keyboard on this button. */
  const inRealtime = clock?.mode === 'realtime' && !paused;
  const askedDay = DAY_TYPES.find((d) => d === armed) ?? null;
  const jumpName = (tr: Translate) => `${tr('control.jump')} ${formatHm(time, lang)}`;
  const dayName = (tr: Translate, d: DayType) => `${tr('control.daytype')} ${tr(`daytype.${d}`)}`;

  return (
    <div className="control-group">
      <div className="control-row">
        <PauseButton group="time" primary />
      </div>
      <div className="control-row">
        <span className="control-label">{t('control.speed')}</span>
        <PillRadioGroup
          labelKey="control.speed"
          options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))}
          value={clock ? speed : undefined}
          onChange={(v) => run((tr) => `${tr('control.speed')} ${v}×`, () => client.setSpeed(v))}
          disabled={off}
        />
      </div>
      <form
        className="control-row"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!open || pending) return;
          press(`${JUMP}${time}`, e.currentTarget, () =>
            rebuild(jumpName, async () => {
              const outcome = await client.jump(`${time}:00`);
              // A refused time stays in the field to be corrected.
              if (outcome.kind === 'ack') setDraft(null);
              return outcome;
            }),
          );
        }}
      >
        <label className="control-label" htmlFor="jump-time">
          {t('control.jump')}
        </label>
        <input
          id="jump-time"
          type="time"
          step={60}
          min={OPENS}
          className="field"
          value={time}
          disabled={off}
          aria-invalid={!open || undefined}
          aria-describedby={open ? 'rebuild-note' : 'jump-hint'}
          onChange={(e) => {
            disarm();
            setDraft(e.target.value);
          }}
        />
        <button
          type="submit"
          className="btn"
          disabled={off}
          aria-disabled={pending || !open || undefined}
          data-armed={asked !== null || undefined}
          aria-label={asked !== null ? `${t('control.confirm')}: ${t('control.jump.apply')}` : undefined}
        >
          <ConfirmLabel armed={asked !== null}>{t('control.jump.apply')}</ConfirmLabel>
        </button>
        {open ? null : (
          <p id="jump-hint" className="control-hint" data-tone="bad">
            {t('control.jump.range', { from: formatHm(OPENS, lang), to: formatHm('23:59', lang) })}
          </p>
        )}
      </form>
      <div className="control-row">
        <span className="control-label">{t('control.daytype')}</span>
        <PillRadioGroup
          labelKey="control.daytype"
          options={DAY_TYPES.map((d) => ({ value: d, label: t(`daytype.${d}`) }))}
          value={clock?.day_type}
          onChange={(v, pressed) => {
            if (!pending) press(v, pressed, () => rebuild((tr) => dayName(tr, v), () => client.setDayType(v)));
          }}
          disabled={off}
          confirm={askedDay}
        />
      </div>
      <div className="control-row">
        <button
          type="button"
          className="btn"
          disabled={off}
          aria-disabled={back.pending || inRealtime || undefined}
          aria-describedby={inRealtime ? 'realtime-note' : 'rebuild-note'}
          data-armed={armed === 'realtime' || undefined}
          aria-label={armed === 'realtime' ? `${t('control.confirm')}: ${t('control.realtime')}` : undefined}
          onClick={(e) => {
            if (inRealtime || back.pending) return;
            press('realtime', e.currentTarget, () => back.rebuild((tr) => tr('control.realtime'), () => client.returnToRealtime()));
          }}
        >
          <ConfirmLabel armed={armed === 'realtime'}>{t('control.realtime')}</ConfirmLabel>
        </button>
        {inRealtime ? (
          <span id="realtime-note" className="control-hint">
            {t('control.realtime.already')}
          </span>
        ) : null}
      </div>
      {off ? null : (
        <ConfirmNote action={armed === null ? null : asked !== null ? jumpName(t) : askedDay ? dayName(t, askedDay) : t('control.realtime')}>
          <p id="rebuild-note" className="control-hint">
            {t('control.rebuild.effect')} {incidents > 0 ? <b>{t('control.rebuild.active', { n: incidents })}</b> : null}
          </p>
        </ConfirmNote>
      )}
      <ControlResult group="realtime" />
      <ControlResult group="time" />
    </div>
  );
}
