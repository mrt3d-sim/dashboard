import type { Departure } from '../contracts/types';

export function toSeconds(time: string): number {
  const [h = 0, m = 0, s = 0] = time.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

/**
 * The gap between the last two departures, as run and by the timetable: one pair for both figures (decision 116).
 * A late train can leave after the one timetabled behind it, so the timetable gap has no sign. Null without a pair;
 * one across midnight is two service days, not a headway.
 */
export function headway(recent: readonly Departure[]): { actual: number; scheduled: number } | null {
  const [prev, last] = recent.slice(-2);
  if (!prev || !last) return null;
  const actual = toSeconds(last.actual) - toSeconds(prev.actual);
  if (actual < 0) return null;
  return { actual, scheduled: Math.abs(toSeconds(last.scheduled) - toSeconds(prev.scheduled)) };
}
