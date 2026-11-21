import { createContext, useContext, type ReactNode } from 'react';
import type { ApiClient } from './api/client';
import type { AppConfig } from './config';

interface AppContextValue {
  config: AppConfig;
  client: ApiClient;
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
