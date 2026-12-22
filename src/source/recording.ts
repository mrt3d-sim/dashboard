import type { FacilityId, StreamMessage } from '../contracts/types';
import { toSeconds } from '../reference/headway';
import { createStationStore, type StationStore } from '../state/store';
import type { DataSource } from './dataSource';
import { parseStreamMessage } from './streamMessage';

/** Messages applied by one timer at most, so that a very high rate or a tab that was hidden cannot freeze the page. */
const MAX_BATCH = 200;
/** How long before the incident its preset starts. */
const LEAD_S = 10;

export function parseRecording(text: string): StreamMessage[] {
  return text
    .split('\n')
    .map(parseStreamMessage)
    .filter((m): m is StreamMessage => m !== null);
}

/**
 * The messages `[from, to)` that bring a playback about to apply `next` to `time`. Forward: all in between, so the chart
 * and the alerts keep their history. Back: from the last snapshot before that time.
 */
export function seek(messages: readonly StreamMessage[], next: number, time: string): [from: number, to: number] {
  const after = messages.findIndex((m) => m.sim_time > time);
  const to = Math.max(1, after < 0 ? messages.length : after);
  if (to >= next) return [next, to];
  return [Math.max(0, messages.findLastIndex((m, i) => i < to && m.type === 'snapshot')), to];
}

export interface Preset {
  facility: FacilityId;
  /** Just before the facility goes out of service. */
  at: string;
}

export function incidentPreset(messages: readonly StreamMessage[]): Preset | null {
  const incident = messages.flatMap((m) => m.incidents ?? []).find((i) => i.type === 'facility_out_of_service');
  if (!incident?.facility_id) return null;
  const from = toSeconds(incident.started_at) - LEAD_S;
  const at = messages.findLast((m) => toSeconds(m.sim_time) <= from)?.sim_time;
  return at === undefined ? null : { facility: incident.facility_id, at };
}

function gapMs(prev: StreamMessage, next: StreamMessage | undefined): number {
  const ms = next ? Date.parse(next.emitted_at) - Date.parse(prev.emitted_at) : 1000;
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

export interface PlayerState {
  paused: boolean;
  rate: number;
}

/** Plays a recording in this browser, in a store of its own, round and round. Its controls act on the playback only. */
export interface Player extends DataSource {
  store: StationStore;
  /** First and last time in the recording. */
  range: { from: string; to: string };
  preset: Preset | null;
  /** Unix seconds at which the first message would have played, had the playback come to its position at 1x (`?replay=`). */
  t0(): number;
  getState(): PlayerState;
  subscribe(fn: () => void): () => void;
  pause(): void;
  resume(): void;
  setRate(rate: number): void;
  jump(time: string): void;
}

/** `t0`: see `Player`; the recording starts there with its history, by default at the first message. */
export function createPlayer(messages: readonly StreamMessage[], initialRate = 1, t0 = Date.now() / 1000): Player {
  const store = createStationStore();
  store.setConnection('mock');
  const listeners = new Set<() => void>();
  let state: PlayerState = { paused: false, rate: initialRate };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let next = 0;

  /** When each message plays, in ms from the first; the last entry is the length of one round. */
  const at = [0];
  messages.forEach((m, i) => at.push(at[i]! + gapMs(m, messages[i + 1])));
  const length = at.at(-1)!;

  // The position follows the wall clock, not a chain of timers: two tabs with one t0 stay together, also after one was hidden.
  let since = Date.now();
  const elapsed = (since - Math.round(t0 * 1000)) % length;
  let base = elapsed < 0 ? elapsed + length : elapsed;
  const position = (): number => (state.paused ? base : base + (Date.now() - since) * state.rate);

  const schedule = (): void => {
    clearTimeout(timer);
    if (running && !state.paused) timer = setTimeout(step, Math.max(0, (at[next]! - position()) / state.rate));
  };

  function step(max = MAX_BATCH): void {
    // Rounds nobody saw are left out.
    base -= Math.max(0, Math.floor(position() / length) - 1) * length;
    for (let applied = 0; applied < max && at[next]! <= position(); applied += 1) {
      store.receive(messages[next]!);
      next += 1;
      if (next === messages.length) {
        next = 0;
        base -= length;
      }
    }
    schedule();
  }

  const set = (change: Partial<PlayerState>, from = position()): void => {
    base = from;
    since = Date.now();
    state = { ...state, ...change };
    schedule();
    for (const fn of [...listeners]) fn();
  };

  return {
    store,
    range: { from: messages[0]!.sim_time, to: messages.at(-1)!.sim_time },
    preset: incidentPreset(messages),
    t0: () => Math.round((Date.now() - position()) / 1000),
    start() {
      if (running) return;
      running = true;
      if (!state.paused) step(Infinity);
    },
    stop() {
      running = false;
      clearTimeout(timer);
    },
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    pause: () => set({ paused: true }),
    resume: () => set({ paused: false }),
    setRate: (rate) => set({ rate }),
    jump(time) {
      const [from, to] = seek(messages, next, time);
      for (next = from; next < to; next += 1) store.receive(messages[next]!);
      next %= messages.length;
      set({}, at[to - 1]! - (next === 0 ? length : 0));
    },
  };
}
