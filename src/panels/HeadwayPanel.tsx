import { useAppContext } from '../AppContext';
import { useI18n } from '../i18n/I18nProvider';
import { currentHeadwaySeconds, scheduledHeadwaySeconds } from '../reference/headway';
import { useTimetable } from '../reference/useTimetable';
import { useStation } from '../state/StoreProvider';
import { delayLabel, formatDuration } from './format';

export function HeadwayPanel() {
  const { t } = useI18n();
  const { config, client } = useAppContext();
  const recent = useStation((s) => s.station?.snapshot.recent_departures);
  const simTime = useStation((s) => s.station?.snapshot.sim_time);
  const dayType = useStation((s) => s.station?.snapshot.clock.day_type);
  const timetable = useTimetable(config, client, dayType ?? 'weekday');
  const departures = recent ?? [];
  const current = currentHeadwaySeconds(departures);
  const scheduled = simTime ? scheduledHeadwaySeconds(timetable, simTime) : null;
  const latest = departures.slice(-5).reverse();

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
      <ul className="departure-list">
        {latest.map((d) => (
          <li key={`${d.train_id}-${d.actual}`}>
            <span className="departure-id">{d.train_id}</span>
            <span>{t('track.label', { track: d.track })}</span>
            <span className="num">{d.scheduled}</span>
            <span className="num">{d.actual}</span>
            <span className="num">{delayLabel(d.scheduled, d.actual)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
