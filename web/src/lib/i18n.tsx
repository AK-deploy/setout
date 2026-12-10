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
  /** True once a person has chosen: by `?lang`, by a saved choice, or by `setLang`. False on a phone's first visit. */
  chosen: boolean;
}

const LanguageContext = createContext<Ctx>({ lang: 'en', setLang: () => undefined, t: (en) => en, w: (pair, vars) => say(pair, 'en', vars), chosen: true });

/** The language a person has already chosen: `?lang=hi` or `?lang=en` in the address, else the saved choice; undefined when there is neither. */
export function chosenLanguage(search: string | undefined, saved: unknown): UiLanguage | undefined {
  const asked = new URLSearchParams(search ?? '').get('lang');
  if (asked === 'en' || asked === 'hi') return asked;
  if (saved === 'en' || saved === 'hi') return saved;
  return undefined;
}

/** The language the phone itself speaks: Hindi when its language tag starts with hi, else English. Used to open the page in a language before a choice; never as a choice. */
export function phoneLanguage(tag: string | undefined): UiLanguage {
  return tag?.toLowerCase().startsWith('hi') ? 'hi' : 'en';
}

function chosenNow(): UiLanguage | undefined {
  return chosenLanguage(typeof location !== 'undefined' ? location.search : undefined, recall<UiLanguage>('lang'));
}

/** True when a language was given (tests) or already chosen by the address or a saved choice. */
function wasChosen(initial?: UiLanguage): boolean {
  return Boolean(initial) || chosenNow() !== undefined;
}

/** The language the page opens in: `initial` (tests), then `?lang=hi` or `?lang=en` in the address, then the saved choice, then the browser's language. */
function firstLanguage(initial?: UiLanguage): UiLanguage {
  if (initial) return initial;
  if (typeof location !== 'undefined') {
    const asked = new URLSearchParams(location.search).get('lang');
    if (asked === 'en' || asked === 'hi') remember('lang', asked);
  }
  return chosenNow() ?? phoneLanguage(typeof navigator !== 'undefined' ? navigator.language : undefined);
}

export function LanguageProvider({ children, initial }: { children: ReactNode; initial?: UiLanguage }) {
  const [lang, setLangState] = useState<UiLanguage>(() => firstLanguage(initial));
  const [chosen, setChosen] = useState<boolean>(() => wasChosen(initial));
  const setLang = useCallback((next: UiLanguage) => {
    setLangState(next);
    setChosen(true);
    remember('lang', next);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (en, hi) => (lang === 'hi' ? hi : en), w: (pair, vars) => say(pair, lang, vars), chosen }), [lang, setLang, chosen]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useT() {
  return useContext(LanguageContext);
}
