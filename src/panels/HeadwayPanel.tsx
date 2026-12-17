import { useAppContext } from '../AppContext';
import { TrackName } from '../components/TrackName';
import { useI18n } from '../i18n/I18nProvider';
import { currentHeadwaySeconds, scheduledHeadwaySeconds, toSeconds } from '../reference/headway';
import { useTimetable } from '../reference/useTimetable';
import { useStation } from '../state/StoreProvider';
import { formatDuration, formatHm } from './format';
import { LateChip } from './tables';

export function HeadwayPanel() {
  const { t, lang } = useI18n();
  const { config, client } = useAppContext();
  const recent = useStation((s) => s.station?.snapshot.recent_departures);
  const simTime = useStation((s) => s.station?.snapshot.sim_time);
  const dayType = useStation((s) => s.station?.snapshot.clock.day_type);
  const timetable = useTimetable(config, client, dayType ?? 'weekday');
  const departures = recent ?? [];
  const current = currentHeadwaySeconds(departures);
  const scheduled = simTime ? scheduledHeadwaySeconds(timetable, simTime) : null;
  const latest = departures.slice(-8).reverse();

  return (
    <div className="headway">
      <div className="stat-row">
        <div className="stat-block">
          <span className="stat">{formatDuration(current)}</span>
          <span className="stat-label">{t('headway.current')}</span>
        </div>
        <div className="stat-block">
          <span className="stat">{formatDuration(scheduled)}</span>
          <span className="stat-label">{t('headway.scheduled')}</span>
        </div>
      </div>
      {latest.length > 0 ? (
        <table className="data-table departure-table">
          <thead>
            <tr>
              <th scope="col">{t('headway.col.train')}</th>
              <th scope="col">{t('headway.col.track')}</th>
              <th scope="col" className="num">{t('headway.col.scheduled')}</th>
              <th scope="col" className="num">{t('headway.col.actual')}</th>
              <th scope="col" className="num">{t('headway.col.delay')}</th>
            </tr>
          </thead>
          <tbody>
            {latest.map((d) => (
              <tr key={`${d.train_id}-${d.actual}`}>
                <td className="departure-id">{d.train_id}</td>
                <td>
                  <TrackName track={d.track} />
                </td>
                <td className="num">{formatHm(d.scheduled, lang, true)}</td>
                <td className="num">{formatHm(d.actual, lang, true)}</td>
                <td className="num">
                  <LateChip seconds={toSeconds(d.actual) - toSeconds(d.scheduled)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
