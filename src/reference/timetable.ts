import type { DayType } from '../contracts/types';
import timetable from '../data/timetable-bhi.json';

export const DAY_TYPES: readonly DayType[] = ['weekday', 'weekend_holiday'];
export const TIMETABLE_SOURCE = timetable.source;

const DEPARTURES: Record<DayType, readonly string[]> = timetable.departures;
const hourOf = (t: string): number => Number(t.slice(0, 2));
const all = DAY_TYPES.flatMap((d) => DEPARTURES[d].map(hourOf));
const first = Math.min(...all);

/** The hours with trains, first to last. */
export const SERVICE_HOURS: readonly number[] = Array.from({ length: Math.max(...all) - first + 1 }, (_, i) => first + i);

export const firstDeparture = (day: DayType): string => DEPARTURES[day][0]!;

/** Timetabled departures in each of the service hours, both tracks together. */
export function departuresPerHour(day: DayType): number[] {
  return SERVICE_HOURS.map((h) => DEPARTURES[day].filter((t) => hourOf(t) === h).length);
}

/** Step of the heat ramp (`--heat-1` to `--heat-5`): up to 3, 5, 7, 10 trains an hour, or more. */
export const heatLevel = (n: number): number => 1 + [3, 5, 7, 10].filter((top) => n > top).length;
