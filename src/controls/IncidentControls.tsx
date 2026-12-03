import { useState } from 'react';
import { useAppContext } from '../AppContext';
import { ControlResult } from '../components/ControlResult';
import type { FacilityId, Incident } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { FACILITY_IDS } from '../reference/facilities';
import { useFacilityName } from '../reference/facilityName';
import { useStation } from '../state/StoreProvider';
import { useControl } from './useControl';

const DELAY_MIN = 1;
const DELAY_MAX = 60;

export function IncidentControls() {
  const { t } = useI18n();
  const { client, config } = useAppContext();
  const name = useFacilityName();
  const incidents = useStation((s) => s.station?.snapshot.incidents);
  const { run, pending, outcome } = useControl();
  const [facility, setFacility] = useState<FacilityId>('ESC-P2');
  const [minutes, setMinutes] = useState('3');
  const off = config.mockMode;

  const injectDelay = () => {
    const n = minutes.trim() === '' ? NaN : Number(minutes);
    if (!Number.isFinite(n)) return;
    const delay_minutes = Math.min(DELAY_MAX, Math.max(DELAY_MIN, Math.round(n)));
    void run(() => client.injectIncident({ type: 'train_delay', delay_minutes }));
  };

  const label = (i: Incident): string => {
    if (i.type === 'facility_out_of_service') return i.facility_id ? name(i.facility_id) : i.id;
    const n = i.delay_minutes ?? '';
    return i.train_id
      ? t('incident.delay_label', { train: i.train_id, n })
      : t('incident.delay_label_no_train', { n });
  };

  return (
    <div className="control-group incident-form">
      <h3 className="control-subhead">{t('control.incidents')}</h3>
      <div className="control-row">
        <label className="control-label" htmlFor="incident-facility">
          {t('control.facility.select')}
        </label>
        <select
          id="incident-facility"
          className="field"
          value={facility}
          disabled={off}
          onChange={(e) => setFacility(e.target.value as FacilityId)}
        >
          {FACILITY_IDS.map((id) => (
            <option key={id} value={id}>
              {name(id)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn"
          disabled={off}
          aria-disabled={pending || undefined}
          onClick={() => void run(() => client.injectIncident({ type: 'facility_out_of_service', facility_id: facility }))}
        >
          {t('control.incident.facility')}
        </button>
      </div>
      <div className="control-row">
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
          onChange={(e) => setMinutes(e.target.value)}
        />
        <button
          type="button"
          className="btn"
          disabled={off}
          aria-disabled={pending || undefined}
          onClick={injectDelay}
        >
          {t('control.incident.delay')}
        </button>
      </div>
      <h3 className="control-subhead">{t('control.incidents.active')}</h3>
      {!incidents || incidents.length === 0 ? (
        <p className="panel-waiting">{t('control.incidents.none')}</p>
      ) : (
        <ul className="incident-list">
          {incidents.map((i) => (
            <li key={i.id} className="incident-row">
              <span className="incident-name">{label(i)}</span>
              <button
                type="button"
                className="btn"
                aria-label={`${t('control.clear')}: ${label(i)}`}
                disabled={off}
                aria-disabled={pending || undefined}
                onClick={() => void run(() => client.clearIncident(i.id))}
              >
                {t('control.clear')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ControlResult outcome={outcome} pending={pending} />
    </div>
  );
}
