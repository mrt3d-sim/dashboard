import type { AppConfig } from './config';
import { useDataSource } from './source/useDataSource';
import type { StationStore } from './state/store';

export function App({ config, store }: { config: AppConfig; store: StationStore }) {
  useDataSource(config, store);
  return <main />;
}
