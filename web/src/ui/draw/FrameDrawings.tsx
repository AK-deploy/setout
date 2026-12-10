import type { ReactElement } from 'react';
import { HatchPattern, hatchFill, useHatchId } from './Hatch';
import { MEMBER, type MemberFigures, type SectionFigures } from './frame-figures';
import { columnBars, rowBars, type BarDot } from './section';
import './figures.css';

const X0 = 124;
const X1 = 232;
const DX = 256;
const FX = 293;

const dots = (list: readonly BarDot[], k: string): ReactElement[] => list.map((d, i) => <circle key={`${k}${i}`} className="rb" cx={d.cx} cy={d.cy} r={d.r} />);

/** The new project's section: plinth on hatched ground, the floors, the level marks, a broken floor above the roof with its plus, a minus cell on the roof slab, and the strings. The figures and the buttons are not here: `figures.fields` and `figures.buttons` say where they stand. */
export function SectionFiguresDrawing({ figures }: { figures: SectionFigures }) {
  const { width, height, storeys: n, fh, py, gy, top, ghost, levels, slabRow, f2f, plus, minus } = figures;
  const earthId = useHatchId('earth');
  const concId = useHatchId('conc');
  const floorY = (i: number): number => py - i * fh;
  const g: ReactElement[] = [];
  let k = 0;
  const add = (el: ReactElement): void => {
    g.push(el);
    k += 1;
  };
  const key = (): string => `s${k}`;

  add(<path key={key()} className="earth" style={{ fill: hatchFill(earthId) }} d={`M${X0 - 30} ${gy}H${X1 + 30}V${gy + 10}H${X0 - 30}z`} />);
  add(<path key={key()} className="ol" d={`M${X0 - 30} ${gy}H${X1 + 30}`} />);
  add(<rect key={key()} className="stip" style={{ fill: hatchFill(concId) }} x={X0} y={py} width={X1 - X0} height={gy - py} />);
  add(<rect key={key()} className="ol2" x={X0} y={py} width={X1 - X0} height={gy - py} />);
  for (let i = 1; i <= n; i += 1) add(<path key={key()} className="slab" d={`M${X0 - 8} ${floorY(i)}H${X1 + 8}`} />);
  // three columns from the plinth to the roof
  for (const x of [X0 + 8, (X0 + X1) / 2, X1 - 8]) add(<path key={key()} className="colm" d={`M${x - 4} ${py}V${top}M${x + 4} ${py}V${top}`} />);
  // the strings on the right: floor to floor, and the plinth; the slab's thickness hangs on a leader
  const [fb, fa] = f2f;
  add(<path key={key()} className="dl" d={`M${DX} ${fa - 8}V${fb + 8}M${DX} ${py - 8}V${gy + 8}`} />);
  for (const y of [fa, fb, py, gy]) {
    add(<path key={key()} className="dk" d={`M${DX - 5} ${y + 5}l10 -10`} />);
    add(<path key={key()} className="ext" d={`M${X1 + 14} ${y}H${DX - 8}`} />);
  }
  add(<path key={key()} className="ld" d={`M${X1 + 8} ${slabRow}H${FX - 28}`} />);
  add(<circle key={key()} className="ldd" cx={X1 + 8} cy={slabRow} r={3} />);
  // the minus is the square cell of the plan, never one more bubble
  if (minus) {
    add(<rect key={key()} className="mb" x={minus[0] - 12} y={minus[1] - 12} width={24} height={24} />);
    add(<path key={key()} className="gp" d={`M${minus[0] - 6} ${minus[1]}h12`} />);
  }
  if (plus) {
    add(<circle key={key()} className="gb" cx={plus[0]} cy={plus[1]} r={11.5} />);
    add(<path key={key()} className="gp" d={`M${plus[0] - 6} ${plus[1]}h12M${plus[0]} ${plus[1] - 6}v12`} />);
  }
  // the level marks: always drawn; their figures only when both heights are written
  for (let i = 0; i <= n; i += 1) {
    const y = floorY(i);
    add(<path key={key()} className="lm" d={`M14 ${y}h98M26 ${y}l-7 -11h14z`} />);
    if (levels?.[i] !== undefined) {
      add(
        <text key={key()} className="lt" x={40} y={y - 6}>
          {levels[i]}
        </text>,
      );
    }
  }
  // the broken floor above the roof slab, its level already computed: pressing the plus adds a storey
  if (ghost !== undefined) {
    add(<path key={key()} className="gl" d={`M14 ${ghost}h98`} />);
    add(<path key={key()} className="gl" d={`M${X0 - 8} ${ghost}H${X1 + 8}`} />);
    add(<path key={key()} className="gt" d={`M26 ${ghost}l-7 -11h14z`} />);
    if (levels?.[n + 1] !== undefined) {
      add(
        <text key={key()} className="lt" x={40} y={ghost - 6}>
          {levels[n + 1]}
        </text>,
      );
    }
  }

  return (
    <svg className="dwg" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
      <defs>
        <HatchPattern kind="earth" id={earthId} />
        <HatchPattern kind="conc" id={concId} />
      </defs>
      {g}
    </svg>
  );
}

