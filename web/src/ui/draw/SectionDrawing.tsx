import type { CSSProperties, ReactNode } from 'react';
import type { BuildingElement } from '../../../../shared/types';
import { useT } from '../../lib/i18n';
import { HatchPattern, hatchFill, useHatchId } from './Hatch';
import { columnBars, rowBars, sectionFacts, type BarDot } from './section';
import './section.css';

type Motion = 'a-draw' | 'a-wipe-r' | 'a-wipe-u';

interface Mo {
  className: string;
  style?: CSSProperties;
  pathLength?: 1;
}

/** The class, the delay and the length of one motion of the mock; with `animate` off the part is only its class. */
function mo(on: boolean, cls: string, motion: Motion, ms: number, t?: number, fill?: string): Mo {
  const style: Record<string, string> = {};
  if (on) {
    style['--d'] = `calc(var(--b, 0ms) + ${ms}ms)`;
    if (t !== undefined) style['--t'] = `${t}ms`;
  }
  if (fill) style.fill = fill;
  return {
    className: on ? `${cls} ${motion}` : cls,
    style: Object.keys(style).length ? (style as CSSProperties) : undefined,
    pathLength: on && motion === 'a-draw' ? 1 : undefined,
  };
}

function DimH({ on, x0, x1, y, text, at }: { on: boolean; x0: number; x1: number; y: number; text: string; at: number }) {
  return (
    <g className="dm">
      <path {...mo(on, 'dl', 'a-draw', at, 140)} d={`M${x0 - 6} ${y}H${x1 + 6}`} />
      <path {...mo(on, 'dk', 'a-wipe-r', at + 20)} d={`M${x0 - 4} ${y + 4}l8 -8M${x1 - 4} ${y + 4}l8 -8`} />
      <text {...mo(on, 'dt', 'a-wipe-r', at + 40)} x={(x0 + x1) / 2} y={y - 7}>
        {text}
      </text>
    </g>
  );
}

function DimV({ on, x, y0, y1, text, at }: { on: boolean; x: number; y0: number; y1: number; text: string; at: number }) {
  return (
    <g className="dm">
      <path {...mo(on, 'dl', 'a-draw', at, 140)} d={`M${x} ${y0 - 6}V${y1 + 6}`} />
      <path {...mo(on, 'dk', 'a-wipe-r', at + 20)} d={`M${x - 4} ${y0 + 4}l8 -8M${x - 4} ${y1 + 4}l8 -8`} />
      <text {...mo(on, 'dt', 'a-wipe-r', at + 40)} transform={`translate(${x + 9} ${(y0 + y1) / 2}) rotate(-90)`} y={0} dominantBaseline="hanging">
        {text}
      </text>
    </g>
  );
}

function Bar({ on, dot, i }: { on: boolean; dot: BarDot; i: number }) {
  return <circle {...mo(on, 'rb', 'a-wipe-r', 100 + i * 10)} cx={dot.cx} cy={dot.cy} r={dot.r} />;
}

function Bars({ on, dots }: { on: boolean; dots: readonly BarDot[] }) {
  return (
    <>
      {dots.map((dot, i) => (
        <Bar key={i} on={on} dot={dot} i={i} />
      ))}
    </>
  );
}

