import { useLayoutEffect, useMemo, type CSSProperties } from 'react';
import type { UnitCheck } from '../../../../shared/unit/types';
import { useT } from '../../lib/i18n';
import { useRunImage } from '../draw';
import { Notice, useK } from '../kit';
import { kOf } from '../kit/useK';
import './answer.css';

type Box = [number, number, number, number];

/** Where the marks stand in the photograph's own pixels. The sheet is drawn round the aim as the mock draws it round the unit: 55 % of the picture's width, its height 0.534 of that, the aim 26 % from its left and 53 % from its top; it is moved inside the picture when it would leave it by more than 2 %. */
export function widenGeometry(
  width: number,
  height: number,
  aim: readonly [number, number],
): { sheet: Box; code: Box; from: Box; to: Box; arm: number } {
  const ax = aim[0] * width;
  const ay = aim[1] * height;
  const sw = 0.55 * width;
  const sh = 0.534 * sw;
  const left = Math.min(Math.max(ax - 0.26 * sw, 0.02 * width), 0.98 * width - sw);
  const top = Math.min(Math.max(ay - 0.53 * sh, 0.02 * height), 0.98 * height - sh);
  const sheet: Box = [Math.round(left), Math.round(top), Math.round(left + sw), Math.round(top + sh)];

  const side = Math.round(0.148 * sw);
  const codeRight = Math.round(left + sw - 0.023 * sw);
  const codeBottom = Math.round(top + sh - 0.085 * sh);
  const code: Box = [codeRight - side, codeBottom - side, codeRight, codeBottom];

  const grow = Math.round(0.0375 * width);
  const to: Box = [sheet[0] - grow, sheet[1] - grow, sheet[2] + grow, sheet[3] + grow];

  const fw = Math.round(0.2375 * width);
  const fh = Math.round(0.2167 * height);
  const fl = Math.round(ax - fw / 2);
  const ft = Math.round(ay - fh / 2);
  const from: Box = [fl, ft, fl + fw, ft + fh];

  return { sheet, code, from, to, arm: Math.round(0.045 * width) };
}

/** 'slice' (the photograph fills the field, its top edge on the head's rule, the sides cut equally) when the widened viewfinder still stands in what is left of the picture; otherwise the whole picture ('meet'), still from the top. */
export function widenFit(width: number, height: number, to: Box, box: { width: number; height: number }, pad = 0): 'slice' | 'meet' {
  if (!(box.width > 0) || !(box.height > 0)) return 'meet';
  const s = Math.max(box.width / width, box.height / height);
  const seenW = box.width / s;
  const seenH = box.height / s;
  const left = (width - seenW) / 2;
  return to[0] - pad >= left && to[2] + pad <= left + seenW && to[1] - pad >= 0 && to[3] + pad <= seenH ? 'slice' : 'meet';
}

const rect = ([l, t, r, b]: Box): string => `M${l} ${t}H${r}V${b}H${l}Z`;

/** The three finder marks of a QR code, inside the code's square. */
function eyesOf([l, t, r, b]: Box): string {
  const side = r - l;
  const e = Math.round(0.28 * side);
  const inset = Math.round(0.115 * side);
  return (
    rect([l + inset, t + inset, l + inset + e, t + inset + e]) +
    rect([r - inset - e, t + inset, r - inset, t + inset + e]) +
    rect([l + inset, b - inset - e, l + inset + e, b - inset])
  );
}

const CORNERS: ReadonlyArray<readonly [0 | 2, 1 | 3, 1 | -1, 1 | -1]> = [
  [0, 1, 1, 1],
  [2, 1, -1, 1],
  [2, 3, -1, -1],
  [0, 3, 1, -1],
];

/**
 * The photograph with the missing sheet in broken line and one viewfinder that widens from the unit
 * to unit and sheet. Used only when no sheet is in view; where the sheet lies the product does not
 * know, and the broken line says so. No words on the photograph.
 */
export function WidenFrame({ check }: { check: Pick<UnitCheck, 'images' | 'width' | 'height' | 'aim'> }) {
  const { t } = useT();
  const image = useRunImage(check.images.photo);
  const g = useMemo(() => widenGeometry(check.width, check.height, check.aim), [check.width, check.height, check.aim]);
  const ref = useK<SVGSVGElement>();
  const eyes = eyesOf(g.code);
  const { width, height } = check;
  const to = g.to;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = (): void => {
      const box = el.getBoundingClientRect();
      const mode = widenFit(width, height, to, box, 6 * (kOf({ width, height }, box, true) ?? 1));
      el.setAttribute('preserveAspectRatio', `xMidYMin ${mode}`);
      // the whole picture: its frame is the picture's own shape, so no bare board stands under it; a cut picture fills the field
      const frame = el.parentElement;
      if (frame) frame.style.aspectRatio = mode === 'meet' ? `${width} / ${height}` : '';
      const k = kOf({ width, height }, box, mode === 'slice');
      if (typeof k === 'number') el.style.setProperty('--k', String(k));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, width, height, to]);

  return (
    <div className="u-photo-wrap">
      <div className="u-photo pic">
        <svg
          ref={ref}
          className="over keep"
          viewBox={`0 0 ${check.width} ${check.height}`}
          preserveAspectRatio="xMidYMin meet"
          role="img"
          aria-label={t(
            'No floor sheet is in this photo. Step back until the unit and the sheet are both in the frame.',
            'इस फ़ोटो में फ़्लोर शीट नहीं है। पीछे हटें, ताकि यूनिट और शीट दोनों फ़्रेम में आएँ।',
          )}
        >
          {image.state === 'ready' ? <image href={image.url} width={check.width} height={check.height} /> : null}
          <g className="gsh">
            <path className="gc" d={rect(g.sheet)} />
            <path className="gs" d={rect(g.sheet)} />
          </g>
          <g className="gq">
            <path className="gc" d={rect(g.code) + eyes} />
            <path className="gs" d={rect(g.code)} />
            <path className="gs gsf" d={eyes} />
          </g>
          <g className="vf2 a-appear" style={{ '--d': '300ms' } as CSSProperties}>
            {CORNERS.map(([ix, iy, sx, sy]) => {
              const x = g.to[ix];
              const y = g.to[iy];
              const fx = g.from[ix] - x;
              const fy = g.from[iy] - y;
              const d = `M${x} ${y + sy * g.arm}V${y}H${x + sx * g.arm}`;
              return (
                <g key={`${ix}${iy}`} className="vfc" style={{ '--fx': `${fx}px`, '--fy': `${fy}px` } as CSSProperties}>
                  <path className="fc" d={d} />
                  <path className="fl" d={d} />
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      {image.state === 'failed' ? <Notice alert>{image.message}</Notice> : null}
    </div>
  );
}
