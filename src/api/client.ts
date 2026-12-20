import type { ControlResult, DayType, ErrorBody, IncidentSpec, ReasonKey } from '../contracts/types';
import { RateLimited } from '../session/session';

export type ControlOutcome =
  | { kind: 'ack'; result: ControlResult }
  | { kind: 'reject'; reason: ReasonKey; status: number }
  | { kind: 'timeout' }
  | { kind: 'unreachable' }
  /** 401 also after a refresh: the session has ended. */
  | { kind: 'unauthorized' };

export interface ApiClient {
  setSpeed(multiplier: number): Promise<ControlOutcome>;
  pause(): Promise<ControlOutcome>;
  resume(): Promise<ControlOutcome>;
  /** Leaves every demo mode (decision 111); already in real time it is an ack. */
  returnToRealtime(): Promise<ControlOutcome>;
  jump(time: string): Promise<ControlOutcome>;
  setDayType(d: DayType): Promise<ControlOutcome>;
  injectIncident(spec: IncidentSpec): Promise<ControlOutcome>;
  clearIncident(id: string): Promise<ControlOutcome>;
}

const DEFAULT_TIMEOUT_MS = 5000;

async function readReason(res: Response): Promise<ReasonKey> {
  try {
    const body = (await res.json()) as Partial<ErrorBody> | null;
    return body?.reason ?? 'internal_error';
  } catch {
    return 'internal_error';
  }
}

export function createApiClient(
  baseUrl: string,
  /** Gets a new access token; false when the session has ended. */
  refresh: () => Promise<boolean> = () => Promise.resolve(false),
  fetchImpl: typeof fetch = (...args) => fetch(...args),
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): ApiClient {
  const base = baseUrl.replace(/\/+$/, '');

  async function send(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<ControlOutcome> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const init: RequestInit = { method, signal: controller.signal, credentials: 'include' };
    if (body !== undefined) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body);
    }
    try {
      const res = await fetchImpl(`${base}${path}`, init);
      if (res.ok) {
        try {
          return { kind: 'ack', result: (await res.json()) as ControlResult };
        } catch {
          return { kind: 'reject', reason: 'internal_error', status: res.status };
        }
      }
      if (res.status === 401) return { kind: 'unauthorized' };
      if (res.status === 504) return { kind: 'timeout' };
      return { kind: 'reject', reason: await readReason(res), status: res.status };
    } catch {
      return controller.signal.aborted ? { kind: 'timeout' } : { kind: 'unreachable' };
    } finally {
      clearTimeout(timer);
    }
  }

  async function control(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<ControlOutcome> {
    const first = await send(method, path, body);
    if (first.kind !== 'unauthorized') return first;
    try {
      return (await refresh()) ? await send(method, path, body) : first;
    } catch (e) {
      return e instanceof RateLimited ? { kind: 'reject', reason: 'rate_limited', status: 429 } : first;
    }
  }

  return {
    setSpeed: (multiplier) => control('POST', '/api/v1/control/speed', { multiplier }),
    pause: () => control('POST', '/api/v1/control/pause'),
    resume: () => control('POST', '/api/v1/control/resume'),
    returnToRealtime: () => control('POST', '/api/v1/control/realtime'),
    jump: (time) => control('POST', '/api/v1/control/jump', { time }),
    setDayType: (day_type) => control('POST', '/api/v1/control/day-type', { day_type }),
    injectIncident: (spec) => control('POST', '/api/v1/control/incidents', spec),
    clearIncident: (id) => control('DELETE', `/api/v1/control/incidents/${encodeURIComponent(id)}`),
  };
}
