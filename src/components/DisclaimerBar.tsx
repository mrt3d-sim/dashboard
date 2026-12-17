import { Info } from 'lucide-react';
import { useRef } from 'react';
import { useHeightVar } from '../header/heightVar';
import { useI18n } from '../i18n/I18nProvider';

/** NFR-10. `fixed`: the app's bar at the bottom of the viewport (decision 131); its height is `--disc-h`, room the page keeps free. */
export function DisclaimerBar({ fixed = false }: { fixed?: boolean }) {
  const { lang, t } = useI18n();
  const ref = useRef<HTMLElement>(null);
  useHeightVar(ref, fixed ? '--disc-h' : null);
  const body = (
    <>
      <Info size={16} aria-hidden="true" />
      <div>
        {lang === 'id' ? <p lang="id">{t('disclaimer.id')}</p> : null}
        <p lang="en" className={lang === 'id' ? 'disclaimer-sub' : undefined}>
          {t('disclaimer.en')}
        </p>
      </div>
    </>
  );
  return fixed ? (
    <footer ref={ref} className="disclaimer-bar disclaimer-fixed">
      {body}
    </footer>
  ) : (
    <div className="disclaimer-bar">{body}</div>
  );
}
