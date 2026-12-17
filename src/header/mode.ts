import { useAppContext } from '../AppContext';
import { useI18n } from '../i18n/I18nProvider';
import type { StoreState } from '../state/store';
import { useStation } from '../state/StoreProvider';

/** Dot tone of each mode; the word always says it too (NFR-22). */
const TONE = { connecting: 'neutral', disconnected: 'bad', recording: 'info', paused: 'warn', simulated: 'info', realtime: 'ok' } as const;
export type ModeKind = keyof typeof TONE;

/** A stream without `clock.mode` is simulated, or a recording when the dashboard replays it (contracts README). */
function clockMode({ connection, station }: StoreState) {
  return station?.snapshot.clock.mode ?? (connection === 'mock' ? 'recording' : 'simulated');
}

/** Decision 111, first match wins. */
function modeKind(state: StoreState): ModeKind {
  if (state.connection === 'connecting' || state.connection === 'disconnected') return state.connection;
  const mode = clockMode(state);
  return mode !== 'recording' && state.station?.snapshot.clock.paused ? 'paused' : mode;
}

/** What drives the clock, in words, with the speed on screen: a recording plays back mockRate times faster. */
export function useMode(): { kind: ModeKind; label: string; tone: string; speed: number } {
  const { t } = useI18n();
  const { config } = useAppContext();
  const kind = useStation(modeKind);
  const multiplier = useStation((s) => s.station?.snapshot.clock.multiplier ?? 1);
  const speed = multiplier * (config.mockMode ? config.mockRate : 1);
  return { kind, label: t(`mode.${kind}`, { n: speed }), tone: TONE[kind], speed };
}

/** Why every control is off; null when they work. A recording is this build's fixture or one the api replays. */
export function useControlsOff(): 'recording' | 'offline' | null {
  const { config } = useAppContext();
  const mode = useStation(clockMode);
  const offline = useStation((s) => s.connection === 'disconnected');
  return config.mockMode || mode === 'recording' ? 'recording' : offline ? 'offline' : null;
}
