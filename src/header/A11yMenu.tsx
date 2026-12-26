import { PersonStanding } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useAppContext } from '../AppContext';
import { appUrl } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/theme';
import { a11yPanel, WORDS } from './a11y.js';
import { useDismiss } from './Menu';

/** The page of `web` that says what works and what does not. */
const PAGE = { id: '/aksesibilitas/', en: '/en/accessibility/' };

/** Decisions 635 and 785: the panel of all five apps, with "Bacakan", comes from platform/design (a11y.js); here are its button and its place. */
export function A11yMenu() {
  const { lang } = useI18n();
  const { pref } = useTheme();
  const { webUrl } = useAppContext().config;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, button);
  useEffect(
    () =>
      a11yPanel(panel.current!, {
        more: (to) => appUrl(new URL(PAGE[to], webUrl).href, pref, to),
        close: () => {
          close();
          button.current?.focus();
        },
      }),
    [webUrl, pref, close],
  );
  useEffect(() => {
    if (open) panel.current!.focus();
  }, [open]);
  const { title } = WORDS[lang];
  return (
    <div className="a11y-root" ref={root}>
      <button
        ref={button}
        type="button"
        className="header-control a11y-button"
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <PersonStanding size={18} aria-hidden="true" />
        <span className="tip" aria-hidden="true">
          {title}
        </span>
      </button>
      <div ref={panel} tabIndex={-1} className="a11y-menu a11y-panel" role="dialog" id={id} hidden={!open} />
    </div>
  );
}
