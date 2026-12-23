import { PersonStanding } from 'lucide-react';
import { useCallback, useId, useRef, useState } from 'react';
import { setA11y, useA11y, type A11yKey } from '../a11y/a11y';
import { useAppContext } from '../AppContext';
import { PillRadioGroup } from '../components/PillRadioGroup';
import { appUrl } from '../config';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/theme';
import { useDismiss } from './Menu';

/** The value that switches each one on; `asks`: the setting of the device that does the same. */
const SWITCHES: { key: Exclude<A11yKey, 'text'>; on: string; asks?: string }[] = [
  { key: 'contrast', on: 'more', asks: '(prefers-contrast: more)' },
  { key: 'motion', on: 'less', asks: '(prefers-reduced-motion: reduce)' },
  { key: 'links', on: 'underline' },
  { key: 'focus', on: 'strong' },
  { key: 'view', on: 'text' },
];
const SIZES = ['', 'large', 'larger'] as const;
/** The page of `web` that says what works and what does not. */
const PAGE = { id: '/aksesibilitas/', en: '/en/accessibility/' } as const;

const focusOnOpen = (el: HTMLElement | null) => el?.focus();

function Switch({ name, on, asks = '' }: { name: Exclude<A11yKey, 'text'>; on: string; asks?: string | undefined }) {
  const { t } = useI18n();
  const checked = useA11y(name) === on;
  const id = useId();
  const bySystem = asks !== '' && matchMedia(asks).matches;
  const hint = bySystem ? t('a11y.system') : name === 'view' ? t('a11y.view.hint') : null;
  return (
    <>
      <button
        type="button"
        role="switch"
        className="switch"
        aria-checked={checked}
        aria-disabled={bySystem || undefined}
        aria-describedby={hint ? id : undefined}
        onClick={() => {
          if (!bySystem) setA11y({ [name]: checked ? '' : on });
        }}
      >
        {t(`a11y.${name}`)}
        <span className="switch-track" aria-hidden="true" />
      </button>
      {hint ? (
        <p id={id} className="switch-hint">
          {hint}
        </p>
      ) : null}
    </>
  );
}

/** Decision 635: the choices that hold in web, viewer and dashboard, behind one button. */
export function A11yMenu() {
  const { t, lang } = useI18n();
  const { pref } = useTheme();
  const { webUrl } = useAppContext().config;
  const size = useA11y('text');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, button);
  return (
    <div className="menu-root" ref={root}>
      <button
        ref={button}
        type="button"
        className="header-control a11y-button"
        aria-label={t('a11y.title')}
        title={t('a11y.title')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <PersonStanding size={18} aria-hidden="true" />
        <span className="tool-label" aria-hidden="true">
          {t('a11y.title')}
        </span>
      </button>
      {open ? (
        <div ref={focusOnOpen} tabIndex={-1} className="menu help a11y" role="dialog" id={id} aria-labelledby={`${id}-title`}>
          <h2 id={`${id}-title`} className="popover-title">
            {t('a11y.title')}
          </h2>
          <span className="control-subhead">{t('a11y.text')}</span>
          <PillRadioGroup
            labelKey="a11y.text"
            options={SIZES.map((value) => ({ value, label: t(`a11y.text.${value || 'normal'}`) }))}
            value={SIZES.find((s) => s === size)}
            onChange={(text) => setA11y({ text })}
          />
          {SWITCHES.map(({ key, on, asks }) => (
            <Switch key={key} name={key} on={on} asks={asks} />
          ))}
          <div className="a11y-end">
            <button type="button" className="btn" onClick={() => setA11y({ text: '', contrast: '', motion: '', links: '', focus: '', view: '' })}>
              {t('a11y.reset')}
            </button>
            <a href={appUrl(new URL(PAGE[lang], webUrl).href, pref, lang)}>{t('a11y.page')}</a>
          </div>
          <p className="switch-hint">{t('a11y.shared')}</p>
        </div>
      ) : null}
    </div>
  );
}
