import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { prefersReducedMotion } from '../splash/useSplashGate';

const STEPS = [1, 2, 3, 4, 5, 6] as const;
type Step = (typeof STEPS)[number];

/** What each step talks about: the first of these that is on screen. app.css (`html[data-tour]`) outlines the same things. */
export const TOUR_TARGETS: Record<Step, readonly string[]> = {
  1: ['.kpis', '[data-area=closed]'],
  2: ['[data-area=occupancy]', '[data-area=closed]'],
  3: ['[data-area=alerts]'],
  // Phones have the controls behind their tab.
  4: ['[data-area=controls]', '.rail-item[href="#controls"]'],
  5: ['.clock'],
  6: ['.rail'],
};

const visible = (el: Element | null): el is HTMLElement => el instanceof HTMLElement && el.getClientRects().length > 0;

/** Guided tour (DESIGN "Guided tour"): one card that stays in its place, beside a page that stays usable. */
export function Tour({ onClose }: { onClose(): void }) {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>(1);
  const id = useId();
  const next = useRef<HTMLButtonElement>(null);
  const last = step === STEPS.length;

  useEffect(() => {
    const from = document.activeElement;
    next.current?.focus({ preventScroll: true });
    return () => {
      const back = visible(from) && from !== document.body ? from : document.querySelector('main');
      back?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.tour = String(step);
    const target = TOUR_TARGETS[step].map((s) => document.querySelector(s)).find(visible);
    // The key figures are at the top: "center" shows the page from its title.
    if (target?.closest('main')) target.scrollIntoView({ block: step === 1 ? 'center' : 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    return () => {
      delete root.dataset.tour;
    };
  }, [step]);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) onClose();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    // On the window: an open menu, whose listener is on the document, takes Esc first.
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const go = (to: number) => {
    const at = STEPS[to - 1];
    if (!at) return onClose();
    if (location.hash !== '' && location.hash !== '#station') location.hash = 'station';
    // "Kembali" goes away on the first step.
    if (at === 1) next.current?.focus();
    setStep(at);
  };

  return (
    <div className="tour" role="dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}>
      <div aria-live="polite" aria-atomic="true">
        <p className="tour-step">{t('tour.step', { n: step, of: STEPS.length })}</p>
        <h2 id={`${id}-title`}>{t(`tour.${step}.title`)}</h2>
        <p id={`${id}-text`}>{t(`tour.${step}.body`)}</p>
      </div>
      <div className="tour-buttons">
        <button ref={next} type="button" className="btn btn-primary" onClick={() => go(step + 1)}>
          {t(last ? 'tour.done' : 'tour.next')}
        </button>
        {step > 1 ? (
          <button type="button" className="btn" onClick={() => go(step - 1)}>
            {t('tour.back')}
          </button>
        ) : null}
        {last ? null : (
          <button type="button" className="tour-skip" onClick={onClose}>
            {t('tour.skip')}
          </button>
        )}
      </div>
    </div>
  );
}
