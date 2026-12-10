import type { ReactElement } from 'react';
import type { PlanFigures } from './plan-figures';
import './figures.css';

const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The plan's two dimension strings, chain lines, bubbles and columns. The figures and the buttons are not here: `figures.fields` and `figures.buttons` say where they stand. */
export function PlanDrawing({ figures }: { figures: PlanFigures }) {
  const { width, height, step2, xs, zs, ys, lx, by, lbx, namesX, namesZ, flags } = figures;
  const xl = xs[xs.length - 1] as number;
  const zl = zs[zs.length - 1] as number;
  const parts: ReactElement[] = [];
  let k = 0;
  const add = (el: ReactElement): void => {
    parts.push(el);
    k += 1;
  };
  const key = (): string => `p${k}`;

  // the two dimension strings; the top one is one whole run
  add(<path key={key()} className="dl" d={`M${xs[0]! - 8} ${ys}H${xl + 8}M${lx} ${zs[0]! - 8}V${zl + 8}`} />);
  for (const x of xs) {
    add(<path key={key()} className="dk" d={`M${x - 5} ${ys + 5}l10 -10`} />);
    add(<path key={key()} className="ext" d={`M${x} ${ys + 10}V${by - 12}`} />);
  }
  for (const z of zs) {
    add(<path key={key()} className="dk" d={`M${lx - 5} ${z + 5}l10 -10`} />);
    add(<path key={key()} className="ext" d={`M${lx + 8} ${z}H${lbx - 12}`} />);
  }
  // the grid: chain lines and bubbles; only the grid carries numerals
  xs.forEach((x, i) => {
    add(<path key={key()} className="chain" d={`M${x} ${by + 12}V${zl + 14}`} />);
    add(<circle key={key()} className="bb" cx={x} cy={by} r={11.5} />);
    add(
      <text key={key()} className="bt" x={x} y={by + 1}>
        {namesX[i]}
      </text>,
    );
  });
  zs.forEach((z, i) => {
    add(<path key={key()} className="chain" d={`M${lbx + 12} ${z}H${xl + 14}`} />);
    add(<circle key={key()} className="bb" cx={lbx} cy={z} r={11.5} />);
    add(
      <text key={key()} className="bt" x={lbx} y={z + 1}>
        {namesZ[i]}
      </text>,
    );
  });
  // the steppers: a broken bay ending in a plus bubble; beside it a minus that is a square cell, never one more bubble
  const plus = (x: number, y: number): void => {
    add(<circle key={key()} className="gb" cx={x} cy={y} r={11.5} />);
    add(<path key={key()} className="gp" d={`M${x - 6} ${y}h12M${x} ${y - 6}v12`} />);
  };
  const minus = (x: number, y: number): void => {
    add(<rect key={key()} className="mb" x={x - 12} y={y - 12} width={24} height={24} />);
    add(<path key={key()} className="gp" d={`M${x - 6} ${y}h12`} />);
  };
  if (!step2) {
    if (figures.plusX) {
      const [gx, gy] = figures.plusX;
      add(<path key={key()} className="gl" d={`M${xl + 8} ${ys}H${r1(gx - 12)}`} />);
      plus(gx, gy);
    }
    if (figures.plusZ) {
      const [gx, gz] = figures.plusZ;
      add(<path key={key()} className="gl" d={`M${lx} ${zl + 8}V${r1(gz - 12)}`} />);
      plus(gx, gz);
    }
    if (figures.minusX) minus(figures.minusX[0], figures.minusX[1]);
    if (figures.minusZ) minus(figures.minusZ[0], figures.minusZ[1]);
  }
  // the columns; in step two each is a 48 px square that carries the name of the sheet standing there
  zs.forEach((z, zi) => {
    xs.forEach((x, xi) => {
      const ref = `${namesZ[zi]}${xi + 1}`;
      const f = flags[ref];
      if (step2) {
        add(<rect key={key()} className={`col big${f !== undefined ? ' is-on' : ''}`} x={x - 24} y={z - 24} width={48} height={48} />);
        if (f !== undefined) {
          add(
            <text key={key()} className="ct" x={x} y={z + 1}>
              {f}
            </text>,
          );
        }
      } else {
        add(<rect key={key()} className="col" x={r1(x - 5.5)} y={r1(z - 7)} width={11} height={14} />);
      }
    });
  });

  return (
    <svg className="dwg" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
      {parts}
    </svg>
  );
}
