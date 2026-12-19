import type { FacilityId, StreamMessage } from '../contracts/types';
import { toSeconds } from '../reference/headway';
import { createStationStore, type StationStore } from '../state/store';
import type { DataSource } from './dataSource';
import { parseStreamMessage } from './streamMessage';

/** Playback that falls further behind than this (hidden tab, sleep) resumes from where it is. */
const MAX_LAG_MS = 2000;
/** Messages applied by one timer at most, so that a very high rate cannot freeze the page. */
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

function gapMs(prev: StreamMessage, next: StreamMessage | undefined, rate: number): number {
  const ms = (next ? Date.parse(next.emitted_at) - Date.parse(prev.emitted_at) : 1000) / rate;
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
  getState(): PlayerState;
  subscribe(fn: () => void): () => void;
  pause(): void;
  resume(): void;
  setRate(rate: number): void;
  jump(time: string): void;
}

export function createPlayer(messages: readonly StreamMessage[], initialRate = 1): Player {
  const store = createStationStore();
  store.setConnection('mock');
  const listeners = new Set<() => void>();
  let state: PlayerState = { paused: false, rate: initialRate };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let next = 0;
  // A schedule, not a chain of delays: timers that fire late on a busy page would slow the replay down.
  let due = 0;

  const schedule = (): void => {
    clearTimeout(timer);
    if (running && !state.paused) timer = setTimeout(step, Math.max(0, due - performance.now()));
  };

  function apply(): void {
    const msg = messages[next]!;
    store.receive(msg);
    due += gapMs(msg, messages[next + 1], state.rate);
    next = (next + 1) % messages.length;
  }

  function step(): void {
    const now = performance.now();
    if (now - due > MAX_LAG_MS) due = now;
    let applied = 0;
    do {
      apply();
      applied += 1;
    } while (due < now && applied < MAX_BATCH);
    schedule();
  }

  const set = (change: Partial<PlayerState>): void => {
    state = { ...state, ...change };
    // The message that was due waits its full gap again: under a second, and at the new rate.
    due = performance.now() + gapMs(messages.at(next - 1)!, messages[next || messages.length], state.rate);
    schedule();
    for (const fn of [...listeners]) fn();
  };

  return {
    store,
    range: { from: messages[0]!.sim_time, to: messages.at(-1)!.sim_time },
    preset: incidentPreset(messages),
    start() {
      if (running) return;
      running = true;
      due = performance.now();
      if (!state.paused) step();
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
      set({});
    },
  };
}
