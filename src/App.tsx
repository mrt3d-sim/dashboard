import { useMemo, type ReactElement } from 'react';
import type { ApiClient } from './api/client';
import { AppContextProvider } from './AppContext';
import { Header } from './components/Header';
import { MockBanner } from './components/MockBanner';
import { PanelErrorBoundary } from './errors/ErrorBoundary';
import { Panel } from './components/Panel';
import type { AppConfig } from './config';
import { useI18n, type MessageKey } from './i18n/I18nProvider';
import { useDataSource } from './source/useDataSource';
import type { StationStore } from './state/store';
import { HeadwayPanel } from './panels/HeadwayPanel';
import { PlatformPanel } from './panels/PlatformPanel';
import { AlertFeed } from './panels/AlertFeed';
import { FacilityPanel } from './panels/FacilityPanel';
import { ControlsPanel } from './controls/ControlsPanel';
import { TrainPanel } from './panels/TrainPanel';
import { useStation } from './state/StoreProvider';
import { Splash } from './splash/Splash';
import { useSplashGate } from './splash/useSplashGate';

const PANELS: { area: string; titleKey: MessageKey; body?: () => ReactElement }[] = [
  { area: 'headway', titleKey: 'panel.headway', body: HeadwayPanel },
  { area: 'platforms', titleKey: 'panel.platform_load', body: PlatformPanel },
  { area: 'trains', titleKey: 'panel.trains', body: TrainPanel },
  { area: 'facilities', titleKey: 'panel.facilities', body: FacilityPanel },
  { area: 'alerts', titleKey: 'panel.alerts', body: AlertFeed },
  { area: 'controls', titleKey: 'panel.controls', body: ControlsPanel },
];

export function App({ config, store, client }: { config: AppConfig; store: StationStore; client: ApiClient }) {
  useDataSource(config, store);
  const { t } = useI18n();
  const gate = useSplashGate();
  const waiting = useStation((s) => s.station === null);
  const value = useMemo(() => ({ config, client }), [config, client]);

  if (gate.open) return <Splash onDone={gate.done} reducedMotion={gate.reducedMotion} />;

  return (
    <AppContextProvider value={value}>
      <Header />
      {config.mockMode ? <MockBanner /> : null}
      <main className="app-grid">
        {PANELS.map((p) => (
          <Panel key={p.area} area={p.area} titleKey={p.titleKey}>
            {waiting ? (
              <p className="panel-waiting">{t('panel.waiting')}</p>
            ) : p.body ? (
              <PanelErrorBoundary>
                <p.body />
              </PanelErrorBoundary>
            ) : null}
          </Panel>
        ))}
      </main>
    </AppContextProvider>
  );
}
