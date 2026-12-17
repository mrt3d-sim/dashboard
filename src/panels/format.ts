import type { Lang } from '../i18n/I18nProvider';
import { toSeconds } from '../reference/headway';

export const EMPTY = '—';

/** DESIGN Copy: durations in charts and tables read `7′20″`. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return EMPTY;
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}′${String(s).padStart(2, '0')}″`;
}

/** DESIGN Copy: `68 %` in Indonesian, `68%` in English. */
export function formatPercent(fraction: number, lang: Lang): string {
  return `${Math.round(fraction * 100)}${lang === 'id' ? ' ' : ''}%`;
}

/** DESIGN Copy: `07.08` (ID) / `07:08` (EN), with seconds on request; takes `HH:MM:SS` or seconds of day. */
export function formatHm(time: string | number, lang: Lang, seconds = false): string {
  const s = typeof time === 'number' ? time : toSeconds(time);
  const day = ((Math.floor(s) % 86400) + 86400) % 86400;
  const p = (x: number) => String(Math.floor(x)).padStart(2, '0');
  const sep = lang === 'id' ? '.' : ':';
  return `${p(day / 3600)}${sep}${p((day % 3600) / 60)}${seconds ? `${sep}${p(day % 60)}` : ''}`;
}

export function delayLabel(scheduled: string, actual: string): string {
  const diff = toSeconds(actual) - toSeconds(scheduled);
  return diff > 0 ? `+${formatDuration(diff)}` : EMPTY;
}
