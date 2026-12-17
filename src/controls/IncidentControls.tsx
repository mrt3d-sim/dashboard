import { useState } from 'react';
import { useAppContext } from '../AppContext';
import type { FacilityId } from '../contracts/types';
import { useControlsOff } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { formatHm } from '../panels/format';
import { FACILITY_IDS, facilityMeta, LEVELS } from '../reference/facilities';
import { facilityName, useFacilityName } from '../reference/facilityName';
import { isClosed } from '../state/simTime';
import { useStation } from '../state/StoreProvider';
import { ControlResult } from './ControlResult';
import { delayTarget } from './delayTarget';
import { useControl } from './useControl';

const DELAY_MIN = 1;
const DELAY_MAX = 60;

/** Injects incidents (DASH-07); each is cleared from its alert. */
export function IncidentControls() {
  const { t, lang } = useI18n();
  const { client } = useAppContext();
  const name = useFacilityName();
  const snapshot = useStation((s) => s.station?.snapshot ?? null);
  const { entry, run, pending } = useControl('incident');
  const [picked, setPicked] = useState<FacilityId | null>(null);
  const [minutes, setMinutes] = useState('3');
  const off = useControlsOff() !== null;

  const down = new Set(snapshot?.facilities.filter((f) => f.status === 'out_of_service').map((f) => f.id));
  const facility = picked ?? (['ESC-P2', ...FACILITY_IDS] as const).find((id) => !down.has(id)) ?? 'ESC-P2';
  const alreadyDown = down.has(facility);

  const n = Number(minutes);
  const inRange = Number.isInteger(n) && n >= DELAY_MIN && n <= DELAY_MAX;
  const train = snapshot ? delayTarget(snapshot) : null;
  const alreadyLate = train !== null && snapshot!.incidents.some((i) => i.type === 'train_delay' && i.train_id === train.id);
  const closed = snapshot !== null && isClosed(snapshot);
  const delayBlocked = !inRange || alreadyLate || closed;
  const delayHint = !inRange
    ? t('control.minutes.range', { min: DELAY_MIN, max: DELAY_MAX })
    : closed
      ? t('closed.title')
      : !train
        ? t('control.delay.unseen')
        : alreadyLate
          ? t('control.delay.already', { train: train.id })
          : t('control.delay.target', { train: train.id, track: train.track, t: formatHm(train.scheduled_departure, lang, true) });

  return (
    <div className="control-group incident-form">
      <form
        className="control-row facility-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (alreadyDown) return;
          // Holds the choice, so a second press cannot take out the next facility.
          setPicked(facility);
          run((tr) => `${tr('control.incident.facility')}, ${facilityName(tr, facility)}`, () => client.injectIncident({ type: 'facility_out_of_service', facility_id: facility }));
        }}
      >
        <label className="control-label" htmlFor="incident-facility">
          {t('control.facility.select')}
        </label>
        <select id="incident-facility" className="field" value={facility} disabled={off} onChange={(e) => setPicked(e.target.value as FacilityId)}>
          {LEVELS.map((level) => (
            <optgroup key={level} label={t(`level.${level}`)}>
              {FACILITY_IDS.filter((id) => facilityMeta(id).level === level).map((id) => (
                <option key={id} value={id} disabled={down.has(id)}>
                  {name(id)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button
          type="submit"
          className="btn"
          disabled={off}
          aria-disabled={pending || alreadyDown || undefined}
          aria-describedby={alreadyDown ? 'facility-hint' : undefined}
        >
          {t('control.incident.facility')}
        </button>
        {alreadyDown && entry?.outcome?.kind !== 'ack' ? (
          <p id="facility-hint" className="control-hint">
            {t('control.facility.already', { facility: name(facility) })}
          </p>
        ) : null}
      </form>
      <form
        className="control-row"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!delayBlocked) run((tr) => tr('control.incident.delay'), () => client.injectIncident({ type: 'train_delay', delay_minutes: n }));
        }}
      >
        <label className="control-label" htmlFor="incident-minutes">
          {t('control.minutes')}
        </label>
        <input
          id="incident-minutes"
          type="number"
          min={DELAY_MIN}
          max={DELAY_MAX}
          className="field field-narrow"
          value={minutes}
          disabled={off}
          aria-invalid={!inRange || undefined}
          aria-describedby="delay-hint"
          onChange={(e) => setMinutes(e.target.value)}
        />
        <button
          type="submit"
          className="btn"
          disabled={off}
          aria-disabled={pending || delayBlocked || undefined}
          aria-describedby="delay-hint"
        >
          {train ? t('control.incident.delay_train', { train: train.id }) : t('control.incident.delay')}
        </button>
        <p id="delay-hint" className="control-hint" data-tone={inRange ? undefined : 'bad'}>
          {delayHint}
        </p>
      </form>
      <ControlResult group="incident" />
    </div>
  );
}
