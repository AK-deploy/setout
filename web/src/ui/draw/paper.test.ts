import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { BuildingElement, ElementKind } from '../../../../shared/types';
import { cameraAt, type ViewCamera } from './camera';
import { PaperDrawing } from './PaperDrawing';
import { paperShapes } from './paper';
import { shotPage } from './testing/shot';

type V3 = [number, number, number];
const W = 1600;
const H = 1200;
const FOC = 1248;

/** A camera at `eye` looking at `target`, no roll. */
function lookAt(eye: V3, target: V3): ViewCamera {
  const d = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]] as V3;
  const plan = Math.hypot(d[0], d[2]);
  return cameraAt(eye, [d[0] / plan, d[2] / plan], Math.atan2(d[1], plan), 0, FOC, W, H);
}

function el(id: string, kind: ElementKind, center: V3, size: V3, storey = 0): BuildingElement {
  return { id, kind, label: id, storey, grid: 'B3', center, size, props: {} };
}

const P1 = lookAt([-4.5, 1.6, 21.5], [5.4, 5, 4.5]);
const project = demoProject();

describe('paperShapes', () => {
  const box = el('COL-A', 'column', [0, 1, 0], [2, 2, 2]);

  it('a box seen from a corner above gives three faces of four points each', () => {
    const s = paperShapes([box], [0], lookAt([6, 6, 6], [0, 1, 0]));
    expect(s).toHaveLength(1);
    expect(s[0]!.faces).toHaveLength(3);
    for (const f of s[0]!.faces) expect(f).toHaveLength(4);
    expect(s[0]!.lines).toHaveLength(0);
  });

  it('a box seen face-on gives one face', () => {
    const s = paperShapes([box], [0], lookAt([0, 1, 10], [0, 1, 0]));
    expect(s[0]!.faces).toHaveLength(1);
  });

  it('a box the eye is inside of is left out', () => {
    expect(paperShapes([box], [0], lookAt([0, 1, 0.2], [0, 1, -5]))).toHaveLength(0);
  });

  it('a box behind the camera is left out', () => {
    expect(paperShapes([box], [0], lookAt([0, 1, 10], [0, 1, 20]))).toHaveLength(0);
  });

  it('props and scaffold are left out', () => {
    const els = [el('PRP-1', 'props', [0, 1, 0], [1, 2, 1]), el('SCF-1', 'scaffold', [0, 1, 0], [1, 2, 1]), box];
    expect(paperShapes(els, [0], lookAt([6, 6, 6], [0, 1, 0])).map((s) => s.id)).toEqual(['COL-A']);
  });

  it('starter bars give two lines 6 px apart', () => {
    const bars = el('STB-1', 'starter_bars', [0, 1, 0], [0.4, 1, 0.4]);
    const s = paperShapes([bars], [0], lookAt([0, 1, 10], [0, 1, 0]));
    expect(s[0]!.faces).toHaveLength(0);
    expect(s[0]!.lines).toHaveLength(2);
    expect(s[0]!.lines[1]![0][0] - s[0]!.lines[0]![0][0]).toBeCloseTo(6, 6);
    expect(s[0]!.lines[1]![1][0] - s[0]!.lines[0]![1][0]).toBeCloseTo(6, 6);
  });

  it('a guardrail gives two lines', () => {
    const rail = el('GRD-1', 'guardrail', [0, 1, 0], [4, 1, 0.1]);
    const s = paperShapes([rail], [0], lookAt([0, 1.5, 10], [0, 1, 0]));
    expect(s[0]!.faces).toHaveLength(0);
    expect(s[0]!.lines).toHaveLength(2);
    expect(s[0]!.lines[0]![0][1]).toBeLessThan(s[0]!.lines[1]![0][1]);
  });
});

