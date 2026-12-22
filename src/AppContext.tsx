import { createContext, useContext, type ReactNode } from 'react';
import type { ApiClient } from './api/client';
import type { AppConfig } from './config';
import type { SessionView } from './session/useSession';
import type { Stream } from './source/useStream';
import type { TourState } from './tour/useTour';

export interface AppContextValue extends Stream {
  config: AppConfig;
  client: ApiClient;
  session: SessionView;
  tour: TourState;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppContextProvider({ value, children }: { value: AppContextValue; children: ReactNode }) {
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext requires AppContextProvider');
  return ctx;
}
