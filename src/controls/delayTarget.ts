import type { Snapshot, Train } from '../contracts/types';

const TOO_LATE = new Set<Train['state']>(['doors_closed', 'departing', 'departed']);

/** The train a delay without `train_id` hits: the simulator takes the earliest departure whose doors have not closed. */
export function delayTarget(s: Snapshot): Train | null {
  return s.trains.filter((t) => !TOO_LATE.has(t.state)).sort((a, b) => a.scheduled_departure.localeCompare(b.scheduled_departure))[0] ?? null;
}
