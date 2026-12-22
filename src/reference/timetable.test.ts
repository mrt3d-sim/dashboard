import { describe, expect, it } from 'vitest';
import { SERVICE_HOURS, departuresPerHour, firstDeparture, heatLevel } from './timetable';

const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

describe('timetable', () => {
  it('counts every departure of both day types once, hour by hour', () => {
    expect([SERVICE_HOURS[0], SERVICE_HOURS.at(-1)]).toEqual([5, 23]);
    expect(sum(departuresPerHour('weekday'))).toBe(142);
    expect(sum(departuresPerHour('weekend_holiday'))).toBe(109);
    expect(departuresPerHour('weekday')[SERVICE_HOURS.indexOf(7)]).toBe(12);
    expect(firstDeparture('weekday')).toBe('05:06:30');
  });

  it('has five steps of shade', () => {
    expect([0, 3, 4, 5, 6, 7, 8, 10, 11, 20].map(heatLevel)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
});
