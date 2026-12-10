import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react';
import { cx } from '../kit';
import { BROKEN, CODE_ARM, OPEN_ARM, brokenTickPath, centreOf, cornersOf, openBox, tickPath, type Box4 } from './ticks';
import type { Lock } from './session';
import './cam.css';
import '../draw/camera-marks.css';

export interface CodeTicksHandle {
  /** Put the marks where the code is. Called once per drawn frame; it writes attributes and styles and renders nothing. `box` is the code's box in the view, undefined when the phone does not know it. */
  place(box: Box4 | undefined, size: { width: number; height: number }): void;
}

/** The view's size before the first frame says it. */
const FIRST_VIEW = { width: 360, height: 640 } as const;
/** The corners close for 320 ms, then the dot lands for 240 ms. */
const CLOSING_MS = 560;
const SCALE = { '--k': 1 } as CSSProperties;

const dotOf = (lock: Lock) => {
  if (lock === 'locked') {
    return (
      <g className="cam-dot-in">
        <circle className="rd-case" r={11} />
        <circle className="rd-paper" r={8.5} />
        <circle className="rd-red" r={5.5} />
      </g>
    );
  }
  if (lock === 'held') {
    return (
      <>
        <circle className="rd-case rd-o" r={9} />
        <circle className="rd-paper rd-o" r={9} />
      </>
    );
  }
  return null;
};

/**
 * The marks over the camera picture: four corner ticks and a dot, one unit a CSS pixel.
 * Searching: the ticks stand open at the centre, no dot. Found: the ticks close on the code and the dot lands on it.
 * Held by the sensors: the ticks stay solid, the dot is an open ring. Lost: broken ticks where the code was last seen, no dot.
 */
export function CodeTicks({ ref, lock }: { ref?: Ref<CodeTicksHandle>; lock: Lock }) {
  const svg = useRef<SVGSVGElement>(null);
  const corners = useRef<(SVGGElement | null)[]>([null, null, null, null]);
  const dot = useRef<SVGGElement | null>(null);
  const lockNow = useRef<Lock>(lock);
  lockNow.current = lock;
  /** The latest box the phone gave, and the latest size it drew at. */
  const last = useRef<Box4 | undefined>(undefined);
  const given = useRef<Box4 | undefined>(undefined);
  const size = useRef<{ width: number; height: number } | undefined>(undefined);
  const [closing, setClosing] = useState(false);
  const before = useRef<Lock>(lock);

  const draw = (box: Box4 | undefined, view: { width: number; height: number }) => {
    const root = svg.current;
    if (!root) return;
    const was = size.current;
    if (!was || was.width !== view.width || was.height !== view.height) {
      size.current = { width: view.width, height: view.height };
      root.setAttribute('viewBox', `0 0 ${view.width} ${view.height}`);
    }
    const mode = lockNow.current;
    const open = () => openBox(view.width, view.height);
    let at: Box4;
    if (mode === 'searching') at = open();
    else if (mode === 'lost') at = last.current ?? open();
    else {
      if (box) last.current = box;
      at = box ?? last.current ?? open();
    }
    cornersOf(at).forEach(([x, y], i) => {
      const g = corners.current[i];
      if (g) g.style.transform = `translate(${x}px, ${y}px)`;
    });
    if (dot.current) {
      const [x, y] = centreOf(at);
      dot.current.style.transform = `translate(${x}px, ${y}px)`;
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      place(box, view) {
        given.current = box;
        draw(box, view);
      },
    }),
    [],
  );

  // The marks stand in their places before the first frame, and again when the state changes the parts that are drawn.
  useLayoutEffect(() => {
    const root = svg.current;
    const w = root?.clientWidth ?? 0;
    const h = root?.clientHeight ?? 0;
    const view = size.current ?? (w > 0 && h > 0 ? { width: w, height: h } : FIRST_VIEW);
    draw(given.current, view);
  }, [lock]);

  // The one closing: found after a search or a loss.
  useEffect(() => {
    const from = before.current;
    before.current = lock;
    const quiet = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (lock !== 'locked' || (from !== 'searching' && from !== 'lost') || quiet) {
      setClosing(false);
      return undefined;
    }
    setClosing(true);
    const timer = setTimeout(() => setClosing(false), CLOSING_MS);
    return () => clearTimeout(timer);
  }, [lock]);

  const arm = lock === 'searching' ? OPEN_ARM : CODE_ARM;
  return (
    <svg
      ref={svg}
      className={cx('cam-over', `is-${lock}`, closing && 'is-closing')}
      style={SCALE}
      aria-hidden="true"
      focusable="false"
    >
      <g className="find">
        {[0, 1, 2, 3].map((i) => (
          <g
            key={i}
            className="tkc"
            ref={(el) => {
              corners.current[i] = el;
            }}
          >
            {lock === 'lost' ? (
              <>
                <path className="fc" d={brokenTickPath(i as 0 | 1 | 2 | 3, BROKEN.over)} />
                <path className="fl" d={brokenTickPath(i as 0 | 1 | 2 | 3)} />
              </>
            ) : (
              <>
                <path className="fc" d={tickPath(i as 0 | 1 | 2 | 3, arm)} />
                <path className="fl" d={tickPath(i as 0 | 1 | 2 | 3, arm)} />
              </>
            )}
          </g>
        ))}
      </g>
      {lock === 'locked' || lock === 'held' ? (
        <g className="cam-dot" ref={dot}>
          {dotOf(lock)}
        </g>
      ) : null}
    </svg>
  );
}
