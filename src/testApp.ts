import type { ApiClient } from './api/client';
import type { AppContextValue } from './AppContext';
import { readConfig } from './config';
import type { SessionUser } from './session/session';
import type { SessionView } from './session/useSession';

export const OPERATOR: SessionUser = {
  id: '019bd3a1-6f0e-7c3a-9d2b-5a1c0e7f4b22',
  login: 'operator.one',
  display_name: 'Operator One',
  roles: ['operator'],
  permissions: ['sim.control'],
  admin_url: null,
  expires_at: '2026-12-19T09:10:00Z',
};

export const makeSession = (over: Partial<SessionView> = {}): SessionView => ({ user: OPERATOR, ended: false, reload: () => {}, end: () => {}, ...over });

/** The app's context for component tests: a live dashboard with an operator signed in. */
export const makeApp = (over: Partial<AppContextValue> = {}): AppContextValue => ({
  config: readConfig({ VITE_AUTH_URL: 'http://auth.test' }, ''),
  client: {} as ApiClient,
  session: makeSession(),
  tour: { open: false, start: () => {}, close: () => {} },
  player: null,
  recording: false,
  play: () => Promise.resolve(true),
  live: () => {},
  ...over,
});
