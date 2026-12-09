import { useLayoutEffect, useState } from 'react';

/**
 * The height of each picture of the evidence pair, in pixels: `base` when the finding fits above the foot band, and
 * shorter by the overflow (a whole number of pixels) when it does not, never below `min`. A negative overflow is room to
 * spare, which does not make the pictures taller than `base`.
 */
export function pairHeight(overflow: number, base = 150, min = 112): number {
  return Math.max(min, Math.min(base, Math.floor(base - Math.max(0, overflow))));
}

/** The height the pair starts at, and the largest it takes. */
const BASE = 150;

/**
 * The height of the evidence pair that keeps the whole finding on one screen: it starts at 150 and, in a layout effect,
 * is fitted to the room above the foot band. The overflow is the top of the "Sources and record" block (`.more--end`)
 * with the pair taken as 150 px tall, less the room above the foot band (and 5 px). It is measured again on resize, when
 * the fonts are ready and when `deps` change.
 */
export function usePairHeight(deps: readonly unknown[] = []): number {
  const [height, setHeight] = useState(BASE);

  useLayoutEffect(() => {
    let alive = true;
    const measure = (): void => {
      const end = document.querySelector('.more--end');
      const pair = document.querySelector('.pair');
      if (!end || !pair) {
        setHeight(BASE);
        return;
      }
      const foot = document.querySelector('.foot');
      const footHeight = foot ? foot.getBoundingClientRect().height : 0;
      const topAtBase = end.getBoundingClientRect().top + window.scrollY + (BASE - pair.getBoundingClientRect().height);
      const room = window.innerHeight - footHeight - 5;
      setHeight(pairHeight(topAtBase - room));
    };
    measure();
    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(() => {
      if (alive) measure();
    });
    return () => {
      alive = false;
      window.removeEventListener('resize', measure);
    };
  }, [...deps]);

  return height;
}
