import { useEffect } from 'react';
import { BRAND } from '../../../../shared/brand';
import { useT } from '../../lib/i18n';

/** The tab title: a closing full stop of the page's title goes, so no mark stands twice before the name. */
export function pageTitle(title: string | undefined, name: string): string {
  if (!title) return name;
  return `${title.replace(/[.।]$/, '')}, ${name}`;
}

/** The tab title: the name is always followed by the job (settled point 16). The frame of a screen is Sheet. */
export function usePageTitle(title?: string): void {
  const { lang } = useT();
  useEffect(() => {
    document.title = pageTitle(title, `${BRAND.name}: ${BRAND.line[lang]}`);
  }, [title, lang]);
}
