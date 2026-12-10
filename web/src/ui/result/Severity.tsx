import './marks.css';
import { useLayoutEffect, useRef, useState } from 'react';
import { useT } from '../../lib/i18n';
import { SEVERITY_WORD } from '../status-words';
import { severityWord } from './sheet-words';
import { cloudPath } from './cloud';

/** A finding's severity as a red-pen mark on one word: a revision cloud (high), a double underline (medium), a single underline (low). Never a colour alone, never a number. */
export function Severity({ level }: { level: 'high' | 'medium' | 'low' }) {
  const { t } = useT();
  const [box, setBox] = useState({ w: 66, h: 36 });
  const ref = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    if (level !== 'high') return;
    const p = ref.current;
    if (!p) return;
    let alive = true;
    const measure = () => {
      if (!alive || p.clientWidth < 16) return;
      const w = p.clientWidth;
      const h = p.clientHeight;
      setBox((b) => (b.w === w && b.h === h ? b : { w, h }));
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    watch?.observe(p);
    void document.fonts?.ready.then(measure);
    return () => {
      alive = false;
      watch?.disconnect();
    };
  }, [level]);

  return (
    <p ref={ref} className={`sev sev--${level === 'high' ? 'high' : level === 'medium' ? 'med' : 'low'}`}>
      {level === 'high' ? (
        <svg className="cl" viewBox={`0 0 ${box.w} ${box.h}`} aria-hidden="true" focusable="false">
          <path d={cloudPath(box.w, box.h)} />
        </svg>
      ) : null}
      <span className="t-title">{t(...SEVERITY_WORD[level])}</span> <span className="sr">{severityWord(t)}</span>
    </p>
  );
}
