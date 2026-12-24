import { WideTable } from '../components/WideTable';
import { useI18n } from '../i18n/I18nProvider';
import { toSeconds } from '../reference/headway';
import { DAY_TYPES, SERVICE_HOURS, TIMETABLE_SOURCE, departuresPerHour, heatLevel } from '../reference/timetable';
import { useStation } from '../state/StoreProvider';

const ROWS = DAY_TYPES.map((day) => {
  const hours = departuresPerHour(day);
  return { day, hours, total: hours.reduce((a, b) => a + b, 0) };
});

/** The public timetable as a heatmap: how many trains leave in each hour. The number is in every cell, the shade only helps to find the peaks. */
export function TimetablePanel() {
  const { t } = useI18n();
  const today = useStation((s) => s.station?.snapshot.clock.day_type);
  const hour = useStation((s) => (s.station ? Math.floor(toSeconds(s.station.snapshot.sim_time) / 3600) : null));
  return (
    <>
      <WideTable name={t('panel.timetable')}>
        <table className="heat">
          <thead>
            <tr>
              {SERVICE_HOURS.map((h) => (
                <th key={h} scope="col">{String(h).padStart(2, '0')}</th>
              ))}
            </tr>
          </thead>
          {ROWS.map(({ day, hours, total }) => (
            <tbody key={day} data-today={day === today || undefined}>
              <tr>
                <th scope="rowgroup" colSpan={hours.length}>
                  {t(`daytype.${day}`)} <span>{t('timetable.total', { n: total })}</span>
                </th>
              </tr>
              <tr>
                {hours.map((n, i) => (
                  <td key={SERVICE_HOURS[i]} data-heat={heatLevel(n)} aria-current={day === today && SERVICE_HOURS[i] === hour ? 'time' : undefined}>
                    {n}
                  </td>
                ))}
              </tr>
            </tbody>
          ))}
        </table>
      </WideTable>
      <p className="table-note">
        {t('timetable.note')} <a href={TIMETABLE_SOURCE}>{new URL(TIMETABLE_SOURCE).hostname.replace('www.', '')}</a>
      </p>
    </>
  );
}
