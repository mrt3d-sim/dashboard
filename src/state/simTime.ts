import type { Snapshot } from '../contracts/types';
import { toSeconds } from '../reference/headway';

const DAY_S = 86_400;
/** A bigger step than this between two messages is a jump, not a running clock (or a short connection gap). */
const JUMP_S = 15 * 60;

/** `t` on the running time line of `now`, which counts on past midnight: the occurrence closest to it. */
export function near(t: string, now: number): number {
  const s = toSeconds(t);
  return s + DAY_S * Math.round((now - s) / DAY_S);
}

/** The clock left the old run (a jump either way, the recording looping, the return to real time); midnight is no jump. */
export function rebuilt(prev: Pick<Snapshot, 'sim_time' | 'clock'>, next: Pick<Snapshot, 'sim_time' | 'clock'>): boolean {
  const step = (toSeconds(next.sim_time) - toSeconds(prev.sim_time) + DAY_S) % DAY_S;
  return step > JUMP_S || (next.clock.mode === 'realtime' && prev.clock.mode !== 'realtime');
}

/** Outside operating hours: no trains and no next departure on any platform (contracts README "Clock modes"). */
export function isClosed(s: Snapshot): boolean {
  return s.trains.length === 0 && s.platforms.length > 0 && s.platforms.every((p) => !p.next_departure);
}
