import { describe, expect, it } from 'vitest';
import { liveEnv } from '../e2e/live-env';

const all = { DASHBOARD_URL: 'http://h:1', API_BASE_URL: 'http://h:2', AUTH_URL: 'http://h:3', DEMO_BEARER: 'b' };

describe('live tests have no default stack (decision 278)', () => {
  it.each(Object.keys(all))('refuse without %s, and name it', (name) => {
    expect(() => liveEnv({ ...all, [name]: undefined })).toThrow(`Live tests refuse to run without ${name} `);
    expect(() => liveEnv({ ...all, [name]: '' })).toThrow(name);
  });

  it('name everything that is missing at once', () => {
    expect(() => liveEnv({})).toThrow('DASHBOARD_URL, API_BASE_URL, AUTH_URL, DEMO_BEARER');
  });

  it.each(['timeout', 'reconnect'])('the step %s stops containers, so it needs the compose project too', (LIVE_STEP) => {
    expect(() => liveEnv({ ...all, LIVE_STEP })).toThrow('COMPOSE_PROJECT_NAME');
    expect(liveEnv({ ...all, LIVE_STEP, COMPOSE_PROJECT_NAME: 'p' }).step).toBe(LIVE_STEP);
  });

  it('take the addresses as they are given', () => {
    expect(liveEnv(all)).toEqual({ dashboard: 'http://h:1', api: 'http://h:2', auth: 'http://h:3', bearer: 'b', step: '' });
  });
});