describe('the order', () => {
  const levels = [0.45, 3.45, 6.45, 9.45];
  const ids = (eyeY: number, els: BuildingElement[]): string[] => paperShapes(els, levels, lookAt([0, eyeY, 30], [0, eyeY, 0])).map((s) => s.id);
  const col = (id: string, storey: number, z = 0): BuildingElement => el(id, 'column', [0, 1.5 + storey * 3, z], [0.4, 3, 0.4], storey);

  it('with the eye at 1.6 m the higher storey is drawn first', () => {
    expect(ids(1.6, [col('S0', 0), col('S1', 1), col('S2', 2)])).toEqual(['S2', 'S1', 'S0']);
  });

  it('with the eye at 14 m storey 0 is drawn first', () => {
    expect(ids(14, [col('S3', 3), col('S1', 1), col('S0', 0)])).toEqual(['S0', 'S1', 'S3']);
  });

  it('within a storey a slab comes first, then the farther column before the nearer', () => {
    const slab = el('SLB', 'slab', [0, 3.3, 0], [6, 0.2, 6], 0);
    expect(ids(1.6, [col('NEAR', 0, 5), col('FAR', 0, -5), slab])).toEqual(['SLB', 'FAR', 'NEAR']);
  });
});

describe('the demo from P1', () => {
  const shapes = paperShapes(project.elements, project.levels, P1);
  it('holds no props or scaffold, holds COL-S2-B3, and every point is finite', () => {
    const ids = shapes.map((s) => s.id);
    expect(ids.some((i) => i.startsWith('PRP-') || i.startsWith('SCF-'))).toBe(false);
    expect(ids).toContain('COL-S2-B3');
    for (const s of shapes) {
      for (const f of s.faces) for (const p of f) expect(Number.isFinite(p[0]) && Number.isFinite(p[1])).toBe(true);
      for (const l of s.lines) for (const p of l) expect(Number.isFinite(p[0]) && Number.isFinite(p[1])).toBe(true);
    }
  });

  it('writes the still page of the drawing', () => {
    const svg = createElement(
      'svg',
      { viewBox: '660 220 420 420', width: 328, height: 328, xmlns: 'http://www.w3.org/2000/svg' },
      createElement('rect', { className: 'pd-ground', x: 0, y: 0, width: W, height: H }),
      createElement(PaperDrawing, { shapes, scale: 1, about: 'COL-S2-B3' }),
    );
    shotPage('paper', renderToStaticMarkup(svg), ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/paper.css'], { width: 328 });
  });
});

describe('PaperDrawing markup', () => {
  const cam = lookAt([6, 6, 6], [0, 1, 0]);
  const draw = (els: BuildingElement[], scale = 1, about?: string): string =>
    renderToStaticMarkup(createElement('svg', null, createElement(PaperDrawing, { shapes: paperShapes(els, [0], cam), scale, about })));
  const wall = el('WAL-1', 'wall', [0, 1, 0], [2, 2, 0.2]);
  const rail = el('GRD-1', 'guardrail', [0, 2, 0], [2, 1, 0.1]);
  const col = el('COL-A', 'column', [0, 1, 0], [1, 2, 1]);

  it('a wall is hatched with one pattern', () => {
    const m = draw([wall]);
    expect(m.match(/<pattern/g)).toHaveLength(1);
    expect(m).toContain('url(#');
    expect(m).toContain('class="pl is-wall"');
  });

  it('with no wall no pattern is drawn', () => {
    expect(draw([col])).not.toContain('<pattern');
  });

  it('about leaves out the faces of its shape and draws the lines of a guardrail in magenta', () => {
    expect(draw([col], 1, 'COL-A')).not.toContain('data-id="COL-A"');
    expect(draw([col], 1)).toContain('data-id="COL-A"');
    const m = draw([rail], 1, 'GRD-1');
    expect(m).toContain('class="pl thin is-m"');
    expect(draw([rail], 1)).toContain('class="pl thin"');
  });

  it('scales the coordinates and writes no # but in url(#', () => {
    const one = draw([col], 1);
    const two = draw([col], 2);
    const first = (m: string): number[] => /points="([^"]+)"/.exec(m)![1]!.split(/[ ,]/).map(Number);
    first(one).forEach((v, i) => expect(first(two)[i]).toBeCloseTo(v * 2, 0));
    for (const m of [one, draw([wall]), draw([rail])]) expect(m.replace(/url\(#/g, '')).not.toContain('#');
  });
});
