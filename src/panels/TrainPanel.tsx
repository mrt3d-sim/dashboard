import { useI18n } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';
import { EMPTY, formatDuration, formatPercent } from './format';

export function TrainPanel() {
  const { t } = useI18n();
  const trains = useStation((s) => s.station?.snapshot.trains);
  if (!trains || trains.length === 0) return <p className="panel-waiting">{t('train.none')}</p>;
  const sorted = [...trains].sort(
    (a, b) => a.track - b.track || a.scheduled_departure.localeCompare(b.scheduled_departure),
  );
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th scope="col">{t('train.col.id')}</th>
          <th scope="col">{t('train.col.state')}</th>
          <th scope="col">{t('train.col.track')}</th>
          <th scope="col" className="num">{t('train.col.load')}</th>
          <th scope="col" className="num">{t('train.col.delay')}</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((tr) => (
          <tr key={tr.id}>
            <th scope="row">{tr.id}</th>
            <td>{t(`train.state.${tr.state}`)}</td>
            <td className="num">{tr.track}</td>
            <td className="num">{formatPercent(tr.load)}</td>
            <td className="num">{tr.delay_s === 0 ? EMPTY : formatDuration(tr.delay_s)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
