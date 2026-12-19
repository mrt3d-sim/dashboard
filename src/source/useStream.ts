import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppConfig } from '../config';
import type { StationStore } from '../state/store';
import { createPlayer, parseRecording, type Player } from './recording';
import { createWsSource } from './wsSource';

const RECORDING_FILE = 'mock/bhi-weekday-am-peak.ndjson';

async function loadRecording(rate: number): Promise<Player> {
  const r = await fetch(`${import.meta.env.BASE_URL}${RECORDING_FILE}`);
  if (!r.ok) throw new Error(`recording request failed: ${r.status}`);
  const messages = parseRecording(await r.text());
  if (messages.length === 0) throw new Error('the recording has no valid messages');
  return createPlayer(messages, rate);
}

export interface Stream {
  /** What drives this browser tab when it is not the live stream. */
  player: Player | null;
  /** Loads the recording and switches to it; false, still on the live stream, when it cannot be loaded. */
  play(): Promise<boolean>;
  /** Back to the live stream. */
  live(): void;
}

/** One source at a time: the live stream into `store`, or the recording into the player's own. Mock mode starts with the recording. */
export function useStream({ mockMode, mockRate, wsUrl }: AppConfig, store: StationStore): Stream {
  const [player, setPlayer] = useState<Player | null>(null);
  const play = useCallback(
    () =>
      loadRecording(mockRate).then(
        (p) => {
          setPlayer(p);
          return true;
        },
        (err: unknown) => {
          console.warn('the recording failed to load', err);
          return false;
        },
      ),
    [mockRate],
  );
  useEffect(() => {
    if (!mockMode) return;
    store.setConnection('mock');
    void play();
  }, [mockMode, store, play]);
  useEffect(() => {
    if (!player && mockMode) return;
    const source = player ?? createWsSource({ url: wsUrl, store });
    source.start();
    return () => source.stop();
  }, [player, mockMode, wsUrl, store]);
  const live = useCallback(() => setPlayer(null), []);
  return useMemo(() => ({ player, play, live }), [player, play, live]);
}
