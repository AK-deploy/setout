import type { AnchorPlacement } from '../../../../shared/api';
import type { DrawingReading, FieldKey } from '../../../../shared/reading';
import { type FigureKind, type SpecForm, asDrawn, barsFigures, barsGap, bayFigures, figureWrong } from '../../lib/specForm';
import { ROW_ORDER, readerRows } from './reader';

/** The id of a figure on the page, which is the id of its input: 'f-slab' for a value written in one figure, 'f-baysX-0' for a bay or a bar figure. */
export function figId(key: string, index?: number): string {
  return index === undefined ? `f-${key}` : `f-${key}-${index}`;
}

/** The value a figure id belongs to. */
export function keyOfFig(id: string): string {
  return id.replace(/^f-/, '').replace(/-\d+$/, '');
}

/** The figures a value is written in, each with its id and what stands in it now. Bays: one a bay. Main bars: four figures, or one field when the words are not in the product's own form. The storey count: one, empty until it is stated. Every other value: one. */
export function figuresOf(key: FieldKey, form: SpecForm): { id: string; value: string }[] {
  if (key === 'baysX' || key === 'baysZ') return bayFigures(form[key]).map((value, i) => ({ id: figId(key, i), value }));
  if (key === 'columnBars') {
    const f = barsFigures(form.columnBars);
    return f ? f.map((value, i) => ({ id: figId(key, i), value })) : [{ id: figId(key), value: form.columnBars }];
  }
  return [{ id: figId(key), value: form[key] }];
}

/** The figures that stand in the red-pen box: every figure of a value the reader was unsure of, until that figure is touched or the value is confirmed; and every empty figure of a value the drawing did not give. `form` is the form as stored (not asDrawn): a storey count that was not read is empty. */
export function boxed(reading: DrawingReading | undefined, form: SpecForm, confirmed: ReadonlySet<FieldKey>, touched: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  const rows = readerRows(reading);
  for (const r of rows.loud) if (!confirmed.has(r.key)) for (const f of figuresOf(r.key, form)) if (!touched.has(f.id)) out.add(f.id);
  for (const r of rows.none) {
    const figs = figuresOf(r.key, form);
    // The empty second pair of bars is a schedule line with one pair, not a gap.
    const second = r.key === 'columnBars' && figs.length === 4 && figs[2]?.value.trim() === '' && figs[3]?.value.trim() === '' && figs[0]?.value.trim() !== '';
    for (const [i, f] of figs.entries()) if (f.value.trim() === '' && !(second && i >= 2)) out.add(f.id);
  }
  return out;
}

/** A figure was touched. Returns the touched set with it, and the value this confirms: the unsure, unconfirmed value whose last untouched figure it was. */
export function touch(id: string, reading: DrawingReading | undefined, form: SpecForm, confirmed: ReadonlySet<FieldKey>, touched: ReadonlySet<string>): { touched: Set<string>; confirm?: FieldKey } {
  const next = new Set(touched).add(id);
  const row = readerRows(reading).loud.find((r) => r.key === keyOfFig(id));
  if (!row || confirmed.has(row.key)) return { touched: next };
  return figuresOf(row.key, form).every((f) => next.has(f.id)) ? { touched: next, confirm: row.key } : { touched: next };
}

const KIND: Partial<Record<FieldKey, FigureKind>> = { baysX: 'bay', baysZ: 'bay', storeyHeight: 'storeyHeight', plinth: 'plinth', columnX: 'columnX', columnZ: 'columnZ', beamWidth: 'beamWidth', beamDepth: 'beamDepth', slab: 'slab' };

/** Which limits a value's figures are held to; undefined for a value with none (the storey count, the grades, the bars). */
export function kindOf(key: FieldKey): FigureKind | undefined {
  return KIND[key];
}

/** What still keeps the drawing from being left for the QR sheets: the id of the first figure, in the order of ROW_ORDER, that is empty, cannot be right, or stands in the red box; undefined when the drawing is complete. `form` is the form as stored. */
export function drawingBlock(form: SpecForm, boxedIds: ReadonlySet<string>): string | undefined {
  const drawn = asDrawn(form);
  for (const key of ROW_ORDER) {
    if (key === 'columnBars') {
      const f = barsFigures(drawn.columnBars);
      if (f) {
        const gap = barsGap(f);
        if (gap !== undefined) return figId(key, gap);
      }
    }
    const kind = kindOf(key);
    for (const f of figuresOf(key, drawn)) {
      if (f.value.trim() === '' && key !== 'columnBars') return f.id;
      if (kind && figureWrong(kind, f.value)) return f.id;
      if (boxedIds.has(f.id)) return f.id;
    }
  }
  return undefined;
}

/** The sheet's name on each column that carries one: { C1: 'P1', A4: 'P2' }, in the order the sheets were placed. */
export function flagsOf(anchors: readonly AnchorPlacement[]): Record<string, string> {
  return Object.fromEntries(anchors.map((a, i) => [a.node, `P${i + 1}`]));
}

/** The form's value a member's figure is: the column's width and depth are columnX and columnZ, the beam's beamWidth and beamDepth. */
export function memberKey(kind: 'column' | 'beam', slot: 'width' | 'depth'): 'columnX' | 'columnZ' | 'beamWidth' | 'beamDepth' {
  return kind === 'column' ? (slot === 'width' ? 'columnX' : 'columnZ') : slot === 'width' ? 'beamWidth' : 'beamDepth';
}

/** How long the page keeps the reading's motion classes. */
export const REVEAL_MS = 3000;

/** A plan figure is left behind the line as the line passes it: the numbered bays one after another at the top, a lettered bay at its own height (the line crosses the box in 1100 ms from 150 ms). `top` is the slot's place in per cent of the drawing's height. */
export function planDelay(slot: { key: string; index?: number; top: number }): string {
  return slot.key === 'baysX' ? `${250 + (slot.index ?? 0) * 70}ms` : `${150 + Math.round(11 * slot.top)}ms`;
}

/** A section figure, after the section's own line starts (--sd is 1100ms on a phone and 0ms where plan and section stand side by side). */
export function sectionDelay(top: number): string {
  return `calc(var(--sd) + ${150 + Math.round(11 * top)}ms)`;
}

/** A member's figure: within 300 ms of the section line's end. `order` is 0 for the column, 1 for the beam. */
export function memberDelay(order: 0 | 1, slot: 'width' | 'depth'): string {
  return `calc(var(--sd) + ${(slot === 'width' ? 1300 : 1370) + order * 140}ms)`;
}

/** A bar figure, i from 0 to 3. */
export function barDelay(i: number): string {
  return `calc(var(--sd) + ${1550 + i * 40}ms)`;
}
