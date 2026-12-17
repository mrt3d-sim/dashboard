import { describe, expect, it } from 'vitest';
import { FACILITY_IDS, facilityMeta } from './facilities';
import type { Departure } from '../contracts/types';
import { headway } from './headway';

describe('facilityMeta', () => {
  it('maps ids', () => {
    expect(facilityMeta('ESC-P2')).toEqual({ id: 'ESC-P2', type: 'escalator', level: 'platform', number: 2 });
    expect(facilityMeta('STR-C1')).toMatchObject({ type: 'stair', level: 'concourse', number: 1 });
    expect(facilityMeta('LFT-1')).toMatchObject({ type: 'lift', level: 'platform', number: 1 });
    expect(facilityMeta('LFT-2')).toMatchObject({ type: 'lift', level: 'concourse', number: 2 });
    expect(facilityMeta('GATE-2')).toMatchObject({ type: 'gate_array', level: 'concourse', number: 2 });
    expect(facilityMeta('PSD-1')).toMatchObject({ type: 'platform_screen_doors', level: 'platform', number: 1 });
  });
  it('lists 20 ids in order', () => {
    expect(FACILITY_IDS).toHaveLength(20);
    expect(FACILITY_IDS[0]).toBe('ESC-C1');
    expect(FACILITY_IDS[19]).toBe('PSD-2');
  });
});

/** BHI weekday timetable: 07:08:10, 07:14:10, 07:19:10, 07:24:10 (jakartamrt.co.id). */
describe('headway', () => {
  const dep = (train_id: string, scheduled: string, actual = scheduled): Departure => ({ train_id, track: 1, scheduled, actual });

  it('compares the last two departures, not the timetable around the clock', () => {
    // At 07:20 the timetable around the clock says 5 min; the pair on show is 07:08:10 to 07:14:10.
    expect(headway([dep('TS-11', '07:01:10'), dep('TS-12', '07:08:10'), dep('TS-13', '07:14:10')])).toEqual({ actual: 360, scheduled: 360 });
  });
  it('a late train widens the actual gap only, then narrows the next one', () => {
    const late = dep('TS-13', '07:14:10', '07:17:10');
    expect(headway([dep('TS-12', '07:08:10'), late])).toEqual({ actual: 540, scheduled: 360 });
    expect(headway([late, dep('TS-14', '07:19:10')])).toEqual({ actual: 120, scheduled: 300 });
  });
  it('a train late enough to leave behind the next one keeps the gap of that pair', () => {
    expect(headway([dep('TS-14', '07:19:10'), dep('TS-13', '07:14:10', '07:20:10')])).toEqual({ actual: 60, scheduled: 300 });
  });
  it('has neither figure without a pair, or with midnight between the two', () => {
    expect(headway([])).toBeNull();
    expect(headway([dep('TS-13', '07:14:10')])).toBeNull();
    expect(headway([dep('TS-16', '23:31:30'), dep('TS-01', '05:06:30')])).toBeNull();
  });
});
