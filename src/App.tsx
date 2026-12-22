import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ReactElement } from 'react';
import type { ApiClient } from './api/client';
import { AppContextProvider, useAppContext } from './AppContext';
import { DisclaimerBar } from './components/DisclaimerBar';
import { Panel, type Span } from './components/Panel';
import type { AppConfig } from './config';
import { ControlsPanel, IncidentPanel } from './controls/ControlsPanel';
import { Shortcuts } from './controls/Pause';
import { ControlsProvider } from './controls/useControl';
import { PanelErrorBoundary } from './errors/ErrorBoundary';
import { Header } from './header/Header';
import { useControlsOff } from './header/mode';
import { ModePopoverProvider } from './header/ModePopover';
import { useI18n, type MessageKey } from './i18n/I18nProvider';
import { KpiCards } from './kpi/KpiCards';
import { kpiBufferFor } from './kpi/kpis';
import { PageHead } from './nav/PageHead';
import { Rail } from './nav/Rail';
import { useView, type ViewId } from './nav/views';
import { occupancyBufferFor } from './occupancy/occupancy';
import { OccupancyChart } from './occupancy/OccupancyChart';
import { AlertAnnouncer, AlertCenter } from './panels/AlertCenter';
import { ClosedStation } from './panels/ClosedStation';
import { HeadwayPanel } from './panels/HeadwayPanel';
import { LineMap, LiveStation } from './panels/network';
import { FacilityTable, TabbedTable, TrainTable } from './panels/tables';
import { TimetablePanel } from './panels/TimetablePanel';
import { LINE, LIVE_STATION } from './reference/stations';
import type { SessionClient } from './session/session';
import { useSession } from './session/useSession';
import { useStream } from './source/useStream';
import { Splash } from './splash/Splash';
import { useSplashGate } from './splash/useSplashGate';
import { isClosed } from './state/simTime';
import type { StationStore } from './state/store';
import { StoreProvider, useStation } from './state/StoreProvider';
import { Tour } from './tour/Tour';
import { useTour } from './tour/useTour';

interface PanelSpec {
  titleKey: MessageKey;
  body: () => ReactElement;
  quiet?: boolean;
}

const PANELS = {
  headway: { titleKey: 'panel.headway', body: HeadwayPanel },
  timetable: { titleKey: 'panel.timetable', body: TimetablePanel },
  details: { titleKey: 'panel.details', body: TabbedTable, quiet: true },
  trains: { titleKey: 'panel.trains', body: TrainTable },
  facilities: { titleKey: 'panel.facilities', body: FacilityTable },
  alerts: { titleKey: 'panel.alerts', body: () => <AlertCenter /> },
  controls: { titleKey: 'panel.controls', body: ControlsPanel },
  incidents: { titleKey: 'control.incidents', body: IncidentPanel },
  line: { titleKey: 'panel.line', body: LineMap },
  live: { titleKey: 'panel.live', body: LiveStation },
} satisfies Record<string, PanelSpec>;

type Area = keyof typeof PANELS | 'kpis' | 'occupancy';

/** What each rail item shows: what to act on at the left, the data at the right. Kontrol keeps chart, alerts and facilities beside the controls, so an action's effect is in view. */
const LAYOUT: Record<ViewId, [Area, Span][]> = {
  station: [['kpis', 12], ['occupancy', 12], ['alerts', 4], ['details', 8], ['controls', 4], ['timetable', 8], ['headway', 8]],
  trains: [['occupancy', 12], ['trains', 8], ['headway', 4], ['alerts', 8]],
  facilities: [['facilities', 8], ['alerts', 4]],
  incidents: [['alerts', 8], ['incidents', 4]],
  controls: [['controls', 4], ['occupancy', 8], ['alerts', 8], ['facilities', 8]],
  network: [['line', 12], ['live', 8], ['alerts', 4]],
};

/** Phones: Bundaran HI's KPIs come before the 13-stop list, in the DOM too, so reading and tab order match the screen. */
const PHONE_NETWORK: [Area, Span][] = [['live', 8], ['line', 12], ['alerts', 4]];

const phoneQuery = () => (typeof matchMedia === 'function' ? matchMedia('(width < 600px)') : null);

