import type { MouseEvent } from 'react';
import { type UiLanguage, useT } from '../../lib/i18n';
import { withQuery } from '../../lib/router';
import { cx } from './cx';

/** The two names, each in its own script. Not passed through t(). */
const LANGUAGES: readonly { code: UiLanguage; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
];

/**
 * The address's own query with only `lang` changed, so a state held in the address (?photo=1, ?n=19, ?step=sheets)
 * survives a change of language. Read when the switch is drawn; the click reads the address again.
 */
function langHref(code: UiLanguage): string {
  const current = typeof location === 'undefined' ? [] : [...new URLSearchParams(location.search)];
  return withQuery('', { ...Object.fromEntries(current), lang: code });
}

export function LangSwitch(props: { className?: string }) {
  const { lang, setLang, t } = useT();
  const pick = (code: UiLanguage) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setLang(code);
    const params = new URLSearchParams(location.search);
    if (params.has('lang')) {
      params.set('lang', code);
      history.replaceState(null, '', `${location.pathname}?${params.toString()}${location.hash}`);
    }
  };
  return (
    <nav className={cx('lang', props.className)} aria-label={t('Language', 'भाषा')}>
      {LANGUAGES.map(({ code, name }) => (
        <a key={code} href={langHref(code)} lang={code} aria-current={lang === code ? 'true' : undefined} onClick={pick(code)}>
          {name}
        </a>
      ))}
    </nav>
  );
}
