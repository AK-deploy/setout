import { useId, type CSSProperties } from 'react';
import { designDrawing, type OutlineMark } from './design';
import { hullPoints } from './picture';
import './draw.css';

export interface DesignLinesProps {
  marks: readonly OutlineMark[];
  imgW: number;
  imgH: number;
  /** One list of mark numbers a storey: each list is drawn as one merged outline. Absent: every outline is drawn by itself, far to near, hidden by the nearer solid ones (a floor's room and pads). */
  storeys?: readonly (readonly number[])[];
  /** 'lay': the whole drawing is uncovered from the left in 320 ms (the Drawing switch). 'plot': each storey is drawn in 480 ms, the lowest from 1100 ms and the next 550 ms after it (the start picture, M1). */
  motion?: 'lay' | 'plot';
}

/** The design as visible edges: each outline far to near, masked by every nearer solid element. Drawn inside a PictureFrame's SVG. */
export function DesignLines({ marks, imgW, imgH, storeys, motion }: DesignLinesProps) {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, '');
  if (storeys) return <MergedStoreys uid={uid} marks={marks} imgW={imgW} imgH={imgH} storeys={storeys} {...(motion ? { motion } : {})} />;
  const drawing = designDrawing(marks, imgW, imgH);
  if (!drawing.ok) return null;
  const { layers } = drawing;
  const poly = (i: number): string => `${uid}p${i}`;
  const mask = (i: number): string => `${uid}m${i}`;
  const lines = layers.map((layer, i) => <use key={layer.n} href={`#${poly(i)}`} mask={`url(#${mask(i)})`} />);

  return (
    <g className="pu-design" fill="none" strokeLinejoin="miter" strokeMiterlimit={3}>
      <defs>
        {layers.map((layer, i) => (
          <polygon key={`p${layer.n}`} id={poly(i)} points={layer.points} />
        ))}
        {layers.map((layer, i) => (
          <mask key={`m${layer.n}`} id={mask(i)} maskUnits="userSpaceOnUse" x={0} y={0} width={imgW} height={imgH}>
            <rect width={imgW} height={imgH} fill="white" />
            <g fill="black">
              {layer.hiddenBy.map((j) => (
                <use key={j} href={`#${poly(j)}`} />
              ))}
            </g>
          </mask>
        ))}
      </defs>
      <g className="pu-casing">{lines}</g>
      <g className="pu-core">{lines}</g>
    </g>
  );
}

interface MergedProps {
  uid: string;
  marks: readonly OutlineMark[];
  imgW: number;
  imgH: number;
  storeys: readonly (readonly number[])[];
  motion?: 'lay' | 'plot';
}

/**
 * The merged outline of each storey, with no polygon arithmetic: every member's own outline is stroked at twice the wanted width and one mask a storey hides
 * everything inside any member of that storey. What is left is one line round the union of the members, mitred, with no line inside.
 * The ink casing is drawn for every storey first, then the magenta core for every storey.
 */
function MergedStoreys({ uid, marks, imgW, imgH, storeys, motion }: MergedProps) {
  const lists = storeys.map((list) => list.flatMap((n) => marks.filter((m) => m.n === n)).map((m) => ({ n: m.n, points: hullPoints(m.hull, imgW, imgH) })));
  const lay = motion === 'lay';
  const polygon = (n: number, points: string, i: number) => (
    <polygon
      key={n}
      points={points}
      {...(motion === 'plot' ? { pathLength: 1, className: 'a-draw', style: { '--d': `${1100 + 550 * i}ms`, '--t': '480ms' } as CSSProperties } : {})}
    />
  );
  const pass = (kind: 'case' | 'core', maskKey: 'a' | 'b') =>
    lists.map((list, i) => (
      <g key={`${kind}${i}`} className={`pu-merge-${kind}`} data-storey={i} mask={`url(#${uid}${maskKey}${i})`}>
        {list.map((m) => polygon(m.n, m.points, i))}
      </g>
    ));
  return (
    <g
      className={lay ? 'pu-design dr a-wipe-r' : 'pu-design dr'}
      {...(lay ? { style: { '--d': '0ms', '--t': '320ms' } as CSSProperties } : {})}
    >
      <defs>
        {lists.map((list, i) => (
          <mask key={`a${i}`} id={`${uid}a${i}`} maskUnits="userSpaceOnUse" x={0} y={0} width={imgW} height={imgH}>
            <rect width={imgW} height={imgH} fill="white" />
            {list.map((m) => (
              <polygon key={m.n} points={m.points} fill="black" />
            ))}
          </mask>
        ))}
        {lists.map((list, i) => (
          <mask key={`b${i}`} id={`${uid}b${i}`} maskUnits="userSpaceOnUse" x={0} y={0} width={imgW} height={imgH}>
            <rect width={imgW} height={imgH} fill="white" />
            {list.map((m) => (
              <polygon key={m.n} points={m.points} fill="black" stroke="black" strokeWidth={2.5} strokeLinejoin="miter" strokeMiterlimit={3} />
            ))}
          </mask>
        ))}
      </defs>
      {pass('case', 'a')}
      {pass('core', 'b')}
    </g>
  );
}
