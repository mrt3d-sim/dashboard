import type { Lang } from './i18n/I18nProvider';
import type { ThemePref } from './theme/theme';

export interface AppConfig {
  apiBaseUrl: string;
  wsUrl: string;
  viewerUrl: string;
  webUrl: string;
  /** The auth service; empty: nobody can sign in. Always empty in mock mode, which calls no service. */
  authUrl: string;
  mockMode: boolean;
  mockRate: number;
  /** `?replay=<unix seconds>`: start in the recording, whose first message would have played then; null: nothing asked for. */
  replay: number | null;
}

const DEFAULT_API = 'http://localhost:8080';

function nonEmpty(value: string | undefined, fallback: string): string {
  return value && value.trim() !== '' ? value : fallback;
}

function deriveWsUrl(apiBaseUrl: string): string {
  const url = new URL(apiBaseUrl);
  const scheme = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${scheme}//${url.host}/api/v1/stream`;
}

function parseMockRate(search: string): number {
  const raw = new URLSearchParams(search).get('mockRate');
  const rate = raw === null || raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(rate) && rate > 0 ? rate : 1;
}

function parseReplay(search: string): number | null {
  const raw = new URLSearchParams(search).get('replay') ?? '';
  return /^\d{1,12}$/.test(raw) ? Number(raw) : null;
}

/** What `replay` says: the live stream, or the recording from a moment on. The viewer reads the same parameter. */
export type Replay = number | 'off';

/** Puts what this tab shows in the address bar, for a reload and for sharing. */
export function writeReplay(replay: Replay): void {
  const url = new URL(location.href);
  url.searchParams.set('replay', String(replay));
  history.replaceState(history.state, '', url);
}

export function readConfig(env: Record<string, string | undefined>, search: string): AppConfig {
  const apiBaseUrl = nonEmpty(env['VITE_API_BASE_URL'], DEFAULT_API);
  const mockMode = env['VITE_MOCK_MODE'] === 'true';
  return {
    apiBaseUrl,
    wsUrl: nonEmpty(env['VITE_WS_URL'], deriveWsUrl(apiBaseUrl)),
    viewerUrl: nonEmpty(env['VITE_VIEWER_URL'], 'http://localhost:5174'),
    webUrl: nonEmpty(env['VITE_WEB_URL'], 'http://localhost:4321'),
    authUrl: mockMode ? '' : (env['VITE_AUTH_URL'] ?? '').trim().replace(/\/+$/, ''),
    mockMode,
    mockRate: parseMockRate(search),
    replay: parseReplay(search),
  };
}

/** Decision 133: every link to the viewer opens or reuses this one tab. Without noopener, so the browser can find it again. */
export const VIEWER_TAB = 'mrt3d-viewer';

/**
 * A link to another app (viewer, web, auth, admin). Decision 144: it carries the current `theme` and `lang`, which the other app stores and
 * strips. Only for the viewer (its README "Deep link"): `focus` opens it on one facility or train, `replay` on what this tab shows.
 */
export function appUrl(base: string, theme: ThemePref, lang: Lang, viewer: { focus?: string; replay?: Replay } = {}): string {
  const url = new URL(base, location.href);
  for (const [key, value] of Object.entries(viewer)) url.searchParams.set(key, String(value));
  url.searchParams.set('theme', theme);
  url.searchParams.set('lang', lang);
  return url.href;
}
