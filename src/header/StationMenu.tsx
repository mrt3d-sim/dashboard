import { Route } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useView } from '../nav/views';
import { LINE, LIVE_STATION } from '../reference/stations';
import { Menu } from './Menu';

const ALL = 'all';

/** Decision 134: the North–South stations in line order; only the live one opens, the rest say they are not simulated yet. */
export function StationMenu() {
  const { t } = useI18n();
  const all = useView() === 'network';
  const name = all ? t('nav.network') : LIVE_STATION.name;
  return (
    <Menu
      className="station-menu"
      // The code is visible text too, so it is part of the name (WCAG 2.5.3).
      label={t('station.menu', { name: all ? name : `${t('station.bhi.code')} ${name}` })}
      triggerClass="header-control station-chip"
      trigger={
        <>
          {all ? (
            <Route size={18} aria-hidden="true" />
          ) : (
            <span className="station-code" aria-hidden="true">
              {t('station.bhi.code')}
            </span>
          )}{' '}
          <span className="station-name" aria-hidden="true">
            {name}
          </span>
        </>
      }
      items={[
        { id: ALL, label: t('nav.network'), icon: <Route size={16} aria-hidden="true" /> },
        ...LINE.stations.map((s) =>
          s.status === 'live' ? { id: s.id, label: s.name } : { id: s.id, label: s.name, disabled: true, hint: t('station.not_simulated') },
        ),
      ]}
      value={all ? ALL : LIVE_STATION.id}
      onSelect={(id) => {
        location.hash = id === ALL ? '#network' : '#station';
      }}
    />
  );
}
