import { useAppContext } from '../AppContext';
import { PlayRecording } from '../controls/PlayRecording';
import { useI18n } from '../i18n/I18nProvider';
import { firstDeparture } from '../reference/timetable';
import { useStation } from '../state/StoreProvider';
import { formatHm } from './format';

/** Between the last train and the first there is nothing to chart: when it opens, and a recording to look at until then. */
export function ClosedStation() {
  const { t, lang } = useI18n();
  const { player } = useAppContext();
  const day = useStation((s) => s.station?.snapshot.clock.day_type) ?? 'weekday';
  return (
    <section className="closed" data-area="closed" data-span={12} aria-labelledby="closed-title">
      <h2 id="closed-title">{t('closed.title')}</h2>
      <p className="closed-first">{t('closed.first', { t: formatHm(firstDeparture(day), lang) })}</p>
      <p>{t(player ? 'closed.body' : 'closed.body.recording')}</p>
      {player ? null : <PlayRecording primary />}
    </section>
  );
}
