import { useT } from '../../lib/i18n';
import { scaleBar, scaleWords, type PictureScale } from './scalebar';
import './draw.css';

export interface ScaleBarProps {
  scale: PictureScale;
  /** The width the picture was judged at, and the width it is drawn at. */
  pictureWidth: number;
  imgW: number;
  /** The width of the frame the bar stands in: the bar takes at most 40% of it. */
  frameW: number;
  /** In the text, not over the picture. */
  flow?: boolean;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** A chequered bar with its length and distance, and, when the check carries the figure, a block the width of the placement error at the same scale. */
export function ScaleBar({ scale, pictureWidth, imgW, frameW, flow }: ScaleBarProps) {
  const { t } = useT();
  const g = scaleBar(scale, pictureWidth, imgW, frameW);
  if (!g) return null;
  const words = scaleWords(g, t);
  const hasError = g.errorPx !== undefined;
  const squares = [0, 2, 4, 6, 8];
  const cls = ['scalebar', flow ? 'scalebar--flow' : '', hasError ? '' : 'scalebar--plain'].filter(Boolean).join(' ');
  return (
    <div className={cls} role="img" aria-label={words.aria} data-avoid>
      <svg width={r1(g.barPx + 2)} height="11" aria-hidden="true">
        <rect x=".75" y=".75" width={r1(g.barPx + 0.5)} height="9.5" className="pu-f-paper pu-ink" strokeWidth="1.5" />
        {squares.map((i) => (
          <rect key={i} x={r1(1 + i * g.stepPx)} y="1" width={r1(g.stepPx)} height="9" className="pu-f-ink" />
        ))}
      </svg>
      {g.errorPx !== undefined ? (
        <svg className="sb-tick" width={r1(g.errorPx)} height="11" aria-hidden="true">
          <rect width={r1(g.errorPx)} height="11" className="pu-f-ink" />
        </svg>
      ) : null}
      <span>{words.len}</span>
      {words.err !== undefined ? <span className="sb-err">{words.err}</span> : null}
    </div>
  );
}
