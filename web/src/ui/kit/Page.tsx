import { type ReactNode, useEffect, useSyncExternalStore } from 'react';
import { BRAND } from '../../../../shared/brand';
import { useT } from '../../lib/i18n';
import { cx } from './cx';

export type Frame = 'phone' | 'wide';

const WIDE = '(min-width: 1024px)';

function subscribeFrame(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** 'wide' from 1024 px, else 'phone'. The server and the first paint of a test say 'phone'. */
export function useFrame(): Frame {
  return useSyncExternalStore(
    subscribeFrame,
    () => (window.matchMedia(WIDE).matches ? 'wide' : 'phone'),
    () => 'phone',
  );
}

/** The tab title: a closing full stop of the page's title goes, so no mark stands twice before the name. */
export function pageTitle(title: string | undefined, name: string): string {
  if (!title) return name;
  return `${title.replace(/[.\u0964]$/, '')}, ${name}`;
}

/** The tab title: the name is always followed by the job (settled point 16). */
export function usePageTitle(title?: string): void {
  const { lang } = useT();
  useEffect(() => {
    document.title = pageTitle(title, `${BRAND.name}: ${BRAND.line[lang]}`);
  }, [title, lang]);
}

/** One phone column: header, the main landmark, and the foot band where a person acts. */
export function PhonePage(props: { title?: string; header: ReactNode; foot?: ReactNode; className?: string; mainClassName?: string; children: ReactNode }) {
  const { title, header, foot, className, mainClassName, children } = props;
  usePageTitle(title);
  return (
    <div className={cx('phone', className)}>
      {header}
      <main id="main" tabIndex={-1} className={mainClassName}>
        {children}
      </main>
      {foot}
    </div>
  );
}

/**
 * The wide frame: the picture on the left, the list and the finding on the right. `mainIn` says which pane holds
 * the main landmark: the right column by default, or with 'pic' the left pane (the wide list of checks, whose table
 * is on the left).
 */
export function WidePage(props: { title?: string; pic: ReactNode; act?: ReactNode; className?: string; mainIn?: 'side' | 'pic'; children: ReactNode }) {
  const { title, pic, act, className, mainIn = 'side', children } = props;
  usePageTitle(title);
  const side = (
    <>
      {children}
      {act ? <div className="wide-act">{act}</div> : null}
    </>
  );
  if (mainIn === 'pic') {
    return (
      <div className={cx('wide', className)}>
        <div className="wide-pic">
          <main id="main" tabIndex={-1}>
            {pic}
          </main>
        </div>
        <div className="wide-side">{side}</div>
      </div>
    );
  }
  return (
    <div className={cx('wide', className)}>
      <div className="wide-pic">{pic}</div>
      <main id="main" tabIndex={-1} className="wide-side">
        {side}
      </main>
    </div>
  );
}
