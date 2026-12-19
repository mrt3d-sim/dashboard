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
  };
}

/** Decision 133: every link to the viewer opens or reuses this one tab. Without noopener, so the browser can find it again. */
export const VIEWER_TAB = 'mrt3d-viewer';

/**
 * A link to another app (viewer, web, auth, admin). Decision 144: it carries the current `theme` and `lang`, which the other app stores and
 * strips. `focus` opens the viewer on one facility or train: `<viewerUrl>/?focus=<id>` (viewer README "Deep link").
 */
export function appUrl(base: string, theme: ThemePref, lang: Lang, focus?: string): string {
  const url = new URL(base, location.href);
  if (focus !== undefined) url.searchParams.set('focus', focus);
  url.searchParams.set('theme', theme);
  url.searchParams.set('lang', lang);
  return url.href;
}
