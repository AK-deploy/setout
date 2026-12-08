import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { recall, remember } from './session';
import { say, type Pair, type Vars } from '../../../shared/words';

export type UiLanguage = 'en' | 'hi';

interface Ctx {
  lang: UiLanguage;
  setLang: (lang: UiLanguage) => void;
  /** Pick the text for the current language. Both are written at the call site, so neither can go missing. */
  t: (en: string, hi: string) => string;
  /** Say an entry of the fixed vocabulary (shared/words.ts) in the current language, filling its {names}. */
  w: (pair: Pair, vars?: Vars) => string;
}

const LanguageContext = createContext<Ctx>({ lang: 'en', setLang: () => undefined, t: (en) => en, w: (pair, vars) => say(pair, 'en', vars) });

/** The language the page opens in: `initial` (tests), then `?lang=hi` or `?lang=en` in the address, then the saved choice, then the browser's language. */
function firstLanguage(initial?: UiLanguage): UiLanguage {
  if (initial) return initial;
  if (typeof location !== 'undefined') {
    const asked = new URLSearchParams(location.search).get('lang');
    if (asked === 'en' || asked === 'hi') {
      remember('lang', asked);
      return asked;
    }
  }
  const saved = recall<UiLanguage>('lang');
  if (saved === 'en' || saved === 'hi') return saved;
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('hi') ? 'hi' : 'en';
}

export function LanguageProvider({ children, initial }: { children: ReactNode; initial?: UiLanguage }) {
  const [lang, setLangState] = useState<UiLanguage>(() => firstLanguage(initial));
  const setLang = useCallback((next: UiLanguage) => {
    setLangState(next);
    remember('lang', next);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (en, hi) => (lang === 'hi' ? hi : en), w: (pair, vars) => say(pair, lang, vars) }), [lang, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useT() {
  return useContext(LanguageContext);
}
