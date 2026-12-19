import { DotLottieReact, type DotLottie } from '@lottiefiles/dotlottie-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DisclaimerBar } from '../components/DisclaimerBar';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/theme';
import './wasm';
import { INTRO, OUTRO, REDUCED_MOTION_FRAME, SPLASH_HARD_CAP_MS, SPLASH_REDUCED_MS, SPLASH_SPEED } from './markers';

const SRC = {
  light: `${import.meta.env.BASE_URL}splash-light.lottie`,
  dark: `${import.meta.env.BASE_URL}splash-dark.lottie`,
} as const;
const INTRO_SEGMENT: [number, number] = [INTRO[0], INTRO[1]];
const SKIP_KEYS = new Set(['Escape', 'Enter', ' ']);

export function Splash({ onDone, reducedMotion }: { onDone(): void; reducedMotion: boolean }) {
  const { t } = useI18n();
  const { resolved } = useTheme();
  const [player, setPlayer] = useState<DotLottie | null>(null);
  const onDoneRef = useRef(onDone);
  const finished = useRef(false);
  const phase = useRef<'intro' | 'outro'>('intro');
  const ready = useRef(false);

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onDoneRef.current();
  }, []);

  const playOutro = useCallback(
    (p: DotLottie) => {
      phase.current = 'outro';
      p.setSegment(OUTRO[0], OUTRO[1]);
      // Without the seek the player freezes on frame 120, or jumps to 135, instead of playing the segment.
      p.setFrame(OUTRO[0]);
      p.play();
    },
    [],
  );

  useEffect(() => {
    const id = setTimeout(finish, reducedMotion ? SPLASH_REDUCED_MS : SPLASH_HARD_CAP_MS);
    return () => clearTimeout(id);
  }, [finish, reducedMotion]);

  useEffect(() => {
    if (!player) return;
    const onLoad = () => {
      ready.current = true;
      if (reducedMotion) player.setFrame(REDUCED_MOTION_FRAME);
    };
    const onComplete = () => {
      if (reducedMotion) return;
      if (phase.current === 'intro') playOutro(player);
      else finish();
    };
    player.addEventListener('load', onLoad);
    player.addEventListener('complete', onComplete);
    if (player.isLoaded) onLoad();
    return () => {
      player.removeEventListener('load', onLoad);
      player.removeEventListener('complete', onComplete);
      ready.current = false;
    };
  }, [player, reducedMotion, playOutro, finish]);

  const skip = useCallback(() => {
    if (reducedMotion || !player || !ready.current) {
      finish();
      return;
    }
    if (phase.current === 'intro') playOutro(player);
  }, [reducedMotion, player, playOutro, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (SKIP_KEYS.has(e.key)) {
        e.preventDefault();
        skip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [skip]);

  return (
    <div className="splash" role="region" aria-label={t('splash.loading')} aria-busy="true" onClick={skip}>
      <div className="splash-stage">
        <div className="splash-player" aria-hidden="true">
          <DotLottieReact
            src={SRC[resolved]}
            autoplay={!reducedMotion}
            loop={false}
            speed={SPLASH_SPEED}
            segment={reducedMotion ? undefined : INTRO_SEGMENT}
            dotLottieRefCallback={setPlayer}
          />
        </div>
      </div>
      <button type="button" className="splash-skip" onClick={skip}>
        {t('splash.skip')}
      </button>
      <div className="splash-disclaimer">
        <DisclaimerBar />
      </div>
    </div>
  );
}
