import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { recall, remember } from './session';

export type UiLanguage = 'en' | 'hi';

interface Ctx {
  lang: UiLanguage;
  setLang: (lang: UiLanguage) => void;
  /** Pick the text for the current language. Both are written at the call site, so neither can go missing. */
  t: (en: string, hi: string) => string;
}

const LanguageContext = createContext<Ctx>({ lang: 'en', setLang: () => undefined, t: (en) => en });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<UiLanguage>(() => {
    const saved = recall<UiLanguage>('lang');
    if (saved === 'en' || saved === 'hi') return saved;
    return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('hi') ? 'hi' : 'en';
  });
  const setLang = useCallback((next: UiLanguage) => {
    setLangState(next);
    remember('lang', next);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (en, hi) => (lang === 'hi' ? hi : en) }), [lang, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useT() {
  return useContext(LanguageContext);
}
