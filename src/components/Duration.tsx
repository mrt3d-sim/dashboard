import { useI18n } from '../i18n/I18nProvider';
import { EMPTY, formatDuration } from '../panels/format';

/** `7′20″` for the eye, "7 menit 20 detik" for a screen reader and "Bacakan". */
export function Duration({ seconds, sign = '' }: { seconds: number | null; sign?: string }) {
  const { lang } = useI18n();
  if (seconds === null) return EMPTY;
  const total = Math.max(0, Math.round(seconds));
  const words = (n: number, unit: 'minute' | 'second') => new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: 'long' }).format(n);
  return (
    <>
      <span aria-hidden="true">
        {sign}
        {formatDuration(total)}
      </span>
      <span className="sr-only">{`${words(Math.floor(total / 60), 'minute')} ${words(total % 60, 'second')}`}</span>
    </>
  );
}