/** A column or a beam as a section: concrete with stipple, ties and bars, and its two strings. The figures are not here: `figures.fields` says where they stand. */
export function MemberDrawing({ figures, bars }: { figures: MemberFigures; bars?: { total: number } | { top: number; bottom: number } }) {
  const { kind, width, height } = figures;
  const concId = useHatchId('conc');
  const beam = kind === 'beam';
  const { w, h, y } = MEMBER;
  const x = beam ? 38 : 10;
  const fl = beam ? 25 : 0;
  const right = beam ? x + w + 34 : x + w;
  const dx = right + (beam ? 12 : 16);
  const dy = y + h + 18;
  const out = beam ? `M4 ${y}H${x + w + 34}V${y + fl}H${x + w}V${y + h}H${x}V${y + fl}H4` : `M${x} ${y}h${w}v${h}h${-w}z`;

  let barDots: BarDot[] = [];
  if (bars && !beam && 'total' in bars) barDots = columnBars(bars.total, 8, 9, 44, 86);
  if (bars && beam && 'top' in bars) barDots = [...rowBars(bars.top, 49, 67, 22, 3.5), ...rowBars(bars.bottom, 49, 67, 82, 3.5)];
  const lead = !beam ? barDots[0] : undefined;

  return (
    <svg className="dwg" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
      <defs>
        <HatchPattern kind="conc" id={concId} />
      </defs>
      <path className="stip" style={{ fill: hatchFill(concId) }} d={beam ? `${out}z` : out} />
      <path className="ol2" d={out} />
      {beam && <path className="brk" d={`M4 ${y - 4}l3 6l-4 6l4 6l-3 7l3 7M${x + w + 34} ${y - 4}l3 6l-4 6l4 6l-3 7l3 7`} />}
      <rect className="tie" x={x + 7} y={y + 7} width={w - 14} height={h - 14} rx={3} />
      {dots(barDots, 'b')}
      {lead && <path className="ld" d={`M${lead.cx} ${lead.cy}V-4`} />}
      <path className="dl" d={`M${x - 8} ${dy}H${x + w + 8}M${dx} ${y - 6}V${y + h + 8}`} />
      <path className="dk" d={`M${x - 5} ${dy + 5}l10 -10M${x + w - 5} ${dy + 5}l10 -10M${dx - 5} ${y + 5}l10 -10M${dx - 5} ${y + h + 5}l10 -10`} />
      <path
        className="ext"
        d={`M${x} ${y + h + 5}V${dy - 6}M${x + w} ${y + h + 5}V${dy - 6}M${right + 5} ${y + h}H${dx - 6}${beam ? '' : `M${right + 5} ${y}H${dx - 6}`}`}
      />
    </svg>
  );
}
