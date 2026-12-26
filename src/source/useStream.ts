import { useCallback, useEffect, useMemo, useState } from 'react';
import { writeReplay, type AppConfig } from '../config';
import type { History } from '../contracts/types';
import type { StationStore } from '../state/store';
import { loadPast } from './past';
import { createPlayer, parseRecording, type Player } from './recording';
import { createWsSource } from './wsSource';

const RECORDING = `${import.meta.env.BASE_URL}mock/bhi-weekday-am-peak`;

/** What came before the recording, from the file beside it; it plays without. */
async function loadHistory(): Promise<History | undefined> {
  try {
    const r = await fetch(`${RECORDING}.history.json`);
    return r.ok ? ((await r.json()) as History) : undefined;
  } catch {
    return undefined;
  }
}

async function loadRecording(rate: number, replay: number | null): Promise<Player | null> {
  try {
    const [r, history] = await Promise.all([fetch(`${RECORDING}.ndjson`), loadHistory()]);
    if (!r.ok) throw new Error(`recording request failed: ${r.status}`);
    const messages = parseRecording(await r.text());
    const first = messages[0];
    if (!first) throw new Error('the recording has no valid messages');
    if (first.type === 'snapshot' && history) messages[0] = { ...first, history };
    // A whole second, so that the address bar and the links say exactly where it is.
    return createPlayer(messages, rate, replay ?? Math.floor(Date.now() / 1000));
  } catch (err) {
    console.warn('the recording failed to load', err);
    return null;
  }
}

export interface Stream {
  /** What drives this browser tab when it is not the live stream. */
  player: Player | null;
  /** The tab shows the recording, or waits for the one it was opened with. */
  recording: boolean;
  /** Loads the recording and switches to it; false, still on the live stream, when it cannot be loaded. */
  play(): Promise<boolean>;
  /** Back to the live stream. */
  live(): void;
}

/**
 * One source at a time: the live stream into `store`, or the recording into the player's own. Mock mode and
 * `?replay=<t0>` start with the recording; when that one does not load, a live build goes on with the live stream.
 */
export function useStream({ mockMode, mockRate, replay, apiBaseUrl, wsUrl }: AppConfig, store: StationStore): Stream {
  const [player, setPlayer] = useState<Player | null>(null);
  const [first, setFirst] = useState(mockMode || replay !== null);
  const recording = player !== null || first;
  useEffect(() => {
    if (!mockMode && replay === null) return;
    store.setConnection('mock');
    void loadRecording(mockRate, replay).then((p) => {
      setPlayer(p);
      if (!mockMode) setFirst(false);
    });
  }, [mockMode, mockRate, replay, store]);
  useEffect(() => {
    if (!player && recording) return;
    const source = player ?? createWsSource({ url: wsUrl, store, loadPast: (stop) => loadPast(apiBaseUrl, stop) });
    source.start();
    return () => source.stop();
  }, [player, recording, apiBaseUrl, wsUrl, store]);
  const play = useCallback(async () => {
    const p = await loadRecording(mockRate, null);
    if (!p) return false;
    writeReplay(p.t0());
    setPlayer(p);
    return true;
  }, [mockRate]);
  const live = useCallback(() => {
    writeReplay('off');
    setPlayer(null);
  }, []);
  return useMemo(() => ({ player, recording, play, live }), [player, recording, play, live]);
}
