// The new project's section and its two member details as drawings: where their lines stand, and where each figure is written.
// Pure: no React, no style. FrameDrawings draws them; the new-project page puts its fields and buttons on the slots.
import type { Names, Slot } from './plan-figures';

/** One level written the one way of the design: `+6.450`, `-0.150`. */
export function level(m: number): string {
  return (m < 0 ? '-' : '+') + Math.abs(m).toFixed(3);
}

export interface SectionFigures {
  width: number;
  height: number;
  storeys: number;
  /** the height of one storey on the drawing */
  fh: number;
  /** the y of the plinth's top (the first floor line) */
  py: number;
  /** the y of the ground */
  gy: number;
  /** the y of the roof slab */
  top: number;
  /** the y of the broken floor above the roof; absent when no storey can be added */
  ghost?: number;
  /** the level lettered at each floor line from the plinth up, and at the broken floor; absent when the heights are not written yet */
  levels?: string[];
  /** the y of the floor line the slab's leader hangs on */
  slabRow: number;
  /** the y of the two floor lines the floor-to-floor string spans, the lower first */
  f2f: [number, number];
  plus?: [number, number];
  minus?: [number, number];
  fields: Slot[];
  buttons: Slot[];
}

export const MOST_STOREYS = 8;

const r1 = (v: number): number => Math.round(v * 10) / 10;
const written = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export function sectionFigures(spec: { storeys: number; storeyHeight?: number; plinth?: number }): SectionFigures {
  const n = spec.storeys;
  if (!Number.isInteger(n) || n < 1 || n > MOST_STOREYS) throw new RangeError('A section draws from 1 to 8 storeys.');
  const width = 328;
  const fx = 293;
  const fh = n >= 4 ? 48 : n === 3 ? 96 : 104;
  const height = 60 + (n + 1) * fh;
  const py = height - 36;
  const gy = height - 22;
  const floor = (i: number): number => py - i * fh;
  const top = floor(n);
  const ghost = n < MOST_STOREYS ? top - fh : undefined;

  let levels: string[] | undefined;
  if (written(spec.storeyHeight) && spec.storeyHeight > 0 && written(spec.plinth) && spec.plinth >= 0) {
    levels = [];
    const last = ghost !== undefined ? n + 1 : n;
    for (let i = 0; i <= last; i += 1) levels.push(level((spec.plinth + i * spec.storeyHeight) / 1000));
  }

  const slabRow = floor(n >= 2 ? n - 1 : 1);
  const f2f: [number, number] = n >= 3 ? [floor(n - 3), floor(n - 2)] : [py, floor(1)];
  const plus: [number, number] | undefined = ghost !== undefined ? [262, ghost] : undefined;
  const minus: [number, number] | undefined = n >= 2 ? [262, top] : undefined;

  const pc = (x: number, y: number): { left: number; top: number } => ({ left: r1((x / width) * 100), top: r1((y / height) * 100) });
  const fields: Slot[] = [
    { key: 'slab', ...pc(fx, slabRow), width: 56, name: ['Slab thickness', 'स्लैब की मोटाई'] },
    { key: 'storeyHeight', ...pc(fx, (f2f[0] + f2f[1]) / 2), width: 56, name: ['Floor to floor', 'फ़्लोर से फ़्लोर'] },
    { key: 'plinth', ...pc(fx, (py + gy) / 2 + 2), width: 56, name: ['Plinth height', 'प्लिंथ की ऊँचाई'] },
  ];
  const buttons: Slot[] = [];
  if (plus) buttons.push({ key: 'addStorey', ...pc(plus[0], plus[1]), name: ['Add a storey', 'एक मंज़िल जोड़ें'] });
  if (minus) buttons.push({ key: 'removeStorey', ...pc(minus[0], minus[1]), name: ['Remove the top storey', 'ऊपर की मंज़िल हटाएँ'] });

  const out: SectionFigures = { width, height, storeys: n, fh, py, gy, top, slabRow, f2f, fields, buttons };
  if (ghost !== undefined) out.ghost = ghost;
  if (levels) out.levels = levels;
  if (plus) out.plus = plus;
  if (minus) out.minus = minus;
  return out;
}

export interface MemberFigures {
  kind: 'column' | 'beam';
  width: number;
  height: number;
  fields: Slot[];
}

/** The details' fixed geometry, from the mock: a 40 by 84 section at y 10; a column at x 10, a beam at x 38 with a flange 25 deep reaching 34 past the web. */
export const MEMBER = { w: 40, h: 84, y: 10, fw: 58, height: 166 } as const;

export function memberFigures(kind: 'column' | 'beam'): MemberFigures {
  const beam = kind === 'beam';
  const { w, h, y, fw, height } = MEMBER;
  const x = beam ? 38 : 10;
  const right = beam ? x + w + 34 : x + w;
  const dx = right + (beam ? 12 : 16);
  const width = dx + 5 + fw + 2;
  const pc = (px: number, py: number): { left: number; top: number } => ({ left: r1((px / width) * 100), top: r1((py / height) * 100) });
  const names: { width: Names; depth: Names } = beam
    ? { width: ['Beam width', 'बीम की चौड़ाई'], depth: ['Beam depth', 'बीम की गहराई'] }
    : { width: ['Column width', 'कॉलम की चौड़ाई'], depth: ['Column depth', 'कॉलम की गहराई'] };
  return {
    kind,
    width,
    height,
    fields: [
      { key: 'width', ...pc(x + w / 2, y + h + 18 + 24), width: fw, name: names.width },
      { key: 'depth', ...pc(dx + 5 + fw / 2, y + h / 2), width: fw, name: names.depth },
    ],
  };
}
