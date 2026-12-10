import { useId } from 'react';
import './hatch.css';

export type HatchKind = 'brick' | 'conc' | 'earth' | 'pen' | 'set';

/** One hatch of the design as an SVG pattern. A drawing carries its own, inside its own `<defs>`. */
export function HatchPattern({ kind, id }: { kind: HatchKind; id: string }) {
  switch (kind) {
    case 'brick':
      return (
        <pattern id={id} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
          <rect className="hx-paper" width={6} height={6} />
          <line className="hx-ink" x1={0} y1={0} x2={0} y2={6} />
        </pattern>
      );
    case 'conc':
      return (
        <pattern id={id} patternUnits="userSpaceOnUse" width={20} height={20}>
          <rect className="hx-paper" width={20} height={20} />
          <circle className="hx-dot" cx={3} cy={4} r={1} />
          <circle className="hx-dot" cx={13} cy={8} r={1} />
          <circle className="hx-dot" cx={7} cy={16} r={1} />
          <circle className="hx-dot" cx={17} cy={17} r={1} />
          <path className="hx-ink" d="M14 1.5l3 1-2 2zM2 9.5l3 1-2.5 2z" />
        </pattern>
      );
    case 'earth':
      return (
        <pattern id={id} patternUnits="userSpaceOnUse" width={10} height={10} patternTransform="rotate(45)">
          <line className="hx-ink" x1={0} y1={0} x2={0} y2={10} />
        </pattern>
      );
    case 'pen':
      return (
        <pattern id={id} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
          <line className="hx-pen" x1={0} y1={0} x2={0} y2={6} />
        </pattern>
      );
    case 'set':
      return (
        <pattern id={id} patternUnits="userSpaceOnUse" width={7} height={7} patternTransform="rotate(45)">
          <rect className="hx-paper" width={7} height={7} />
          <line className="hx-ink" x1={0} y1={0} x2={0} y2={7} />
        </pattern>
      );
  }
}

/** The fill that paints with a pattern. Set it as an inline style (`style={{ fill: hatchFill(id) }}`): a class rule would win over the attribute. */
export const hatchFill = (id: string): string => `url(#${id})`;

/** A pattern id that is unique to the drawing that asks for it. */
export function useHatchId(kind: HatchKind): string {
  const raw = useId();
  return `hx-${kind}-${raw.replace(/[^A-Za-z0-9]/g, '')}`;
}
