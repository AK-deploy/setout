import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import './wait.css';

/** The length a wait is drawn against when the product has not measured one: the design's own figure (tokens.css draws the string over 39333 ms, which is waitTotalMs(30000)). */
export const WAIT_EXPECTED_MS = 30_000;

/** The whole length of the string's animation: 90 % of the string over `expectedMs`, then 7 % more at a quarter of that speed, which takes 28 / 90 of it (39333 for 30 s). */
export function waitTotalMs(expectedMs: number): number {
  return Math.round((expectedMs * 118) / 90);
}

/** The string of a wait: one line with a tick at each end that inks on real time, creeps toward 97 %, and closes in 240 ms when the answer comes. No digit, no word. */
export function WaitString({
  expectedMs = WAIT_EXPECTED_MS,
  done,
  onClosed,
  children,
}: {
  /** the expected length of this wait, ms */
  expectedMs?: number;
  /** the answer is in: the rest of the string inks in 240 ms */
  done?: boolean;
  /** called once, 240 ms after `done`: the string stands whole */
  onClosed?: () => void;
  /** drawn standing on the string (the peg of the plumb bob) */
  children?: ReactNode;
}) {
  const lf = useRef<HTMLElement>(null);
  const closed = useRef(onClosed);
  closed.current = onClosed;

  useEffect(() => {
    const el = lf.current;
    if (!done || !el) return;
    el.style.clipPath = getComputedStyle(el).clipPath;
    el.classList.add('is-closing');
    void el.offsetWidth;
    el.style.clipPath = 'inset(0 0 0 0)';
    const timer = window.setTimeout(() => closed.current?.(), 240);
    return () => window.clearTimeout(timer);
  }, [done]);

  return (
    <div className="prog" aria-hidden="true">
      <div className="ln">
        <b ref={lf} className="lf" style={{ '--t': `${waitTotalMs(expectedMs)}ms` } as CSSProperties} />
        {children}
      </div>
    </div>
  );
}
