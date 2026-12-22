import { afterEach, describe, expect, it } from 'vitest';
import { appUrl, readConfig, writeReplay } from './config';

describe('readConfig', () => {
  it('returns defaults for empty env', () => {
    expect(readConfig({}, '')).toEqual({
      apiBaseUrl: 'http://localhost:8080',
      wsUrl: 'ws://localhost:8080/api/v1/stream',
      viewerUrl: 'http://localhost:5174',
      webUrl: 'http://localhost:4321',
      authUrl: '',
      mockMode: false,
      mockRate: 1,
      replay: null,
    });
  });

  it('derives wss url from https api base', () => {
    expect(readConfig({ VITE_API_BASE_URL: 'https://h:9' }, '').wsUrl).toBe(
      'wss://h:9/api/v1/stream',
    );
  });

  it('prefers explicit VITE_WS_URL', () => {
    const cfg = readConfig({ VITE_API_BASE_URL: 'https://h:9', VITE_WS_URL: 'ws://x/y' }, '');
    expect(cfg.wsUrl).toBe('ws://x/y');
  });

  it('reads viewer and web urls', () => {
    const cfg = readConfig({ VITE_VIEWER_URL: 'http://v', VITE_WEB_URL: 'http://w' }, '');
    expect(cfg.viewerUrl).toBe('http://v');
    expect(cfg.webUrl).toBe('http://w');
  });

  it('parses mock mode', () => {
    expect(readConfig({ VITE_MOCK_MODE: 'true' }, '').mockMode).toBe(true);
    expect(readConfig({ VITE_MOCK_MODE: 'false' }, '').mockMode).toBe(false);
    expect(readConfig({ VITE_MOCK_MODE: '' }, '').mockMode).toBe(false);
  });

  it('reads the auth url, which mock mode never uses', () => {
    expect(readConfig({ VITE_AUTH_URL: 'http://localhost:8083/' }, '').authUrl).toBe('http://localhost:8083');
    expect(readConfig({ VITE_AUTH_URL: 'http://localhost:8083', VITE_MOCK_MODE: 'true' }, '').authUrl).toBe('');
  });

  it('parses mockRate from query, falling back to 1', () => {
    expect(readConfig({}, '?mockRate=600').mockRate).toBe(600);
    expect(readConfig({}, '?mockRate=-1').mockRate).toBe(1);
    expect(readConfig({}, '?mockRate=abc').mockRate).toBe(1);
    expect(readConfig({}, '?mockRate=0').mockRate).toBe(1);
  });

  it.each([
    ['?replay=1797900000', 1797900000],
    ['?focus=ESC-P2&replay=0', 0],
    ['?replay=off', null],
    ['?replay=', null],
    ['?replay=-5', null],
    ['?replay=1.5', null],
    ['?replay=1e9', null],
    ['?replay=9999999999999999999999', null],
    ['?replay=on', null],
  ])('replay from %s', (search, want) => {
    expect(readConfig({}, search).replay).toBe(want);
  });
});

describe('writeReplay', () => {
  afterEach(() => history.replaceState(null, '', '/'));

  it('changes only its own parameter, without a step in the history', () => {
    history.replaceState(null, '', '/?mockRate=10&replay=5#trains');
    const steps = history.length;
    writeReplay(1797900000);
    expect(location.search + location.hash).toBe('?mockRate=10&replay=1797900000#trains');
    writeReplay('off');
    expect(location.search + location.hash).toBe('?mockRate=10&replay=off#trains');
    expect(history.length).toBe(steps);
  });
});

describe('appUrl', () => {
  it.each([
    ['http://localhost:5174', 'ESC-P2', 'http://localhost:5174/?focus=ESC-P2&theme=dark&lang=en'],
    ['http://h/viewer/', 'TS-11', 'http://h/viewer/?focus=TS-11&theme=dark&lang=en'],
    ['http://h/v?mockRate=10&focus=LFT-1&theme=light#x', 'TS-11', 'http://h/v?mockRate=10&focus=TS-11&theme=dark&lang=en#x'],
    ['http://h/', 'A&b=1 #', 'http://h/?focus=A%26b%3D1+%23&theme=dark&lang=en'],
  ])('%s focused on %s carries theme and lang (decision 144)', (viewer, id, want) => {
    expect(appUrl(viewer, 'dark', 'en', { focus: id })).toBe(want);
  });

  it('takes the recording or the live stream along', () => {
    expect(appUrl('http://h/', 'dark', 'en', { focus: 'TS-11', replay: 1797900000 })).toBe('http://h/?focus=TS-11&replay=1797900000&theme=dark&lang=en');
    expect(appUrl('http://h/', 'dark', 'en', { replay: 'off' })).toBe('http://h/?replay=off&theme=dark&lang=en');
  });

  it('without a focus, only theme and lang', () => {
    expect(appUrl('http://localhost:4321', 'system', 'id')).toBe('http://localhost:4321/?theme=system&lang=id');
  });
});
