import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** The height of each of the two pictures of a finding: on a phone the pictures are squares that share the sheet's width (16 px margins, 6 px between them); on a laptop they fill the field's height inside its 24 px margins. Never under 120. */
export function evidenceHeight(hostW: number, hostH: number, wide: boolean): number {
  return Math.max(120, Math.floor(wide ? hostH - 48 : (hostW - 38) / 2));
}

/** The height of each picture as the element of `ref` allows it; 150 until it is measured. */
export function useEvidenceHeight(wide: boolean): { ref: RefObject<HTMLDivElement | null>; height: number } {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(150);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => setHeight(evidenceHeight(el.clientWidth, el.clientHeight, wide));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [wide]);

  return { ref, height };
}
