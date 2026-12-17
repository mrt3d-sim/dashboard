export interface AppConfig {
  apiBaseUrl: string;
  wsUrl: string;
  viewerUrl: string;
  webUrl: string;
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
  return {
    apiBaseUrl,
    wsUrl: nonEmpty(env['VITE_WS_URL'], deriveWsUrl(apiBaseUrl)),
    viewerUrl: nonEmpty(env['VITE_VIEWER_URL'], 'http://localhost:5174'),
    webUrl: nonEmpty(env['VITE_WEB_URL'], 'http://localhost:4321'),
    mockMode: env['VITE_MOCK_MODE'] === 'true',
    mockRate: parseMockRate(search),
  };
}

/** Decision 133: every link to the viewer opens or reuses this one tab. Without noopener, so the browser can find it again. */
export const VIEWER_TAB = 'mrt3d-viewer';

/** Opens the viewer on one facility or train: the public contract is `<viewerUrl>/?focus=<id>` (viewer README "Deep link"). */
export function focusUrl(viewerUrl: string, id: string): string {
  const url = new URL(viewerUrl, location.href);
  url.searchParams.set('focus', id);
  return url.href;
}
