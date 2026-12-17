import { ArrowUpDown, LayoutDashboard, Route, SlidersHorizontal, TrainFront, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useShortcutsOn } from '../controls/shortcuts';
import { useI18n } from '../i18n/I18nProvider';
import { activeAlertCount } from '../state/store';
import { useStation } from '../state/StoreProvider';
import { VIEWS, type ViewId } from './views';

const ICON: Record<ViewId, LucideIcon> = {
  station: LayoutDashboard,
  trains: TrainFront,
  facilities: ArrowUpDown,
  incidents: TriangleAlert,
  controls: SlidersHorizontal,
  network: Route,
};

/** Left rail, or the bottom bar below 600 px (DESIGN "Navigation rail"). */
export function Rail({ view }: { view: ViewId }) {
  const { t } = useI18n();
  const alerts = useStation(activeAlertCount);
  const keysOn = useShortcutsOn();
  return (
    <nav className="rail" aria-label={t('nav.label')}>
      {VIEWS.map((v) => {
        const Icon = ICON[v];
        const count = v === 'incidents' ? alerts : 0;
        return (
          <a
            key={v}
            className="rail-item"
            href={`#${v}`}
            title={keysOn ? t('control.shortcut', { action: t(`nav.${v}`), key: VIEWS.indexOf(v) + 1 }) : t(`nav.${v}`)}
            aria-keyshortcuts={keysOn ? String(VIEWS.indexOf(v) + 1) : undefined}
            aria-label={count > 0 ? t('nav.incidents.active', { n: count }) : t(`nav.${v}`)}
            onClick={() => {
              // The current view again: back to its top, as tab bars do.
              document.documentElement.scrollTop = 0;
            }}
            aria-current={v === view ? 'page' : undefined}
          >
            <span className="rail-icon">
              <Icon size={20} aria-hidden="true" />
              {count > 0 ? (
                <span className="bell-count" aria-hidden="true">
                  {count}
                </span>
              ) : null}
            </span>
            <span className="rail-label" aria-hidden="true">
              {t(`nav.${v}`)}
            </span>
          </a>
        );
      })}
    </nav>
  );
}
