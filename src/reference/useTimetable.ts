import { useEffect, useState } from 'react';
import type { ApiClient } from '../api/client';
import type { AppConfig } from '../config';
import type { DayType } from '../contracts/types';
import timetable from './timetable.json';

export function useTimetable(config: AppConfig, client: ApiClient, dayType: DayType): string[] {
  const bundled = timetable[dayType];
  const [fetched, setFetched] = useState<{ dayType: DayType; times: string[] } | null>(null);
  const { mockMode } = config;

  useEffect(() => {
    if (mockMode) return;
    let active = true;
    client
      .getTimetable(dayType)
      .then((times) => {
        if (active) setFetched({ dayType, times });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mockMode, client, dayType]);

  return !mockMode && fetched?.dayType === dayType ? fetched.times : bundled;
}
