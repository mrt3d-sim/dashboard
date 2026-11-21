import type { Departure } from '../contracts/types';

export function toSeconds(time: string): number {
  const [h = 0, m = 0, s = 0] = time.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

export function currentHeadwaySeconds(recent: Departure[]): number | null {
  if (recent.length < 2) return null;
  const last = recent[recent.length - 1];
  const prev = recent[recent.length - 2];
  if (!last || !prev) return null;
  const diff = toSeconds(last.actual) - toSeconds(prev.actual);
  return diff < 0 ? null : diff;
}

export function scheduledHeadwaySeconds(timetable: string[], simTime: string): number | null {
  const now = toSeconds(simTime);
  const nextIdx = timetable.findIndex((t) => toSeconds(t) >= now);
  if (nextIdx < 1) return null;
  const next = timetable[nextIdx];
  const prev = timetable[nextIdx - 1];
  if (next === undefined || prev === undefined) return null;
  return toSeconds(next) - toSeconds(prev);
}
