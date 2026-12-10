import { useRef, type KeyboardEvent } from 'react';
import { HatchPattern, hatchFill, useHatchId } from './Hatch';
import type { GridLine } from './keyplan';
import { stationPlan, type StationIn } from './stations';
import './stations.css';

export interface StationPlanProps {
  gridX: readonly GridLine[];
  gridZ: readonly GridLine[];
  stations: readonly (StationIn & {
    /** said after the id for a screen reader: 'front, left corner' */
    name: string;
  })[];
  value: string;
  onChange: (id: string) => void;
  /** the group's name: 'Where to stand' */
  label: string;
}

/** Where to stand, chosen on a plan: the block hatched to scale, the stations on one ring, the chosen one's view cone and red sight line. */
export function StationPlan({ gridX, gridZ, stations, value, onChange, label }: StationPlanProps) {
  const hid = useHatchId('set');
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const g = stationPlan(gridX, gridZ, stations);
  const chosen = g.stations.find((s) => s.id === value);
  const tabbable = chosen ? chosen.id : g.stations[0]?.id;
  const d = (n: number): string => String(n);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (step === 0 || stations.length === 0) return;
    e.preventDefault();
    const at = stations.findIndex((s) => s.id === value);
    const next = stations[(at < 0 ? (step > 0 ? 0 : stations.length - 1) : (at + step + stations.length) % stations.length)]!;
    onChange(next.id);
    refs.current.get(next.id)?.focus();
  };

  return (
    <div className="stp" role="radiogroup" aria-label={label} style={{ aspectRatio: `${g.width} / ${g.height}` }} onKeyDown={onKeyDown}>
      <svg viewBox={`0 0 ${g.width} ${g.height}`} aria-hidden="true" focusable="false">
        <defs>
          <HatchPattern kind="set" id={hid} />
        </defs>
        <rect className="blk" x={g.block.x} y={g.block.y} width={g.block.w} height={g.block.h} style={{ fill: hatchFill(hid) }} />
        <ellipse className="ringl" cx={g.ring.cx} cy={g.ring.cy} rx={g.ring.rx} ry={g.ring.ry} />
        {g.lines.map((l, i) => (
          <line key={`l${i}`} className="chain" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
        {g.bubbles.map((b, i) => (
          <g key={`b${i}`}>
            <circle className="bub2" cx={b.cx} cy={b.cy} r={11} />
            <text className="bubt2" x={b.cx} y={b.cy + 1}>
              {b.name}
            </text>
          </g>
        ))}
        {g.cols.map((c, i) => (
          <rect key={`c${i}`} className="kc" x={c.x} y={c.y} width={c.w} height={c.h} />
        ))}
        {chosen && (
          <g className="cone is-on">
            <path className="sight" d={`M${d(chosen.x)} ${d(chosen.y)}L${d(chosen.cone[0][0])} ${d(chosen.cone[0][1])}M${d(chosen.x)} ${d(chosen.y)}L${d(chosen.cone[1][0])} ${d(chosen.cone[1][1])}`} />
            {chosen.aim && (
              <>
                <path className="aim-l" d={`M${d(chosen.x)} ${d(chosen.y)}L${d(chosen.aim[0])} ${d(chosen.aim[1])}`} />
                <circle className="aim-c" cx={chosen.aim[0]} cy={chosen.aim[1]} r={8} />
                <circle className="aim-d" cx={chosen.aim[0]} cy={chosen.aim[1]} r={5} />
              </>
            )}
          </g>
        )}
        {g.stations.map((s) => {
          const on = s.id === value;
          return (
            <g key={s.id} transform={`translate(${s.x} ${s.y})`}>
              <path className={on ? 'stn is-on' : 'stn'} d="M0 -13L13 9H-13z" />
              <circle className={on ? 'std is-on' : 'std'} cy={1.5} r={2.5} />
              <text className="stt" x={s.side * 19} y={1} textAnchor={s.side < 0 ? 'end' : 'start'}>
                {s.id}
              </text>
            </g>
          );
        })}
        <g className="sbar" transform={`translate(${g.bar.x} ${g.bar.y})`}>
          <rect x={0.75} y={2.75} width={g.bar.w - 1.5} height={6.5} />
          <path d={`M0 2h${g.bar.w / 4}v8H0zM${g.bar.w / 2} 2h${g.bar.w / 4}v8H${g.bar.w / 2}z`} />
          <text x={g.bar.w + 8} y={7}>
            5 m
          </text>
        </g>
      </svg>
      {g.stations.map((s, i) => {
        const on = s.id === value;
        return (
          <button
            key={s.id}
            ref={(el) => {
              if (el) refs.current.set(s.id, el);
              else refs.current.delete(s.id);
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={s.id === tabbable ? 0 : -1}
            className="stb"
            style={{ left: `${(s.x / g.width) * 100}%`, top: `${(s.y / g.height) * 100}%` }}
            aria-label={`${s.id}, ${stations[i]!.name}`}
            onClick={() => onChange(s.id)}
          />
        );
      })}
    </div>
  );
}
