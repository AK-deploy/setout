// The new project's plan as a drawing: where its lines, bubbles and columns stand, and where each figure is written.
// Pure: no React, no style. PlanDrawing draws it; the new-project page puts its fields and buttons on the slots.
import { gridLetter } from '../../../../shared/types';

export type Names = readonly [en: string, hi: string];

export interface Slot {
  /** what stands here */
  key: string;
  index?: number;
  /** a grid reference, for a column */
  ref?: string;
  /** the middle of the field or button, in per cent of the drawing's box */
  left: number;
  top: number;
  /** a field's whole width in px */
  width?: number;
  name: Names;
}

export interface PlanFigures {
  width: number;
  height: number;
  step2: boolean;
  /** the x of each numbered grid line */
  xs: number[];
  /** the y of each lettered grid line */
  zs: number[];
  /** the y of the top string */
  ys: number;
  /** the y of the top string's figures: above the line */
  fy: number;
  /** the x of the left string */
  lx: number;
  /** the y of the numbered bubbles */
  by: number;
  /** the x of the lettered bubbles */
  lbx: number;
  namesX: string[];
  namesZ: string[];
  plusX?: [number, number];
  minusX?: [number, number];
  plusZ?: [number, number];
  minusZ?: [number, number];
  flags: Readonly<Record<string, string>>;
  fields: Slot[];
  buttons: Slot[];
}

/** One string never has more bays than the frame allows (validateSpec: 1 to 12 each way). */
export const MOST_BAYS = 12;

const r1 = (v: number): number => Math.round(v * 10) / 10;
const known = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** The lines of one string from `from` on: each bay is its millimetres times `scale`, or one equal width when a figure is not written yet. */
function lines(from: number, bays: readonly (number | undefined)[], scaleFor: (mm: readonly number[]) => number, equal: (n: number) => number): number[] {
  const out = [from];
  let at = from;
  if (bays.every(known)) {
    const mm = bays as readonly number[];
    const scale = scaleFor(mm);
    for (const b of mm) {
      at += b * scale;
      out.push(r1(at));
    }
  } else {
    const each = equal(bays.length);
    for (let i = 0; i < bays.length; i += 1) {
      at += each;
      out.push(r1(at));
    }
  }
  return out;
}

export function planFigures(
  baysX: readonly (number | undefined)[],
  baysZ: readonly (number | undefined)[],
  opt: { step2?: boolean; flags?: Readonly<Record<string, string>> } = {},
): PlanFigures {
  if (baysX.length === 0 || baysZ.length === 0) throw new RangeError('A plan needs at least one bay each way.');
  const step2 = opt.step2 === true;
  const flags = opt.flags ?? {};
  const ox = step2 ? 116 : 100;
  const oy = step2 ? 162 : 144;
  const ys = 54;
  const fy = ys - 30;
  const lx = 28;
  const by = 114;
  const lbx = 76;

  const sum = (mm: readonly number[]): number => mm.reduce((p, q) => p + q, 0);
  // along x: the larger of "all the bays fit the width" and "the smallest bay holds its figure"
  const xs = lines(ox, baysX, (mm) => Math.max((step2 ? 186 : 176) / sum(mm), (step2 ? 56 : 55) / Math.min(...mm)), (n) => Math.max(58, (step2 ? 186 : 176) / n));
  // along z: a fixed scale, widened until the smallest bay holds its figure
  const zs = lines(oy, baysZ, (mm) => Math.max(step2 ? 0.022 : 0.016, 56 / Math.min(...mm)), (n) => Math.max(56, 136 / n));
  const xl = xs[xs.length - 1] as number;
  const zl = zs[zs.length - 1] as number;
  const width = Math.max(328, Math.ceil(xl + (step2 ? 26 : 52)));
  const height = Math.ceil(zl + (step2 ? 45 : 64));
  const pc = (x: number, y: number): { left: number; top: number } => ({ left: r1((x / width) * 100), top: r1((y / height) * 100) });

  const namesX = xs.map((_, i) => String(i + 1));
  const namesZ = zs.map((_, i) => gridLetter(i));
  const lastN = namesX[namesX.length - 1] as string;
  const lastL = namesZ[namesZ.length - 1] as string;
  const prevN = namesX[namesX.length - 2] as string;
  const prevL = namesZ[namesZ.length - 2] as string;

  const fields: Slot[] = [];
  const buttons: Slot[] = [];
  baysX.forEach((_, i) => {
    const mid = ((xs[i] as number) + (xs[i + 1] as number)) / 2;
    fields.push({ key: 'baysX', index: i, ...pc(mid, fy), width: 54, name: [`Bay ${i + 1} to ${i + 2}`, `बे ${i + 1} से ${i + 2}`] });
  });
  baysZ.forEach((_, i) => {
    const mid = ((zs[i] as number) + (zs[i + 1] as number)) / 2;
    const a = namesZ[i] as string;
    const b = namesZ[i + 1] as string;
    fields.push({ key: 'baysZ', index: i, ...pc(lx, mid), width: 56, name: [`Bay ${a} to ${b}`, `बे ${a} से ${b}`] });
  });

  const out: PlanFigures = { width, height, step2, xs, zs, ys, fy, lx, by, lbx, namesX, namesZ, flags, fields, buttons };

  if (!step2) {
    if (baysX.length < MOST_BAYS) {
      out.plusX = [r1(xl + 34), ys];
      buttons.push({ key: 'addX', ...pc(out.plusX[0], out.plusX[1]), name: [`Add a bay, grid 1 to ${lastN}`, `बे जोड़ें, ग्रिड 1 से ${lastN}`] });
    }
    if (baysX.length > 1) {
      out.minusX = [r1(xl + 34), ys + 56];
      buttons.push({ key: 'removeX', ...pc(out.minusX[0], out.minusX[1]), name: [`Remove bay ${prevN} to ${lastN}`, `बे हटाएँ, ${prevN} से ${lastN}`] });
    }
    if (baysZ.length < MOST_BAYS) {
      out.plusZ = [lx, r1(zl + 34)];
      buttons.push({ key: 'addZ', ...pc(out.plusZ[0], out.plusZ[1]), name: [`Add a bay, grid A to ${lastL}`, `बे जोड़ें, ग्रिड A से ${lastL}`] });
    }
    if (baysZ.length > 1) {
      out.minusZ = [lx + 56, r1(zl + 34)];
      buttons.push({ key: 'removeZ', ...pc(out.minusZ[0], out.minusZ[1]), name: [`Remove bay ${prevL} to ${lastL}`, `बे हटाएँ, ${prevL} से ${lastL}`] });
    }
  } else {
    zs.forEach((z, zi) => {
      xs.forEach((x, xi) => {
        const ref = `${namesZ[zi]}${xi + 1}`;
        const f = flags[ref];
        buttons.push({
          key: 'column',
          ref,
          ...pc(x, z),
          name: f !== undefined
            ? [`Column ${ref}, QR sheet ${f}, press to remove`, `कॉलम ${ref}, QR शीट ${f}, हटाने के लिए दबाएँ`]
            : [`Column ${ref}, press to place a QR sheet`, `कॉलम ${ref}, QR शीट लगाने के लिए दबाएँ`],
        });
      });
    });
  }
  return out;
}
