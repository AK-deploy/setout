import { useId } from 'react';
import { designDrawing, type OutlineMark } from './design';
import './draw.css';

export interface DesignLinesProps {
  marks: readonly OutlineMark[];
  imgW: number;
  imgH: number;
}

/** The design as visible edges: each outline far to near, masked by every nearer solid element. Drawn inside a PictureFrame's SVG. */
export function DesignLines({ marks, imgW, imgH }: DesignLinesProps) {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const drawing = designDrawing(marks, imgW, imgH);
  if (!drawing.ok) return null;
  const { layers } = drawing;
  const poly = (i: number): string => `${uid}p${i}`;
  const mask = (i: number): string => `${uid}m${i}`;
  const lines = layers.map((layer, i) => <use key={layer.n} href={`#${poly(i)}`} mask={`url(#${mask(i)})`} />);

  return (
    <g className="pu-design" fill="none" strokeLinejoin="round">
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
