import { useSyncExternalStore } from 'react';
import { useAppContext } from '../AppContext';
import { useI18n } from '../i18n/I18nProvider';
import type { PlayerState } from '../source/recording';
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

/** The permission of `auth` that the api asks for on every control call (API-16). */
const CONTROL = 'sim.control';

const NOT_PLAYING: PlayerState = { paused: false, rate: 1 };
const notPlaying = () => NOT_PLAYING;
const noSubscription = () => () => {};

/** Pause and rate of the recording this browser plays. */
export function usePlayback(): PlayerState {
  const { player } = useAppContext();
  return useSyncExternalStore(player?.subscribe ?? noSubscription, player?.getState ?? notPlaying);
}

/** What drives the clock, in words, with the speed on screen. */
export function useMode(): { kind: ModeKind; label: string; tone: string; speed: number } {
  const { t } = useI18n();
  const kind = useStation(modeKind);
  const multiplier = useStation((s) => s.station?.snapshot.clock.multiplier ?? 1);
  const speed = multiplier * usePlayback().rate;
  return { kind, label: t(`mode.${kind}`, { n: speed }), tone: TONE[kind], speed };
}

/**
 * Why the live controls do not work; null when they do. `denied`: they are not offered at all, because this browser plays
 * the recording or the person may not control the simulation (DASH-17). `recording` is one the api replays.
 */
export function useControlsOff(): 'denied' | 'recording' | 'offline' | null {
  const { player, session } = useAppContext();
  const mode = useStation(clockMode);
  const offline = useStation((s) => s.connection === 'disconnected');
  if (player || !session.user?.permissions.includes(CONTROL)) return 'denied';
  return mode === 'recording' ? 'recording' : offline ? 'offline' : null;
}
