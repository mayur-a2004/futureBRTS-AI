import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isLang, Lang, LANGS, STRINGS, StringKey } from './strings';

// ── The language of the interface of the BRTS ─────────────────────────────────
// A small framework, no extra package. `t('portal.attendance')` returns the string in the chosen
// language; a key the language does not have yet falls back to English, so the screen still reads
// properly.
//
// The language is kept in this browser. It follows the person on this device; the account of the
// BRTS keeps no language field yet, so it is not sent to the server.

const STORAGE_KEY = 'fbrts_lang';

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** The text of a key in the chosen language. */
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
  /** The language of the browser's speech recognition, so the mic speaks the same language. */
  speechLang: 'en-IN' | 'hi-IN' | 'gu-IN';
  langs: typeof LANGS;
}

const I18nContext = createContext<I18nValue | null>(null);

const readStored = (): Lang => {
  if (typeof window === 'undefined') return 'en';
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return isLang(v) ? v : 'en';
  } catch {
    return 'en';
  }
};

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(readStored);

  const setLang = useCallback((next: Lang) => {
    if (!isLang(next)) return;
    setLangState(next);
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* private mode */ }
    try { document.documentElement.lang = next; } catch { /* no document */ }
  }, []);

  useEffect(() => {
    try { document.documentElement.lang = lang; } catch { /* no document */ }
  }, [lang]);

  const t = useCallback((key: StringKey, vars?: Record<string, string | number>) => {
    const table = STRINGS[lang] as unknown as Record<string, string>;
    let text = table[key] ?? (STRINGS.en as unknown as Record<string, string>)[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v));
    }
    return text;
  }, [lang]);

  const value = useMemo<I18nValue>(() => ({
    lang,
    setLang,
    t,
    speechLang: lang === 'gu' ? 'gu-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN',
    langs: LANGS,
  }), [lang, setLang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

/** The language of the screen and the text of a key. */
export const useI18n = (): I18nValue => {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // outside the provider the English text is used, so a screen still works
    return {
      lang: 'en',
      setLang: () => {},
      t: (key: StringKey) => (STRINGS.en as unknown as Record<string, string>)[key] ?? key,
      speechLang: 'en-IN',
      langs: LANGS,
    };
  }
  return ctx;
};

export { LANGS, isLang };
export type { Lang, StringKey };
