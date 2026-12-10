import { useMemo } from 'react';
import { floorSheetPrint } from '../../../../shared/place/sheet';
import type { Anchor, Project } from '../../../../shared/types';
import { FLOOR_BAND, floorPoint, floorRect, floorViewBox, qrModules } from './floor';
import { HatchPattern, hatchFill, useHatchId } from './Hatch';
import { useKeepScale } from './keep';
import './floor.css';

export interface FloorSheetParts {
  project: Project;
  anchor: Anchor;
  /** the text of the code: the sheet's link */
  link: string;
  /** 'thumb': no pad ids, for a job's thumbnail */
  form?: 'full' | 'thumb';
  /** the id of the pad drawn in magenta inside ink */
  hot?: string;
  /** a unit standing on the floor: centre and sizes in metres of the model; `away`: it stands where it is not planned, drawn in broken red pen */
  unit?: { x: number; z: number; length: number; width: number; away?: boolean };
  /** the aim mark, in metres of the model */
  aim?: [number, number];
  /** the reference of the sheet where the unit is planned ('P-2 / F4'), with an arrow from the unit; needs `unit` */
  elsewhere?: string;
}

/** The floor sheet as the page prints it, in millimetres of the page, to be put inside any svg. */
export function FloorSheetGroup({ project, anchor, link, form = 'full', hot, unit, aim, elsewhere }: FloorSheetParts) {
  const p = floorSheetPrint(project, anchor);
  const qr = useMemo(() => qrModules(link), [link]);
  const setId = useHatchId('set');
  const usesBand = elsewhere !== undefined && unit !== undefined;
  const box = unit ? floorRect(p, unit.x, unit.z, unit.length, unit.width) : undefined;
  const at = aim ? floorPoint(p, aim[0], aim[1]) : undefined;
  const ux = box ? box.x + box.width - 18 : 0;
  const ub = box ? box.y + box.height : 0;
  return (
    <g className="fs-g">
      {unit && (
        <defs>
          <HatchPattern kind="set" id={setId} />
        </defs>
      )}
      <rect className="fs-paper" x={0} y={0} width={297} height={usesBand ? 210 + FLOOR_BAND - 2 : 210} />
      <rect className="fs-room" x={p.outline.x} y={p.outline.y} width={p.outline.width} height={p.outline.height} />
      {p.gridLines.map((l, i) => (
        <line key={i} className="chain" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
      ))}
      {p.pads.map((pad) => {
        const r = pad.rect;
        const under = pad.id === hot && (unit !== undefined || aim !== undefined);
        return (
          <g key={pad.id} className={pad.id === hot ? 'fs-pad is-hot' : 'fs-pad'} data-pad={pad.id}>
            <rect className="case" x={r.x} y={r.y} width={r.width} height={r.height} />
            <rect className="line" x={r.x} y={r.y} width={r.width} height={r.height} />
            {form !== 'thumb' && (
              <g transform={`translate(${r.x + 4} ${r.y + r.height - (under ? 0 : 4)})`}>
                <g className="fix">
                  <text className="fs-tag" x={0} y={under ? 20 : -2}>
                    {pad.id}
                  </text>
                </g>
              </g>
            )}
          </g>
        );
      })}
      {unit && box && (
        <g className={unit.away ? 'fs-unit is-away' : 'fs-unit'}>
          <rect x={box.x} y={box.y} width={box.width} height={box.height} style={{ fill: hatchFill(setId) }} />
        </g>
      )}
      <g className="fs-code" transform={`translate(${p.code.x} ${p.code.y})`}>
        <rect className="code-bg" width={p.code.width} height={p.code.height} />
        <g transform={`scale(${p.code.width / qr.size})`}>
          <path className="qr" d={qr.d} />
        </g>
      </g>
      {at && (
        <g transform={`translate(${at[0]} ${at[1]})`}>
          <g className="fix aim">
            <circle r={9} />
            <path d="M-14 0H14M0 -14V14" />
          </g>
        </g>
      )}
      {usesBand && box && (
        <>
          <path className="far" d={`M${ux} ${ub + 2}V206`} />
          <g transform={`translate(${ux} 210)`}>
            <g className="fix">
              <path className="fah" d="M-6 -9h12l-6 12z" />
              <rect className="frt" x={-48} y={7} width={96} height={28} />
              <text className="frx" x={0} y={22}>
                {elsewhere}
              </text>
            </g>
          </g>
        </>
      )}
    </g>
  );
}

/** The floor sheet lying flat, as an svg of its own. */
export function FloorSheetDrawing(
  props: FloorSheetParts & {
    /** keep the room for a sheet reference under the page, with or without one */
    band?: boolean;
    /** the name for a screen reader; absent: decoration */
    label?: string;
    className?: string;
  },
) {
  const { band, label, className, ...parts } = props;
  const ref = useKeepScale<SVGSVGElement>();
  const form = parts.form ?? 'full';
  return (
    <svg
      ref={ref}
      className={['fsheet keep', form === 'thumb' && 'thumb', band && 'is-band', className].filter(Boolean).join(' ')}
      viewBox={floorViewBox(band ? (parts.elsewhere && parts.unit ? 'used' : 'kept') : undefined)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true, focusable: false })}
    >
      <FloorSheetGroup {...parts} />
    </svg>
  );
}
