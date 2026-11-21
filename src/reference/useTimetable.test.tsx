import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../api/client';
import type { AppConfig } from '../config';
import timetable from './timetable.json';
import { useTimetable } from './useTimetable';

const cfg = (mockMode: boolean): AppConfig => ({
  apiBaseUrl: 'http://x', wsUrl: 'ws://x', viewerUrl: 'v', webUrl: 'w', mockMode, mockRate: 1,
});
const fake = (getTimetable: ApiClient['getTimetable']): ApiClient => ({ getTimetable }) as ApiClient;

describe('useTimetable', () => {
  it('bundled first, REST replaces in live mode', async () => {
    const get = vi.fn(async () => ['01:00:00', '01:05:00']);
    const client = fake(get);
    const config = cfg(false);
    const { result } = renderHook(() => useTimetable(config, client, 'weekday'));
    expect(result.current).toBe(timetable.weekday);
    await waitFor(() => expect(result.current).toEqual(['01:00:00', '01:05:00']));
    expect(get).toHaveBeenCalledWith('weekday');
  });
  it('failure keeps bundled', async () => {
    const get = vi.fn(async () => { throw new Error('x'); });
    const client = fake(get);
    const config = cfg(false);
    const { result } = renderHook(() => useTimetable(config, client, 'weekend_holiday'));
    await waitFor(() => expect(get).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(result.current).toBe(timetable.weekend_holiday);
  });
  it('mock mode never calls REST', () => {
    const get = vi.fn(async () => ['x']);
    const { result } = renderHook(() => useTimetable(cfg(true), fake(get), 'weekday'));
    expect(result.current).toBe(timetable.weekday);
    expect(get).not.toHaveBeenCalled();
  });
  it('ignores stale response after dayType change', async () => {
    let resolveWeekday: (v: string[]) => void = () => {};
    const get = vi.fn((d: string) =>
      d === 'weekday' ? new Promise<string[]>((r) => { resolveWeekday = r; }) : Promise.resolve(['09:00:00']),
    );
    const client = fake(get as ApiClient['getTimetable']);
    const config = cfg(false);
    const { result, rerender } = renderHook(({ d }) => useTimetable(config, client, d), {
      initialProps: { d: 'weekday' as 'weekday' | 'weekend_holiday' },
    });
    rerender({ d: 'weekend_holiday' });
    await waitFor(() => expect(result.current).toEqual(['09:00:00']));
    await act(async () => { resolveWeekday(['stale']); await Promise.resolve(); });
    expect(result.current).toEqual(['09:00:00']);
  });
});
