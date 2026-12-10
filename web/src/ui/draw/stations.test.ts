import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { planGrid } from './run';
import { StationPlan } from './StationPlan';
import { spreadBearings, stationPlan, type StationIn } from './stations';
import { shotPage } from './testing/shot';

const project = demoProject();
const { gridX, gridZ } = planGrid(project);
const stations: StationIn[] = project.anchors.flatMap((a) =>
  a.kind === 'upright' && a.stand ? [{ id: a.id, eye: [a.stand.eye[0], a.stand.eye[2]] as [number, number], target: [a.stand.target[0], a.stand.target[2]] as [number, number] }] : [],
);
const NAMES: Record<string, string> = { P1: 'front, left corner', P2: 'front, right corner', P3: 'rear face', P4: 'neighbouring terrace' };
const named = stations.map((s) => ({ ...s, name: NAMES[s.id] ?? s.id }));
const geometry = stationPlan(gridX, gridZ, stations);
const at = (id: string) => geometry.stations.find((s) => s.id === id)!;

describe('stationPlan', () => {
  it('draws the sample block to scale in the middle', () => {
    expect(stations.map((s) => s.id)).toEqual(['P1', 'P2', 'P3', 'P4']);
    expect(geometry.scale).toBe(11.6);
    expect(geometry.block.w).toBeCloseTo(132.2, 1);
    expect(geometry.block.h).toBeCloseTo(98.6, 1);
    expect(geometry.block.x + geometry.block.w / 2).toBeCloseTo(164, 1);
    expect(geometry.block.y + geometry.block.h / 2).toBeCloseTo(118, 1);
    expect(geometry.lines).toHaveLength(7);
    expect(geometry.bubbles).toHaveLength(7);
    expect(geometry.bubbles.every((b) => b.r === 11)).toBe(true);
    expect(geometry.cols).toHaveLength(12);
    expect(geometry.bar.w).toBeCloseTo(58, 1);
  });

  it('puts the stations on one ring, apart, in the order they stand', () => {
    for (const s of geometry.stations) {
      const v = ((s.x - 164) / 128) ** 2 + ((s.y - 118) / 100) ** 2;
      expect(Math.abs(v - 1)).toBeLessThan(0.01);
    }
    expect(at('P1').x).toBeLessThan(164);
    expect(at('P1').side).toBe(-1);
    expect(at('P1').y).toBeGreaterThan(geometry.block.y + geometry.block.h);
    expect(at('P2').x).toBeGreaterThan(164);
    expect(at('P2').side).toBe(1);
    expect(at('P4').x).toBeGreaterThan(164);
    expect(at('P4').side).toBe(1);
    expect(at('P3').y).toBeLessThan(geometry.block.y);
    for (const a of geometry.stations) for (const b of geometry.stations) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(62);
  });

  it('refuses a grid with no extent', () => {
    expect(() => stationPlan([], gridZ, stations)).toThrow(RangeError);
    expect(() => stationPlan([{ name: '1', at: 0 }], gridZ, stations)).toThrow(RangeError);
  });
});

describe('spreadBearings', () => {
  it('moves close bearings apart and leaves the others', () => {
    const out = spreadBearings([-30.6, 32, 50.1, 175.7]);
    expect(out[0]).toBeCloseTo(-30.6, 6);
    expect(out[3]).toBeCloseTo(175.7, 6);
    expect(out[1]).toBeCloseTo(21.05, 6);
    expect(out[2]).toBeCloseTo(61.05, 6);
    expect(out[2]! - out[1]!).toBeCloseTo(40, 6);
  });

  it('keeps the order given', () => {
    const out = spreadBearings([50.1, -30.6, 32]);
    expect(out[0]).toBeCloseTo(61.05, 6);
    expect(out[1]).toBeCloseTo(-30.6, 6);
    expect(out[2]).toBeCloseTo(21.05, 6);
  });

  it('spreads two bearings 10 apart to 40 about their middle', () => {
    const out = spreadBearings([0, 10]);
    expect(out[1]! - out[0]!).toBeCloseTo(40, 6);
    expect((out[0]! + out[1]!) / 2).toBeCloseTo(5, 6);
  });

  it('ends for ten bearings at one place, 36 apart', () => {
    const out = spreadBearings(Array<number>(10).fill(0));
    const sorted = [...out].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeCloseTo(36, 6);
  });
});

