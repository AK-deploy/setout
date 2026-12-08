import type { CheckRun } from '../../../../shared/api';
import { hullPoints } from './picture';
import { useRunImage } from './useRunImage';
import './draw.css';

export interface RingThumbProps {
  run: CheckRun;
  /** The numbers ringed: nothing else is drawn. */
  need: readonly number[];
  /** The width in pixels; the height keeps the picture's shape. */
  width: number;
  alt: string;
}

/** The small picture of a check: the photograph at the given width with the outline of each number in `need`, ink under paper. No plates. */
export function RingThumb({ run, need, width, alt }: RingThumbProps) {
  const image = useRunImage(run.images.photo);
  const height = Math.round((width * run.height) / run.width);
  const hulls = need.flatMap((n) => run.marks.filter((m) => m.n === n).map((m) => ({ n, points: hullPoints(m.hull, width, height) })));
  return (
    <span className="draw-thumb" style={{ width, height }} {...(image.state === 'loading' ? { 'aria-busy': true } : {})}>
      {image.state === 'ready' ? <img src={image.url} width={width} height={height} alt={alt} /> : null}
      {image.state === 'ready' ? (
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
          {hulls.map((h) => (
            <polygon key={`i${h.n}`} className="pu-ink" points={h.points} fill="none" strokeWidth={5} strokeLinejoin="round" />
          ))}
          {hulls.map((h) => (
            <polygon key={`p${h.n}`} className="pu-paper" points={h.points} fill="none" strokeWidth={2} strokeLinejoin="round" />
          ))}
        </svg>
      ) : null}
    </span>
  );
}
