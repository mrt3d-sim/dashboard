import { useEffect } from 'react';
import type { AppConfig } from '../config';
import type { StationStore } from '../state/store';
import { createFixtureSource } from './fixtureSource';
import { createWsSource } from './wsSource';

const FIXTURE_FILE = 'mock/bhi-weekday-am-peak.ndjson';

export function useDataSource(config: AppConfig, store: StationStore): void {
  const { mockMode, mockRate, wsUrl } = config;
  useEffect(() => {
    const source = mockMode
      ? createFixtureSource({
          load: () => fetch(`${import.meta.env.BASE_URL}${FIXTURE_FILE}`).then((r) => r.text()),
          store,
          rate: mockRate,
        })
      : createWsSource({ url: wsUrl, store });
    source.start();
    return () => source.stop();
  }, [mockMode, mockRate, wsUrl, store]);
}