function usePhone(): boolean {
  return useSyncExternalStore(
    (fn) => {
      const mq = phoneQuery();
      mq?.addEventListener('change', fn);
      return () => mq?.removeEventListener('change', fn);
    },
    () => phoneQuery()?.matches === true,
  );
}

function Section({ area, span, view }: { area: Area; span: Span; view: ViewId }) {
  const { t, lang } = useI18n();
  const { player } = useAppContext();
  // The way to the recording must not wait for a simulator that may never answer.
  const gate = useControlsOff() === 'denied' && !player && (area === 'controls' || area === 'incidents');
  const waiting = useStation((s) => s.station === null) && area !== 'line' && !gate;
  const closed = useStation((s) => s.station !== null && isClosed(s.station.snapshot));
  if (area === 'kpis') return <KpiCards />;
  if (area === 'occupancy') return closed && view === 'station' ? <ClosedStation /> : <OccupancyChart span={span} />;
  const { titleKey, body: Body, quiet = false }: PanelSpec = PANELS[area];
  return (
    <Panel
      area={area}
      titleKey={titleKey}
      titleParams={area === 'line' ? { line: LINE.name[lang] } : area === 'live' ? { name: LIVE_STATION.name } : undefined}
      span={span} quiet={(quiet && !waiting) || (area === 'facilities' && view === area)}>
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

export function App({ config, store: liveStore, client, auth = null }: {
  config: AppConfig;
  store: StationStore;
  client: ApiClient;
  auth?: SessionClient | null;
}) {
  const stream = useStream(config, liveStore);
  const session = useSession(auth);
  const { player, recording } = stream;
  const store = player?.store ?? liveStore;
  // History the stream does not repeat: recorded from the first message, whatever view or splash is on screen.
  // Before the source starts (an effect of useStream): the recording begins with all that came before its position.
  useLayoutEffect(() => {
    kpiBufferFor(store);
    occupancyBufferFor(store);
  }, [store]);
  const gate = useSplashGate();
  const view = useView();
  const phone = usePhone();
  const tour = useTour(store, !gate.open);
  const value = useMemo(() => ({ config, client, session, tour, ...stream }), [config, client, session, tour, stream]);
  const { t } = useI18n();
  const main = useRef<HTMLElement>(null);
  const shown = useRef(recording);
  useEffect(() => {
    // The button that switched between the recording and the live stream is gone: the keyboard goes on in the page.
    if (shown.current !== recording) main.current?.focus({ preventScroll: true });
    shown.current = recording;
  }, [recording]);
  useEffect(() => {
    // A link to a row scrolls to it instead (DataTable).
    if (!location.hash.includes('/')) document.documentElement.scrollTop = 0;
  }, [view]);
  useEffect(() => {
    document.title = `${t(`nav.${view}`)} · ${t('app.title')}`;
  }, [t, view]);

  if (gate.open) return <Splash onDone={gate.done} reducedMotion={gate.reducedMotion} />;

  return (
    <AppContextProvider value={value}>
      {/* Each switch starts a fresh page, so nothing of the live station is left in the recording. A tab that starts with the recording has nothing to leave: an open menu stays open when it arrives. */}
      <StoreProvider key={recording ? 'recording' : 'live'} store={store}>
        <ControlsProvider>
          <ModePopoverProvider>
            <button type="button" className="skip-link" onClick={() => main.current?.focus()}>
              {t('nav.skip')}
            </button>
            <Shortcuts />
            <AlertAnnouncer view={view} />
            <Header />
            <div className="shell">
              <Rail view={view} />
              <main className="page" ref={main} tabIndex={-1}>
                <PageHead view={view} />
                <div className="grid" data-view={view}>
                  {(view === 'network' && phone ? PHONE_NETWORK : LAYOUT[view]).map(([area, span]) => (
                    <PanelErrorBoundary key={area}>
                      <Section area={area} span={span} view={view} />
                    </PanelErrorBoundary>
                  ))}
                </div>
              </main>
            </div>
            <DisclaimerBar fixed />
          </ModePopoverProvider>
        </ControlsProvider>
      </StoreProvider>
      {/* Outside the part that starts afresh: "Lihat jam sibuk" is one of its steps. */}
      {tour.open ? <Tour onClose={tour.close} /> : null}
    </AppContextProvider>
  );
}
