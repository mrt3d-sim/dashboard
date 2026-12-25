import { useEffect, useRef, useState } from 'react';
import { DisclaimerBar } from '../components/DisclaimerBar';
import { useI18n } from '../i18n/I18nProvider';
import { Mark } from './Mark';

/** As long as the drawing takes and as it takes to fade (app.css, `.splash-mark`): under 3 s together (NFR-11). */
export const INTRO_MS = 1600;
export const OUTRO_MS = 333;
/** At rest from the start for people who ask for less motion. */
export const REDUCED_MS = 1500;
const SKIP_KEYS = new Set(['Escape', 'Enter', ' ']);

export function Splash({ onDone, reducedMotion }: { onDone(): void; reducedMotion: boolean }) {
  const { t } = useI18n();
  const [leaving, setLeaving] = useState(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    const [stay, leave] = reducedMotion ? [REDUCED_MS, 0] : [INTRO_MS, OUTRO_MS];
    const id = setTimeout(() => (leaving ? onDoneRef.current() : setLeaving(true)), leaving ? leave : stay);
    return () => clearTimeout(id);
  }, [leaving, reducedMotion]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (SKIP_KEYS.has(e.key)) {
        e.preventDefault();
        setLeaving(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="splash"
      role="region"
      aria-label={t('splash.loading')}
      aria-busy="true"
      data-leaving={leaving || undefined}
      onClick={() => setLeaving(true)}
    >
      <div className="splash-stage">
        <Mark />
      </div>
      <button type="button" className="splash-skip" onClick={() => setLeaving(true)}>
        {t('splash.skip')}
      </button>
      <div className="splash-disclaimer">
        <DisclaimerBar />
      </div>
    </div>
  );
}