/** The size of an element as a dimensioned section, the way a schedule draws it: 1:1, so its figures are 16 px as rendered. */
export function SectionDrawing({ element, animate = true }: { element: Pick<BuildingElement, 'kind' | 'props'>; animate?: boolean }) {
  const { t } = useT();
  const concId = useHatchId('conc');
  const brickId = useHatchId('brick');
  const conc = hatchFill(concId);
  const brick = hatchFill(brickId);
  const f = sectionFacts(element);
  const on = animate;
  const a = f.a ?? '';
  const b = f.b ?? '';
  let body: ReactNode = null;
  let usesConc = false;
  let usesBrick = false;

  if (f.form === 'column') {
    usesConc = true;
    const w = 48;
    const h = 94;
    const x = 26;
    const y = 8;
    const dots = f.bars && 'total' in f.bars ? columnBars(f.bars.total, x, y, w, h) : [];
    body = (
      <>
        <rect {...mo(on, 'cut', 'a-draw', 0, 200)} x={x} y={y} width={w} height={h} />
        <rect {...mo(on, 'stip', 'a-wipe-u', 120, 120, conc)} x={x + 2} y={y + 2} width={w - 4} height={h - 4} />
        <rect {...mo(on, 'tie', 'a-draw', 60, 160)} x={x + 8} y={y + 8} width={w - 16} height={h - 16} rx={3} />
        <Bars on={on} dots={dots} />
        <DimH on={on} x0={x} x1={x + w} y={y + h + 28} text={a} at={120} />
        <DimV on={on} x={x + w + 16} y0={y} y1={y + h} text={b} at={140} />
      </>
    );
  } else if (f.form === 'beam' || f.form === 'plinth_beam') {
    usesConc = true;
    // a beam is cast with its slab: a T, the slab as its flange
    const w = 36;
    const h = 82;
    const x = 30;
    const y = 10;
    const fl = f.form === 'beam' ? 22 : 0;
    const fr = x + w + 24;
    const out = fl ? `M2 ${y}H${fr}V${y + fl}H${x + w}V${y + h}H${x}V${y + fl}H2` : `M${x} ${y}h${w}v${h}h${-w}z`;
    const dots =
      f.bars && 'top' in f.bars ? [...rowBars(f.bars.top, x + 11, x + w - 11, y + 11, 3.4), ...rowBars(f.bars.bottom, x + 11, x + w - 11, y + h - 11, 3.4)] : [];
    body = (
      <>
        <path {...mo(on, 'stipp', 'a-wipe-u', 120, 120, conc)} d={fl ? `${out}z` : out} />
        <path {...mo(on, 'cut', 'a-draw', 0, 200)} d={out} />
        {fl ? <path {...mo(on, 'brk', 'a-wipe-r', 140)} d={`M2 ${y - 4}l3 6l-4 6l4 6l-3 8M${fr} ${y - 4}l3 6l-4 6l4 6l-3 8`} /> : null}
        <rect {...mo(on, 'tie', 'a-draw', 60, 160)} x={x + 6} y={y + 6} width={w - 12} height={h - 12} rx={3} />
        <Bars on={on} dots={dots} />
        <DimH on={on} x0={x} x1={x + w} y={y + h + 28} text={a} at={120} />
        <DimV on={on} x={fr + 10} y0={y} y1={y + h} text={b} at={140} />
      </>
    );
  } else if (f.form === 'slab') {
    usesConc = true;
    body = (
      <>
        <rect {...mo(on, 'stip', 'a-wipe-u', 120, 120, conc)} x={4} y={52} width={76} height={22} />
        <path {...mo(on, 'cut', 'a-draw', 0, 200)} d="M4 52h76M4 74h76" />
        <path {...mo(on, 'brk', 'a-wipe-r', 140)} d="M4 48l3 6l-4 6l4 6l-3 8M80 48l3 6l-4 6l4 6l-3 8" />
        <Bars on={on} dots={rowBars(6, 13, 13 + 5 * 11.2, 68, 2.6)} />
        <DimV on={on} x={94} y0={52} y1={74} text={a} at={160} />
      </>
    );
  } else if (f.form === 'wall') {
    usesBrick = true;
    body = (
      <>
        <rect {...mo(on, 'brick', 'a-wipe-u', 120, 120, brick)} x={34} y={8} width={34} height={92} />
        <path {...mo(on, 'cut', 'a-draw', 0, 200)} d="M34 8v92M68 8v92" />
        <path {...mo(on, 'brk', 'a-wipe-r', 140)} d="M30 8l6 3l6 -4l6 4l6 -4l6 4l6 -3M30 100l6 3l6 -4l6 4l6 -4l6 4l6 -3" />
        <DimH on={on} x0={34} x1={68} y={130} text={a} at={140} />
      </>
    );
  } else if (f.form === 'chajja') {
    // a projecting slab out of a wall, in section
    usesConc = true;
    usesBrick = true;
    body = (
      <>
        <rect {...mo(on, 'brick', 'a-wipe-u', 120, 120, brick)} x={8} y={14} width={26} height={100} />
        <path {...mo(on, 'cut', 'a-draw', 0, 200)} d="M34 14v100" />
        <path {...mo(on, 'stipp', 'a-wipe-r', 120, undefined, conc)} d="M34 46H92V54L34 60z" />
        <path {...mo(on, 'cut', 'a-draw', 40, 200)} d="M34 46H92V54L34 60" />
        <Bars on={on} dots={[44, 60, 76].map((cx) => ({ cx, cy: 49, r: 2.4 }))} />
        <DimH on={on} x0={34} x1={92} y={100} text={a} at={140} />
      </>
    );
  } else if (f.form === 'guardrail') {
    usesConc = true;
    body = (
      <>
        <path {...mo(on, 'cut', 'a-draw', 0, 200)} d="M14 22V112M74 22V112M10 112H80" />
        <path {...mo(on, 'cut', 'a-draw', 40, 200)} d="M14 22H74" />
        <path {...mo(on, 'tie', 'a-draw', 80, 160)} d="M14 58H74" />
        <rect {...mo(on, 'stip', 'a-wipe-r', 120, undefined, conc)} x={14} y={98} width={60} height={14} />
        <path {...mo(on, 'cut', 'a-draw', 60, 160)} d="M14 98H74" />
        <DimV on={on} x={90} y0={22} y1={112} text={a} at={140} />
      </>
    );
  } else if (f.form === 'scaffold') {
    body = (
      <>
        <path {...mo(on, 'cut', 'a-draw', 0, 200)} d="M20 8V104M70 8V104M12 104H78" />
        <path {...mo(on, 'cut', 'a-draw', 40, 200)} d="M20 36H70M20 72H70" />
        <path {...mo(on, 'tie', 'a-draw', 80, 200)} d="M20 72L70 36M20 36L70 8" />
        <DimH on={on} x0={20} x1={70} y={130} text={b} at={120} />
        <DimV on={on} x={88} y0={36} y1={72} text={a} at={140} />
      </>
    );
  } else if (f.form === 'starter_bars') {
    usesConc = true;
    body = (
      <>
        <rect {...mo(on, 'stip', 'a-wipe-u', 120, 120, conc)} x={16} y={84} width={54} height={30} />
        <path {...mo(on, 'cut', 'a-draw', 0, 200)} d="M16 84V114H70V84" />
        <path {...mo(on, 'brk', 'a-wipe-r', 140)} d="M12 84l6 -3l6 4l6 -4l6 4l6 -4l6 4l6 -4l6 4l6 -3" />
        <path {...mo(on, 'cut', 'a-draw', 40, 200)} d="M28 100V10M40 100V10M46 100V10M58 100V10" />
        <DimV on={on} x={88} y0={10} y1={84} text={a} at={140} />
      </>
    );
  } else {
    body = (
      <>
        <path {...mo(on, 'cut', 'a-draw', 0, 200)} d="M30 100h64" />
        <path {...mo(on, 'cut', 'a-draw', 40, 200)} d="M40 100V36h44v64" />
      </>
    );
  }

  const defs =
    usesConc || usesBrick ? (
      <defs>
        {usesConc ? <HatchPattern kind="conc" id={concId} /> : null}
        {usesBrick ? <HatchPattern kind="brick" id={brickId} /> : null}
      </defs>
    ) : null;

  return (
    <svg className="sec" viewBox={`0 0 ${f.vw} ${f.vh}`} style={{ '--vw': f.vw, '--vh': f.vh } as CSSProperties} role="img" aria-label={t(f.name[0], f.name[1])}>
      {defs}
      {body}
    </svg>
  );
}
