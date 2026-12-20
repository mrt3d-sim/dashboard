import { afterEach, describe, expect, it, vi } from 'vitest';
import { RateLimited } from '../session/session';
import { createApiClient } from './client';

const BASE = 'http://api.test';
const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ack = { status: 'ack', command: 'pause', correlation_id: 'c1' };

function setup(res: () => Response | Promise<Response>) {
  const fetchMock = vi.fn(async () => res());
  return { fetchMock, client: createApiClient(`${BASE}/`, undefined, fetchMock as unknown as typeof fetch) };
}
const call = (m: ReturnType<typeof vi.fn>) => {
  const [url, init] = m.mock.calls[0] as [string, RequestInit];
  return { url, init };
};

afterEach(() => vi.useRealTimers());

describe('api client outcomes', () => {
  it('200 -> ack with result', async () => {
    const { client } = setup(() => json(200, ack));
    expect(await client.pause()).toEqual({ kind: 'ack', result: ack });
  });
  it('201 inject -> ack carrying incident_id', async () => {
    const r = { ...ack, command: 'inject_incident', incident_id: 'inc-1' };
    const { client } = setup(() => json(201, r));
    const out = await client.injectIncident({ type: 'train_delay', train_id: 'T1', delay_s: 60 } as never);
    expect(out).toEqual({ kind: 'ack', result: r });
  });
  it('504 -> timeout', async () => {
    const { client } = setup(() => json(504, { reason: 'simulator_timeout', message: 'x' }));
    expect(await client.resume()).toEqual({ kind: 'timeout' });
  });
  it('no response in 5000 ms -> timeout', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_u: string, init: RequestInit) =>
        new Promise<Response>((_, rej) => {
          init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
        }),
    );
    const client = createApiClient(BASE, undefined, fetchMock as unknown as typeof fetch);
    const p = client.pause();
    await vi.advanceTimersByTimeAsync(4999);
    let done = false;
    void p.then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(await p).toEqual({ kind: 'timeout' });
  });
  it.each([
    [409, 'replay_mode'],
    [422, 'unknown_incident'],
    [404, 'not_found'],
    [429, 'rate_limited'],
  ] as const)('%i -> reject %s, sent once', async (status, reason) => {
    const { client, fetchMock } = setup(() => json(status, { reason, message: 'm' }));
    expect(await client.clearIncident('x')).toEqual({ kind: 'reject', reason, status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('non-JSON 500 -> reject internal_error', async () => {
    const { client } = setup(() => new Response('boom', { status: 500 }));
    expect(await client.pause()).toEqual({ kind: 'reject', reason: 'internal_error', status: 500 });
  });
  it('JSON without reason -> internal_error', async () => {
    const { client } = setup(() => json(503, {}));
    expect(await client.pause()).toEqual({ kind: 'reject', reason: 'internal_error', status: 503 });
  });
  it('2xx with non-JSON body -> reject internal_error', async () => {
    const { client } = setup(() => new Response('not json', { status: 200 }));
    expect(await client.pause()).toEqual({ kind: 'reject', reason: 'internal_error', status: 200 });
  });
  it('201 with empty body -> reject internal_error', async () => {
    const { client } = setup(() => new Response('', { status: 201 }));
    const out = await client.injectIncident({ type: 'train_delay', train_id: 'T1', delay_s: 60 } as never);
    expect(out).toEqual({ kind: 'reject', reason: 'internal_error', status: 201 });
  });
  it('fetch TypeError -> unreachable', async () => {
    const { client } = setup(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await client.pause()).toEqual({ kind: 'unreachable' });
  });
});

describe('access token (API-16)', () => {
  const answers = (refresh: () => Promise<boolean>, ...statuses: number[]) => {
    const fetchMock = vi.fn(async () => {
      const status = statuses.shift()!;
      return json(status, status < 300 ? ack : { reason: status === 401 ? 'unauthenticated' : 'permission_denied', message: 'm' });
    });
    return { fetchMock, client: createApiClient(BASE, refresh, fetchMock as unknown as typeof fetch) };
  };

  it('sends the cookie', async () => {
    const { client, fetchMock } = setup(() => json(200, ack));
    await client.pause();
    expect(call(fetchMock).init.credentials).toBe('include');
  });

  it('401: refreshes once and sends the same command once more', async () => {
    const refresh = vi.fn(() => Promise.resolve(true));
    const { client, fetchMock } = answers(refresh, 401, 200);
    expect(await client.setSpeed(30)).toEqual({ kind: 'ack', result: ack });
    expect(refresh).toHaveBeenCalledTimes(1);
    const [first, second] = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect([second![0], second![1].body]).toEqual([first![0], first![1].body]);
  });

  it.each([
    ['still 401 after the refresh', () => Promise.resolve(true), [401, 401]],
    ['the session has ended', () => Promise.resolve(false), [401]],
    ['auth does not answer', () => Promise.reject(new TypeError('Failed to fetch')), [401]],
  ] as const)('unauthorized when %s', async (_name, refresh, statuses) => {
    const { client, fetchMock } = answers(refresh, ...statuses);
    expect(await client.pause()).toEqual({ kind: 'unauthorized' });
    expect(fetchMock).toHaveBeenCalledTimes(statuses.length);
  });

  it.each([
    ['another one: this browser goes on with a new token', true, { kind: 'ack', result: ack }],
    ['this one: sign in again', false, { kind: 'unauthorized' }],
  ] as const)('sessions ended from outside (token_stale), %s', async (_name, renewed, want) => {
    const refresh = vi.fn(() => Promise.resolve(renewed));
    const fetchMock = vi.fn(async () => json(200, ack)).mockResolvedValueOnce(json(401, { reason: 'token_stale', message: 'm' }));
    expect(await createApiClient(BASE, refresh, fetchMock as unknown as typeof fetch).pause()).toEqual(want);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(renewed ? 2 : 1);
  });

  it('a refresh that auth limits is a refusal, not the end of the session', async () => {
    const { client, fetchMock } = answers(() => Promise.reject(new RateLimited()), 401);
    expect(await client.pause()).toEqual({ kind: 'reject', reason: 'rate_limited', status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('403 is a refusal with its reason, without a refresh', async () => {
    const refresh = vi.fn(() => Promise.resolve(true));
    const { client } = answers(refresh, 403);
    expect(await client.pause()).toEqual({ kind: 'reject', reason: 'permission_denied', status: 403 });
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('api client requests', () => {
  it('setSpeed', async () => {
    const { client, fetchMock } = setup(() => json(200, ack));
    await client.setSpeed(30);
    const { url, init } = call(fetchMock);
    expect(url).toBe(`${BASE}/api/v1/control/speed`);
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ multiplier: 30 }));
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
  });
  it('pause/resume have no body', async () => {
    const a = setup(() => json(200, ack));
    await a.client.pause();
    expect(call(a.fetchMock).url).toBe(`${BASE}/api/v1/control/pause`);
    expect(call(a.fetchMock).init.method).toBe('POST');
    expect(call(a.fetchMock).init.body).toBeUndefined();
    const b = setup(() => json(200, ack));
    await b.client.resume();
    expect(call(b.fetchMock).url).toBe(`${BASE}/api/v1/control/resume`);
    expect(call(b.fetchMock).init.body).toBeUndefined();
  });
  it('returnToRealtime', async () => {
    const { client, fetchMock } = setup(() => json(200, ack));
    expect(await client.returnToRealtime()).toEqual({ kind: 'ack', result: ack });
    expect(call(fetchMock).url).toBe(`${BASE}/api/v1/control/realtime`);
    expect(call(fetchMock).init.method).toBe('POST');
    expect(call(fetchMock).init.body).toBeUndefined();
  });
  it('jump, day-type', async () => {
    const a = setup(() => json(200, ack));
    await a.client.jump('07:00:00');
    expect(call(a.fetchMock).url).toBe(`${BASE}/api/v1/control/jump`);
    expect(call(a.fetchMock).init.body).toBe(JSON.stringify({ time: '07:00:00' }));
    const b = setup(() => json(200, ack));
    await b.client.setDayType('weekend_holiday');
    expect(call(b.fetchMock).url).toBe(`${BASE}/api/v1/control/day-type`);
    expect(call(b.fetchMock).init.body).toBe(JSON.stringify({ day_type: 'weekend_holiday' }));
  });
  it('incidents POST and DELETE with encoded id', async () => {
    const spec = { type: 'train_delay', train_id: 'T1', delay_s: 60 } as never;
    const a = setup(() => json(201, ack));
    await a.client.injectIncident(spec);
    expect(call(a.fetchMock).url).toBe(`${BASE}/api/v1/control/incidents`);
    expect(call(a.fetchMock).init.body).toBe(JSON.stringify(spec));
    const b = setup(() => json(200, ack));
    await b.client.clearIncident('a/b c');
    expect(call(b.fetchMock).url).toBe(`${BASE}/api/v1/control/incidents/a%2Fb%20c`);
    expect(call(b.fetchMock).init.method).toBe('DELETE');
    expect(call(b.fetchMock).init.body).toBeUndefined();
  });
});
