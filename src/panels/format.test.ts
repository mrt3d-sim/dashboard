import { describe, expect, it } from 'vitest';
import { delayLabel, formatDuration, formatHm, formatPercent } from './format';

describe('format', () => {
  it('formatDuration', () => {
    expect(formatDuration(300)).toBe('5′00″');
    expect(formatDuration(65)).toBe('1′05″');
    expect(formatDuration(0)).toBe('0′00″');
    expect(formatDuration(null)).toBe('—');
  });
  it('formatPercent', () => {
    expect(formatPercent(0.68, 'id')).toBe('68 %');
    expect(formatPercent(0.625, 'en')).toBe('63%');
    expect(formatPercent(0, 'id')).toBe('0 %');
  });
  it('formatHm: dots in ID, colons in EN, past midnight wraps', () => {
    expect(formatHm('07:05:30', 'id')).toBe('07.05');
    expect(formatHm('07:05:30', 'id', true)).toBe('07.05.30');
    expect(formatHm('07:05:30', 'en', true)).toBe('07:05:30');
    expect(formatHm(24 * 3600 + 60, 'id')).toBe('00.01');
    expect(formatHm(-600, 'en')).toBe('23:50');
  });
  it('delayLabel', () => {
    expect(delayLabel('07:00:00', '07:00:04')).toBe('+0′04″');
    expect(delayLabel('07:00:00', '07:01:05')).toBe('+1′05″');
    expect(delayLabel('07:00:00', '07:00:00')).toBe('—');
    expect(delayLabel('07:00:04', '07:00:00')).toBe('—');
  });
});
