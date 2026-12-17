import type { ControlResult, DayType, ErrorBody, IncidentSpec, ReasonKey, Timetable } from '../contracts/types';

export type ControlOutcome =
  | { kind: 'ack'; result: ControlResult }
  | { kind: 'reject'; reason: ReasonKey; status: number }
  | { kind: 'timeout' }
  | { kind: 'unreachable' };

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
  getTimetable(d: DayType): Promise<string[]>;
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
  fetchImpl: typeof fetch = (...args) => fetch(...args),
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): ApiClient {
  const base = baseUrl.replace(/\/+$/, '');

  async function control(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<ControlOutcome> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const init: RequestInit = { method, signal: controller.signal };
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
      if (res.status === 504) return { kind: 'timeout' };
      return { kind: 'reject', reason: await readReason(res), status: res.status };
    } catch {
      return controller.signal.aborted ? { kind: 'timeout' } : { kind: 'unreachable' };
    } finally {
      clearTimeout(timer);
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
    async getTimetable(d) {
      const res = await fetchImpl(`${base}/api/v1/stations/BHI/timetable?day_type=${encodeURIComponent(d)}`);
      if (!res.ok) throw new Error(`timetable request failed: ${res.status}`);
      const body = (await res.json()) as Timetable;
      return body.departures.map((x) => x.time);
    },
  };
}
