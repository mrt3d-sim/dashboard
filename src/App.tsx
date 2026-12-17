import { useEffect, useMemo, type ReactElement } from 'react';
import type { ApiClient } from './api/client';
import { AppContextProvider } from './AppContext';
import { Panel, type Span } from './components/Panel';
import type { AppConfig } from './config';
import { ControlsPanel, IncidentPanel } from './controls/ControlsPanel';
import { PanelErrorBoundary } from './errors/ErrorBoundary';
import { Header } from './header/Header';
import { ModePopoverProvider } from './header/ModePopover';
import { useI18n, type MessageKey } from './i18n/I18nProvider';
import { KpiCards } from './kpi/KpiCards';
import { kpiBufferFor } from './kpi/kpis';
import { PageHead } from './nav/PageHead';
import { Rail } from './nav/Rail';
import { useView, type ViewId } from './nav/views';
import { occupancyBufferFor } from './occupancy/occupancy';
import { OccupancyChart } from './occupancy/OccupancyChart';
import { AlertFeed } from './panels/AlertFeed';
import { FacilityPanel } from './panels/FacilityPanel';
import { HeadwayPanel } from './panels/HeadwayPanel';
import { PlatformPanel } from './panels/PlatformPanel';
import { TrainPanel } from './panels/TrainPanel';
import { useDataSource } from './source/useDataSource';
import { Splash } from './splash/Splash';
import { useSplashGate } from './splash/useSplashGate';
import type { StationStore } from './state/store';
import { useStation } from './state/StoreProvider';

const PANELS = {
  headway: { titleKey: 'panel.headway', body: HeadwayPanel },
  platforms: { titleKey: 'panel.platform_load', body: PlatformPanel },
  trains: { titleKey: 'panel.trains', body: TrainPanel },
  facilities: { titleKey: 'panel.facilities', body: FacilityPanel },
  alerts: { titleKey: 'panel.alerts', body: AlertFeed },
  controls: { titleKey: 'panel.controls', body: ControlsPanel },
  incidents: { titleKey: 'control.incidents', body: IncidentPanel },
} satisfies Record<string, { titleKey: MessageKey; body: () => ReactElement }>;

type Area = keyof typeof PANELS | 'kpis' | 'occupancy';

/** What each rail item shows. Kontrol keeps chart, alerts and facilities beside the controls, so an action's effect is in view. */
const LAYOUT: Record<ViewId, [Area, Span][]> = {
  station: [['kpis', 12], ['occupancy', 8], ['alerts', 4], ['platforms', 4], ['headway', 4], ['controls', 4]],
  trains: [['occupancy', 12], ['trains', 4], ['headway', 4], ['alerts', 4]],
  facilities: [['facilities', 8], ['alerts', 4]],
  incidents: [['alerts', 8], ['incidents', 4]],
  controls: [['controls', 4], ['occupancy', 8], ['alerts', 4], ['facilities', 4]],
};

function Section({ area, span }: { area: Area; span: Span }) {
  const { t } = useI18n();
  const waiting = useStation((s) => s.station === null);
  if (area === 'kpis') return <KpiCards />;
  if (area === 'occupancy') return <OccupancyChart span={span} />;
  const { titleKey, body: Body } = PANELS[area];
  return (
    <Panel area={area} titleKey={titleKey} span={span}>
      {waiting ? (
        <p className="panel-waiting">{t('panel.waiting')}</p>
      ) : (
        <PanelErrorBoundary>
          <Body />
        </PanelErrorBoundary>
      )}
    </Panel>
  );
}

export function App({ config, store, client }: { config: AppConfig; store: StationStore; client: ApiClient }) {
  useDataSource(config, store);
  // History the stream does not repeat: recorded from the first message, whatever view or splash is on screen.
  useEffect(() => {
    kpiBufferFor(store);
    occupancyBufferFor(store);
  }, [store]);
  const gate = useSplashGate();
  const view = useView();
  const value = useMemo(() => ({ config, client }), [config, client]);
  useEffect(() => {
    document.documentElement.scrollTop = 0;
  }, [view]);

  if (gate.open) return <Splash onDone={gate.done} reducedMotion={gate.reducedMotion} />;

  return (
    <AppContextProvider value={value}>
      <ModePopoverProvider>
        <Header />
        <div className="shell">
          <Rail view={view} />
          <main className="page">
            <PageHead view={view} />
            <div className="grid" data-view={view}>
              {LAYOUT[view].map(([area, span]) => (
                <PanelErrorBoundary key={area}>
                  <Section area={area} span={span} />
                </PanelErrorBoundary>
              ))}
            </div>
          </main>
        </div>
      </ModePopoverProvider>
    </AppContextProvider>
  );
}
