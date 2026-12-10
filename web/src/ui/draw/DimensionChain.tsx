import { useT } from '../../lib/i18n';
import { chainWords, dimensionChain, type ChainLine } from './chain';
import './draw.css';

export interface DimensionChainProps {
  bays: readonly number[];
  /** The overall figure printed on the sheet: a number, or absent. */
  overall?: number;
  width?: number;
  /** Name the bubbles A, B, C. */
  letters?: boolean;
  /** Two figures this far apart are the same figure. */
  sameWithin?: number;
}

function Line({ l, className }: { l: ChainLine; className: string }) {
  return <line className={className} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />;
}

/** The bays as a chain of dimensions: closed against the overall figure, or open with the gap in red pen. */
export function DimensionChain({ bays, overall, width, letters, sameWithin }: DimensionChainProps) {
  const { t } = useT();
  const g = dimensionChain(bays, overall, { width, letters, sameWithin });
  const words = chainWords(g, t);
  return (
    <svg className="chain" data-state={g.state} width={g.width} height={g.height} viewBox={`0 0 ${g.width} ${g.height}`} role="img" aria-label={words.aria}>
      {g.witnesses.map((l, i) => (
        <Line key={`w${i}`} l={l} className="ch-line" />
      ))}
      {g.bubbles.map((b, i) => (
        <g key={`b${i}`}>
          <circle className="ch-bubble" cx={b.cx} cy={b.cy} r={b.r} />
          <text x={b.cx} y={b.cy + 5.5} textAnchor="middle" fontWeight={600}>
            {b.name}
          </text>
        </g>
      ))}
      {g.ticks.map((l, i) => (
        <Line key={`t${i}`} l={l} className="ch-line" />
      ))}
      <Line l={g.line} className="ch-line" />
      {g.figures.map((f, i) => (
        <text key={`f${i}`} x={f.x} y={f.y} textAnchor="middle">
          {f.text}
        </text>
      ))}
      {g.total ? (
        <>
          <Line l={g.total.line} className="ch-line" />
          {g.total.ticks.map((l, i) => (
            <Line key={`o${i}`} l={l} className="ch-line" />
          ))}
          <text x={g.total.figure.x} y={g.total.figure.y} textAnchor="middle">
            {g.total.figure.text}
          </text>
        </>
      ) : null}
      {g.gap ? (
        <>
          <Line l={g.gap.witness} className="ch-line" />
          <Line l={g.gap.line} className="ch-gap" />
          <text className="gap" x={g.gap.figure.x} y={g.gap.figure.y} textAnchor={g.gap.figure.anchor}>
            {words.gap}
          </text>
        </>
      ) : null}
    </svg>
  );
}
