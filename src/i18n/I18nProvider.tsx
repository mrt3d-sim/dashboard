import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import en from './en.json';
import id from './id.json';

export type Lang = 'id' | 'en';
export type MessageKey = keyof typeof id;
export type MessageParams = Record<string, string | number>;

export type Translate = (key: MessageKey, params?: MessageParams) => string;

interface I18nValue {
  lang: Lang;
  setLang(lang: Lang): void;
  t: Translate;
}

const STORAGE_KEY = 'lang';
const catalogs: Record<Lang, Record<MessageKey, string>> = { id, en };

export function readStoredLang(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'id' || v === 'en') return v;
  } catch {
    // Nothing is kept here: public/head.js has put on the page what the address or the cookie says.
    if (document.documentElement.lang === 'en') return 'en';
  }
  return 'id';
}

export function applyLang(lang: Lang): void {
  document.documentElement.lang = lang;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children, initialLang }: { children: ReactNode; initialLang?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => initialLang ?? readStoredLang());

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.sharePref(STORAGE_KEY, next);
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage unavailable
    }
  }, []);

  const t = useCallback(
    (key: MessageKey, params?: MessageParams) =>
      catalogs[lang][key].replace(/\{(\w+)\}/g, (m, name: string) =>
        params && name in params ? String(params[name]) : m,
      ),
    [lang],
  );

  // public/head.js: something else may have been chosen in another tab (decision 588).
  useEffect(() => {
    const follow = () => setLangState(readStoredLang());
    window.addEventListener('prefs', follow);
    return () => window.removeEventListener('prefs', follow);
  }, []);

  useEffect(() => {
    applyLang(lang);
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
