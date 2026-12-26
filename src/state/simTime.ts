import type { Snapshot } from '../contracts/types';
import { toSeconds } from '../reference/headway';

export const DAY_S = 86_400;
/** Before 05:00 the station is closed (simulator `internal/simtime` `DayStart`). */
export const OPENS_S = 5 * 3600;
/** A bigger step than this between two messages is a jump, not a running clock (or a short connection gap). */
const JUMP_S = 15 * 60;

/** `t` on the running time line of `now`, which counts on past midnight: the occurrence closest to it. */
export function near(t: string, now: number): number {
  const s = toSeconds(t);
  return s + DAY_S * Math.round((now - s) / DAY_S);
}

/** `t` on that line as a time that has been: its last occurrence up to `now`, also when that is more than twelve hours ago. */
export function ago(t: string, now: number): number {
  const at = near(t, now);
  return at > now ? at - DAY_S : at;
}

/**
 * The simulator built the day anew: a jump either way, the recording looping, another day type, the return to real time.
 * Midnight is none of these, even when it changes the day type.
 */
export function rebuilt(prev: Pick<Snapshot, 'sim_time' | 'clock'>, next: Pick<Snapshot, 'sim_time' | 'clock'>): boolean {
  const diff = toSeconds(next.sim_time) - toSeconds(prev.sim_time);
  const step = (diff + DAY_S) % DAY_S;
  return step > JUMP_S || (diff >= 0 && next.clock.day_type !== prev.clock.day_type) || (next.clock.mode === 'realtime' && prev.clock.mode !== 'realtime');
}

/** Outside operating hours: no trains and no next departure on any platform (contracts README "Clock modes"). */
export function isClosed(s: Snapshot): boolean {
  return s.trains.length === 0 && s.platforms.length > 0 && s.platforms.every((p) => !p.next_departure);
}