describe('the cone and the aim', () => {
  it('gives a station two different corners of the block', () => {
    const [a, b] = at('P1').cone;
    expect(a).not.toEqual(b);
    const { x, y, w, h } = geometry.block;
    const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map((c) => c.map((v) => Math.round(v! * 10) / 10));
    expect(corners).toContainEqual(a);
    expect(corners).toContainEqual(b);
  });

  it('gives a station in front of the middle of the front face the two front corners', () => {
    const g = stationPlan(gridX, gridZ, [{ id: 'X', eye: [5.7, 30], target: [5.7, 4.25] }]);
    const { x, y, w, h } = g.block;
    const cone = g.stations[0]!.cone.map((c) => c.join(','));
    expect(cone.sort()).toEqual([[x, y + h], [x + w, y + h]].map((c) => c.map((v) => Math.round(v! * 10) / 10).join(',')).sort());
  });

  it('puts the aim of P1 on the front or the left face', () => {
    const aim = at('P1').aim!;
    expect(aim).toBeDefined();
    const { x, y, w, h } = geometry.block;
    const within = (v: number, lo: number, hi: number) => v >= lo - 0.2 && v <= hi + 0.2;
    const onFront = within(aim[1], y + h, y + h) && within(aim[0], x, x + w);
    const onLeft = within(aim[0], x, x) && within(aim[1], y, y + h);
    expect(onFront || onLeft).toBe(true);
  });

  it('has no aim for a station that looks away from the block', () => {
    const g = stationPlan(gridX, gridZ, [{ id: 'X', eye: [5.7, 30], target: [5.7, 40] }]);
    expect(g.stations[0]!.aim).toBeUndefined();
  });
});

describe('StationPlan markup', () => {
  const html = (value: string) =>
    renderToStaticMarkup(createElement(StationPlan, { gridX, gridZ, stations: named, value, onChange: () => undefined, label: 'Where to stand' }));

  it('is one radio group with one chosen station', () => {
    const m = html('P1');
    expect(m).toContain('role="radiogroup"');
    expect(m).toContain('aria-label="Where to stand"');
    expect(m.match(/role="radio"/g)).toHaveLength(4);
    expect(m.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(m.match(/tabindex="0"/g)).toHaveLength(1);
    expect(m.match(/tabindex="-1"/g)).toHaveLength(3);
    expect(m).toContain('aria-label="P1, front, left corner"');
    expect(m).toMatch(/<svg[^>]*aria-hidden="true"/);
  });

  it('draws the chosen cone, one triangle inked and the bar', () => {
    const m = html('P1');
    expect(m.match(/class="cone is-on"/g)).toHaveLength(1);
    expect(m.match(/class="stn is-on"/g)).toHaveLength(1);
    expect(m.match(/>5 m</g)).toHaveLength(1);
  });

  it('draws no cone and checks none when the value names no station, the first one can be tabbed to', () => {
    const m = html('');
    expect(m).not.toContain('cone is-on');
    expect(m).not.toContain('aria-checked="true"');
    expect(m.match(/tabindex="0"/g)).toHaveLength(1);
    expect(m.indexOf('tabindex="0"')).toBeLessThan(m.indexOf('tabindex="-1"'));
  });

  it('writes no colour', () => {
    const m = html('P1').replace(/url\(#/g, '');
    expect(m).not.toMatch(/#[0-9a-fA-F]/);
    expect(m).not.toContain('rgb');
    shotPage('stations', html('P1'), ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/stations.css'], { width: 360 });
  });
});
