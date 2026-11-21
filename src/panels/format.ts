import { toSeconds } from '../reference/headway';

export const EMPTY = '—';

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return EMPTY;
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)} %`;
}

export function delayLabel(scheduled: string, actual: string): string {
  const diff = toSeconds(actual) - toSeconds(scheduled);
  return diff > 0 ? `+${formatDuration(diff)}` : EMPTY;
}
