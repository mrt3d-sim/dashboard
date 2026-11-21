import { describe, expect, it } from 'vitest';
import { FACILITY_IDS, facilityMeta } from './facilities';
import { currentHeadwaySeconds, scheduledHeadwaySeconds } from './headway';
import timetable from './timetable.json';

describe('facilityMeta', () => {
  it('maps ids', () => {
    expect(facilityMeta('ESC-P2')).toEqual({ id: 'ESC-P2', type: 'escalator', level: 'platform', number: 2 });
    expect(facilityMeta('STR-C1')).toMatchObject({ type: 'stair', level: 'concourse', number: 1 });
    expect(facilityMeta('LFT-1')).toMatchObject({ type: 'lift', level: 'concourse', number: 1 });
    expect(facilityMeta('GATE-2')).toMatchObject({ type: 'gate_array', level: 'concourse', number: 2 });
    expect(facilityMeta('PSD-1')).toMatchObject({ type: 'platform_screen_doors', level: 'platform', number: 1 });
  });
  it('lists 20 ids in order', () => {
    expect(FACILITY_IDS).toHaveLength(20);
    expect(FACILITY_IDS[0]).toBe('ESC-C1');
    expect(FACILITY_IDS[19]).toBe('PSD-2');
  });
});

describe('timetable.json', () => {
  it('has bundled data', () => {
    expect(timetable.weekday).toHaveLength(142);
    expect(timetable.weekend_holiday).toHaveLength(109);
    expect(timetable.weekday[0]).toBe('05:06:30');
    expect(timetable.weekday.at(-1)).toBe('23:31:30');
    expect(timetable.source).toMatch(/^https:\/\/www\.jakartamrt\.co\.id/);
  });
});

describe('headway', () => {
  it('scheduled', () => {
    expect(scheduledHeadwaySeconds(timetable.weekday, '08:00:00')).toBe(300);
    expect(scheduledHeadwaySeconds(timetable.weekday, '04:00:00')).toBeNull();
    expect(scheduledHeadwaySeconds(timetable.weekday, '23:59:00')).toBeNull();
  });
  it('current', () => {
    const d = (actual: string) => ({ train_id: 'T1', track: 'A', scheduled: actual, actual }) as never;
    expect(currentHeadwaySeconds([d('07:00:00'), d('07:08:10'), d('07:14:10')])).toBe(360);
    expect(currentHeadwaySeconds([d('07:00:00')])).toBeNull();
    expect(currentHeadwaySeconds([])).toBeNull();
    expect(currentHeadwaySeconds([d('23:00:00'), d('01:00:00')])).toBeNull();
  });
});
