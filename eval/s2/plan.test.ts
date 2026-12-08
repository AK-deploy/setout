import { describe, expect, it } from 'vitest';
import { GROUPS, groupOf, halfOf, parseCase } from '../core/case.js';
import { codeMmFromOutlineMm } from '../core/place.js';
import { padRect, signedInside } from '../../shared/equipment.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import { spotOnSheetMm } from '../../shared/place/sheet.js';
import { type S2Plan, padLines, planS2, toCaseFile } from './plan.js';
import { FLOOR_EDGE_M, anchor, cameraOf, codeInView, floor, footprint, insideFloor, pads, print } from './view.js';

// Planning draws no picture, but it tries many views for each of 200 cases, so a plan is made once for all the tests.
const plans = planS2(7);
const byGroup = (g: string): S2Plan[] => plans.filter((p) => p.group === g);
const padOf = (id: string) => {
  const p = pads.find((x) => x.id === id);
  if (!p) throw new Error(`${id} is not a Level 3 pad of the sample job`);
  return p;
};
const plannedPad = (tag: string): string | undefined => SAMPLE_JOB.equipment?.units.find((u) => u.tag === tag)?.pad;

describe('the placement plan', () => {
  it('plans 200 cases in the four groups, in order of id', () => {
    expect(plans.map((p) => p.id)).toEqual(Array.from({ length: 200 }, (_, i) => `S2-${String(i + 1).padStart(3, '0')}`));
    for (const [name, from, to] of GROUPS.S2) {
      const ids = plans.filter((p) => p.group === name).map((p) => p.id);
      expect(ids.length).toBe(to - from + 1);
      expect(ids.every((id) => groupOf(id) === name)).toBe(true);
    }
    expect(['planned', 'other', 'off', 'line'].map((g) => byGroup(g).length)).toEqual([80, 48, 36, 36]);
  });

  it('is the same for the same seed', () => {
    expect(planS2(7)).toEqual(plans);
    expect(planS2(8)).not.toEqual(plans);
  });

  it('refuses a seed that is not a whole number', () => {
    expect(() => planS2(1.5)).toThrow('whole number');
  });

  it('stands a planned unit on its own pad', () => {
    for (const p of byGroup('planned')) {
      expect(plannedPad(p.unit)).toBe(p.true_place);
      expect(signedInside(padRect(padOf(p.true_place)), p.box.x, p.box.z)).toBeGreaterThan(0.5);
    }
    expect(new Set(byGroup('planned').map((p) => p.true_place))).toEqual(new Set(['P-1', 'P-3', 'P-4']));
  });

  it('stands another box on a pad it is not planned for', () => {
    const others = byGroup('other');
    for (const p of others) {
      const pad = padOf(p.true_place);
      expect(signedInside(padRect(pad), p.box.x, p.box.z)).toBeGreaterThan(0);
      expect(p.unit === 'none' || plannedPad(p.unit) !== p.true_place).toBe(true);
      expect(p.unit === 'none' || plannedPad(p.unit) !== undefined).toBe(true);
    }
    expect(others.some((p) => p.unit === 'G-01' && p.true_place === 'P-1')).toBe(true);
  });

  it('keeps an off-pad box clear of every pad', () => {
    for (const p of byGroup('off')) {
      expect(p.true_place).toBe('none');
      for (const id of ['P-1', 'P-3', 'P-4']) expect(signedInside(padRect(padOf(id)), p.box.x, p.box.z)).toBeLessThanOrEqual(-0.8);
      expect(insideFloor(p.box, FLOOR_EDGE_M)).toBe(true);
    }
  });

  it('sets a line box across a line', () => {
    const near = (p: S2Plan): boolean => {
      const edge = pads.some((pad) => {
        const r = padRect(pad);
        const dx = Math.max(r.x0 - p.box.x, 0, p.box.x - r.x1);
        const dz = Math.max(r.z0 - p.box.z, 0, p.box.z - r.z1);
        // Within the rectangle grown by 0.05 m but not deeper inside than 0.05 m from the edge.
        return dx <= 0.05 + 1e-9 && dz <= 0.05 + 1e-9 && signedInside(r, p.box.x, p.box.z) <= 0.05 + 1e-9;
      });
      const gap = Math.abs(p.box.z - 4.5) <= 0.05 + 1e-9 && p.box.x >= 0.9 && p.box.x <= 6.0;
      return edge || gap;
    };
    for (const p of byGroup('line')) {
      expect(p.true_place).toBe('line');
      expect(near(p)).toBe(true);
    }
  });

  it('draws the lines of the sample: four edges for each pad and the gap between P-3 and P-1', () => {
    const lines = padLines();
    expect(lines.length).toBe(pads.length * 4 + 1);
    expect(lines.at(-1)).toMatchObject({ alongX: true, at: 4.5 });
  });

  it('keeps the code in the picture and in front of the box', () => {
    for (const p of plans) expect(codeInView(cameraOf(p.box, p.view), p.box)).toBe(true);
  });

  it('keeps every box inside the floor and every angle within its range', () => {
    for (const p of plans) {
      const [fx, fz] = footprint(p.box);
      expect(p.box.x - fx / 2).toBeGreaterThanOrEqual(0);
      expect(p.box.x + fx / 2).toBeLessThanOrEqual(floor.x);
      expect(p.box.z - fz / 2).toBeGreaterThanOrEqual(0);
      expect(p.box.z + fz / 2).toBeLessThanOrEqual(floor.z);
      expect(p.view.elevationDeg).toBeGreaterThanOrEqual(35);
      expect(p.view.elevationDeg).toBeLessThanOrEqual(65);
      expect(p.view.onTableM).toBeGreaterThanOrEqual(0.45);
      expect(p.view.onTableM).toBeLessThanOrEqual(0.6);
    }
  });

  it('half of every group is sealed', () => {
    for (const [name, n] of [['planned', 40], ['other', 24], ['off', 18], ['line', 18]] as const) {
      expect(byGroup(name).filter((p) => halfOf(p.id) === 'sealed').length).toBe(n);
    }
  });

  it('every plan is a valid case file', () => {
    for (const p of plans) {
      const parsed = parseCase(toCaseFile(p, 7), p.id);
      expect(parsed.ok, p.id).toBe(true);
    }
  });

  it("writes the spot in the ruler's frame", () => {
    for (const p of plans) {
      const file = toCaseFile(p, 7);
      const [x, y] = codeMmFromOutlineMm(print, file.true_spot_mm ?? [Number.NaN, Number.NaN]);
      const [sx, sy] = spotOnSheetMm(anchor, p.box.x, p.box.z);
      // The spot is written to 0.1 mm, so each coordinate is within half of that.
      expect(Math.abs(x - sx), p.id).toBeLessThan(0.06);
      expect(Math.abs(y - sy), p.id).toBeLessThan(0.06);
    }
  });

  it('carries the seed and the description of the picture in the case file', () => {
    const p = plans[0] as S2Plan;
    expect(toCaseFile(p, 7).render).toEqual({ seed: 7, group: 'planned', box: p.box, view: p.view });
  });

  it('finds a place for every case for more than one seed', () => {
    for (const seed of [1, 2, 3]) expect(planS2(seed).length).toBe(200);
  });
});
