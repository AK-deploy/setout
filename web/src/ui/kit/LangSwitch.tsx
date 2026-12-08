import type { MouseEvent } from 'react';
import { type UiLanguage, useT } from '../../lib/i18n';
import { cx } from './cx';

/** The two names, each in its own script. Not passed through t(). */
const LANGUAGES: readonly { code: UiLanguage; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
];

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
        <a key={code} href={`?lang=${code}`} lang={code} aria-current={lang === code ? 'true' : undefined} onClick={pick(code)}>
          {name}
        </a>
      ))}
    </nav>
  );
}
