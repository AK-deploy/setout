import { type ReactNode, useEffect, useRef } from 'react';
import { cx } from './cx';

/**
 * The ink band where a person acts: an optional sentence, the screen's own lines, then the buttons. With two
 * buttons and layout 'side' the main (white) one is on the right at the thumb and the outlined one on the left;
 * with 'stack' the main is on top. While it is mounted its height is written to --foot-h on the root element.
 */
export function FootBand(props: { ask?: ReactNode; main: ReactNode; other?: ReactNode; layout?: 'side' | 'stack'; after?: ReactNode; className?: string; children?: ReactNode }) {
  const { ask, main, other, layout = 'side', after, className, children } = props;
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const band = ref.current;
    if (!band) return undefined;
    const root = document.documentElement;
    const sync = () => root.style.setProperty('--foot-h', `${band.offsetHeight}px`);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(band);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--foot-h');
    };
  }, []);

  let buttons: ReactNode = main;
  if (other) buttons = layout === 'stack' ? <div className="foot-stack">{main}{other}</div> : <div className="foot-two">{other}{main}</div>;

  return (
    <footer ref={ref} className={cx('foot', className)}>
      {ask ? <p className="foot-ask">{ask}</p> : null}
      {children}
      {buttons}
      {after ? <p className="foot-after">{after}</p> : null}
    </footer>
  );
}
