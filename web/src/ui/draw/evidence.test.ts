import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { CheckRun, Mark } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { BuildingElement } from '../../../../shared/types';
import { LanguageProvider } from '../../lib/i18n';
import { type ViewCamera, cameraAt, projectPoint } from './camera';
import { EVIDENCE_REACH, evidenceWindow, pairWindow } from './evidence';
import { EvidenceDrawing } from './EvidenceDrawing';
import { EvidencePair } from './EvidencePair';
import { EvidenceRing } from './EvidenceRing';
import type { PicWindow } from './picture';
import { shotPage } from './testing/shot';

vi.mock('./useRunImage', () => ({ useRunImage: (path: string | undefined) => ({ state: 'ready', url: `blob:${path}` }) }));

const picture = { width: 1600, height: 1200 };
const box19 = [0.554375, 0.309167, 0.570625, 0.360833] as const;

describe('evidenceWindow', () => {
  it('reaches as far as the model close look', () => {
    expect(EVIDENCE_REACH).toEqual({ scale: 2.4, min: 0.22 });
  });

  it('a small box: the reach is 352 x 264 picture pixels, so the scale is 1 and the box is centred', () => {
    const win = evidenceWindow(picture, box19, 360, 264);
    expect(win.imgW).toBeCloseTo(1600, 6);
    expect(win.imgH).toBeCloseTo(1200, 6);
    expect(win.left).toBe(720);
    expect(win.top).toBe(270);
    expect(win.w).toBe(360);
    expect(win.height).toBe(264);
  });

  it('a tall box: the scale is the lower bound frameW / picture.width', () => {
    const win = evidenceWindow(picture, [0.5, 0.2, 0.55, 0.7], 360, 264);
    expect(win.imgW).toBeCloseTo(360, 6);
    expect(win.imgH).toBeCloseTo(270, 6);
    expect(win.left).toBe(0);
  });

  it('a box in a corner never gives a negative left or top', () => {
    const win = evidenceWindow(picture, [0, 0, 0.02, 0.02], 360, 264);
    expect(win.left).toBe(0);
    expect(win.top).toBe(0);
    const far = evidenceWindow(picture, [0.98, 0.98, 1, 1], 360, 264);
    expect(far.left).toBe(Math.round(far.imgW - 360));
    expect(far.top).toBe(Math.round(far.imgH - 264));
  });

  it('a box as large as the picture: the whole picture fits the frame', () => {
    const win = evidenceWindow(picture, [0, 0, 1, 1], 360, 264);
    expect(win.imgW).toBeCloseTo(360, 6);
    expect(win.imgH).toBeCloseTo(270, 6);
    expect(win.left).toBe(0);
    expect(win.top).toBe(3);
  });

  it('the same inputs give the same window, one registration for both pictures', () => {
    expect(evidenceWindow(picture, box19, 360, 264)).toEqual(evidenceWindow(picture, box19, 360, 264));
  });
});

const page = (node: ReturnType<typeof h>, lang: 'en' | 'hi' = 'en'): string =>
  renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));

describe('pairWindow', () => {
  const tab = { w: 60, h: 22 };
  const hull: [number, number][] = [[0.5, 0.45], [0.54, 0.45], [0.54, 0.55], [0.5, 0.55]];

  it('the window is cellW by h and the picture is never drawn smaller than the cell', () => {
    for (const [cellW, h] of [[178, 150], [178, 112], [300, 150]] as const) {
      const win = pairWindow(picture, hull, cellW, h, 0, tab);
      expect(win.w).toBe(cellW);
      expect(win.height).toBe(h);
      expect(win.imgW).toBeGreaterThanOrEqual(cellW - 1e-9);
      expect(win.imgH).toBeGreaterThanOrEqual(h - 1e-9);
      expect(win.left).toBeGreaterThanOrEqual(0);
      expect(win.top).toBeGreaterThanOrEqual(0);
      expect(win.left).toBeLessThanOrEqual(Math.ceil(win.imgW - cellW));
      expect(win.top).toBeLessThanOrEqual(Math.ceil(win.imgH - h));
    }
  });

  it('the box grown by the error and the ring reach lies inside the window when it can', () => {
    const errorPx = 6;
    const win = pairWindow(picture, hull, 178, 150, errorPx, tab);
    const s = win.imgW / picture.width;
    const x0 = 0.5 * picture.width * s - errorPx * s - 7 - win.left;
    const x1 = 0.54 * picture.width * s + errorPx * s + 7 - win.left;
    const y0 = 0.45 * picture.height * s - errorPx * s - 7 - win.top;
    const y1 = 0.55 * picture.height * s + errorPx * s + 7 - win.top;
    expect(x0).toBeGreaterThanOrEqual(0);
    expect(y0).toBeGreaterThanOrEqual(0);
    expect(x1).toBeLessThanOrEqual(178);
    expect(y1).toBeLessThanOrEqual(150);
  });

  it('the same inputs give the same window, so the two pictures register', () => {
    expect(pairWindow(picture, hull, 178, 150, 4, tab)).toEqual(pairWindow(picture, hull, 178, 150, 4, tab));
  });

  it('a box in the upper left corner of the picture is moved clear of the tab', () => {
    // a box near the upper left corner: centred it would lie on the tab, so the ring is moved right or down
    const near: [number, number][] = [[0.1, 0.1], [0.13, 0.1], [0.13, 0.16], [0.1, 0.16]];
    const win = pairWindow(picture, near, 178, 150, 0, tab);
    const s = win.imgW / picture.width;
    const L = 0.1 * picture.width * s - 2 - 7 - win.left;
    const T = 0.1 * picture.height * s - 2 - 7 - win.top;
    expect(L >= tab.w + 4 - 1 || T >= tab.h + 4 - 1).toBe(true);
  });

  it('a box in the middle is not moved by the tab', () => {
    const middle: [number, number][] = [[0.5, 0.5], [0.505, 0.5], [0.505, 0.51], [0.5, 0.51]];
    const withTab = pairWindow(picture, middle, 178, 150, 0, tab);
    const none = pairWindow(picture, middle, 178, 150, 0, { w: 0, h: 0 });
    expect(withTab).toEqual(none);
  });

  it('a tab moves the window only when the ring would lie on it', () => {
    const box: [number, number][] = [[0.2, 0.2], [0.23, 0.2], [0.23, 0.26], [0.2, 0.26]];
    const moved = pairWindow(picture, box, 178, 150, 0, tab);
    const free = pairWindow(picture, box, 178, 150, 0, { w: 0, h: 0 });
    const s = moved.imgW / picture.width;
    const L = 0.2 * picture.width * s - 2 - 7 - moved.left;
    const T = 0.2 * picture.height * s - 2 - 7 - moved.top;
    expect(L < tab.w + 4 - 1 && T < tab.h + 4 - 1).toBe(false);
    expect(free.left === moved.left && free.top === moved.top).toBe(false);
  });

  it('h 112 uses the smaller clearance', () => {
    const big: [number, number][] = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]];
    const low = pairWindow(picture, big, 178, 112, 0, tab);
    const tall = pairWindow(picture, big, 178, 150, 0, tab);
    const sLow = low.imgW / picture.width;
    // the box is 640 x 480 picture pixels: the cell leaves 7 + 8 clear at h 112 and 7 + 14 at h 150
    expect(sLow).toBeCloseTo(Math.max(178 / 1600, 112 / 1200, Math.min((178 - 30) / 640, (112 - 30) / 480)), 6);
    expect(tall.imgW / picture.width).toBeCloseTo(Math.max(178 / 1600, 150 / 1200, Math.min((178 - 42) / 640, (150 - 42) / 480)), 6);
  });
});

describe('EvidencePair', () => {
  const mark: Mark = { n: 19, elementId: 'E19', box: [...box19], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.001 };
  const make = (source: 'upload' | 'virtual') =>
    ({ id: 'r1', anchorId: 'P1', source, width: 1600, height: 1200, images: { photo: '/p', design: '/d' }, marks: [mark], findings: [] }) as unknown as CheckRun;

  it('a virtual run: Virtual site and Drawing, named group, no switch and no button', () => {
    const markup = page(h(EvidencePair, { run: make('virtual'), n: 19, what: 'Column B3' }));
    expect(markup).toContain('aria-label="Evidence: the site and the drawing, side by side"');
    expect(markup).toContain('<span class="ev-tab">Virtual site</span>');
    expect(markup).toContain('<span class="ev-tab">Drawing</span>');
    expect(markup).toContain('alt="The virtual site around Column B3');
    expect(markup).toContain('alt="The drawing from the same spot, Column B3 ringed."');
    expect(markup).not.toContain('switch');
    expect(markup).not.toContain('<button');
    expect(markup).toContain('class="pair evs"');
    expect(markup.split('class="ev"').length - 1).toBe(2);
    expect(markup.split('<img').length - 1).toBe(2);
  });

  it('with a project the drawing half holds no stored picture: one image, the photograph', () => {
    const markup = page(h(EvidencePair, { run: make('virtual'), n: 19, what: 'Column B3', project: demoProject() }));
    expect(markup.split('<img').length - 1).toBe(1);
    expect(markup).toContain('blob:/p');
    expect(markup).not.toContain('/d"');
    expect(markup).toContain('<span class="ev-tab">Drawing</span>');
  });

  it('an upload: the first tab reads Site', () => {
    const markup = page(h(EvidencePair, { run: make('upload'), n: 19, what: 'Column B3' }));
    expect(markup).toContain('<span class="ev-tab">Site</span>');
    expect(markup).toContain('alt="The site around Column B3, ringed where the drawing puts it."');
  });

  it('in Hindi the tabs read वर्चुअल साइट and ड्रॉइंग', () => {
    const markup = page(h(EvidencePair, { run: make('virtual'), n: 19, what: 'Column B3' }), 'hi');
    expect(markup).toContain('<span class="ev-tab">वर्चुअल साइट</span>');
    expect(markup).toContain('<span class="ev-tab">ड्रॉइंग</span>');
  });

  it('a finding with no mark renders nothing', () => {
    expect(page(h(EvidencePair, { run: make('upload'), n: 7, what: 'x' }))).toBe('');
  });
});

type V3 = [number, number, number];
const W = 1600;
const H = 1200;
const FOC = 1248;
const project = demoProject();
const frame = project.elements.filter((e) => e.kind === 'column' || e.kind === 'beam');
const r = (v: number, d: number): number => Math.round(v * 10 ** d) / 10 ** d;

function corners(e: Pick<BuildingElement, 'center' | 'size'>): V3[] {
  const out: V3[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) out.push([e.center[0] + (a * e.size[0]) / 2, e.center[1] + (b * e.size[1]) / 2, e.center[2] + (c * e.size[2]) / 2]);
  return out;
}

function markOf(camera: ViewCamera, element: BuildingElement, n: number): Mark {
  const ps = corners(element).map((p) => projectPoint(camera, p));
  const xs = ps.map((p) => p[0] / W);
  const ys = ps.map((p) => p[1] / H);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const hold = (v: number): number => Math.min(1, Math.max(0, v));
  return {
    n,
    elementId: element.id,
    hull: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
    box: [hold(x0), hold(y0), hold(x1), hold(y1)],
    area: 0.01,
    depth: r(Math.hypot(...element.center.map((v, i) => v - camera.eye[i]!)), 3),
  };
}

const eye: V3 = [-4.5, 1.6, 21.5];
const target: V3 = [5.4, 5.0, 4.5];
const plan = Math.hypot(target[0] - eye[0], target[2] - eye[2]);
const towards: [number, number] = [(target[0] - eye[0]) / plan, (target[2] - eye[2]) / plan];
const P1: ViewCamera = cameraAt(eye, towards, Math.atan2(target[1] - eye[1], plan), 0, FOC, W, H);
const inFront = (e: BuildingElement): boolean => corners(e).every((p) => projectPoint(P1, p)[2] > 0.05);
const byId = (id: string): BuildingElement => project.elements.find((e) => e.id === id)!;

const frameMarks = frame.filter(inFront).map((e, i) => markOf(P1, e, i + 1));
const b3 = frameMarks.find((m) => m.elementId === 'COL-S2-B3')!;
const rail = markOf(P1, byId('GRD-S1-A1-A2'), 900);
const view = { focalPx: FOC, atM: 19, eye: [r(eye[0], 3), r(eye[2], 3)] as [number, number], towards: [r(towards[0], 4), r(towards[1], 4)] as [number, number] };
const drawRun = (marks: Mark[], findings: { n: number; status: string }[] = [], withView = true): CheckRun =>
  ({ id: 'rd', anchorId: 'P1', source: 'virtual', width: W, height: H, images: { photo: '/p', design: '/d' }, marks, findings, ...(withView ? { view } : {}) }) as unknown as CheckRun;
const win: PicWindow = { imgW: 1600, imgH: 1200, left: 700, top: 250, w: 164, height: 164 };
const group = (markup: string): string => markup.slice(markup.indexOf('<g class="pd"'), markup.indexOf('<g class="ring'));

describe('EvidenceDrawing', () => {
  const run = drawRun(frameMarks, [{ n: b3.n, status: 'not_built' }]);
  const draw = (r: CheckRun, n: number, animate = false): string =>
    renderToStaticMarkup(h(EvidenceDrawing, { run: r, n, project, win, alt: 'The drawing', ...(animate ? { animate } : {}) }));

  it('a member: the ground, the paper drawing without the member, the magenta outline and the ring, in that order', () => {
    const m = draw(run, b3.n);
    expect(m).toContain('role="img"');
    expect(m).toContain('aria-label="The drawing"');
    expect(m.split('class="pd-ground"').length - 1).toBe(1);
    expect(m.split('<g class="pd"').length - 1).toBe(1);
    expect(m.split('class="pd-m"').length - 1).toBe(1);
    expect(m.split('class="pu-ring').length - 1).toBe(3);
    expect(m.indexOf('pd-ground')).toBeLessThan(m.indexOf('<g class="pd"'));
    expect(m.indexOf('<g class="pd"')).toBeLessThan(m.indexOf('pd-m'));
    expect(m.indexOf('pd-m')).toBeLessThan(m.indexOf('pu-ring'));
    expect(group(m)).not.toContain('data-id="COL-S2-B3"');
    const pts = /class="pd-m" points="([^"]+)"/.exec(m)![1]!;
    expect(pts).toBe(
      b3.hull.map((p) => `${Math.round(p[0] * win.imgW * 10) / 10},${Math.round(p[1] * win.imgH * 10) / 10}`).join(' '),
    );
  });

  it('a guardrail is drawn as its own lines in magenta, no outline polygon; with no view the polygon is drawn', () => {
    const grd = drawRun([...frameMarks, rail], [{ n: rail.n, status: 'missing' }]);
    const m = draw(grd, rail.n);
    expect(group(m)).toContain('class="pl thin is-m" data-id="GRD-S1-A1-A2"');
    expect(m).not.toContain('class="pd-m"');
    const none = draw(drawRun([...frameMarks, rail], [{ n: rail.n, status: 'missing' }], false), rail.n);
    expect(none).toContain('class="pd-m"');
    expect(none).not.toContain('class="pd"');
  });

  it('with animate the ring closes: its polygons carry a-draw and a delay of 200 ms', () => {
    const m = draw(run, b3.n, true);
    expect(m.split('a-draw').length - 1).toBe(3);
    expect(m).toContain('--d:200ms');
    expect(m).toContain('--t:380ms');
    expect(draw(run, b3.n)).not.toContain('a-draw');
  });

  it('a check with no view: the ground, the magenta outline and the ring, and no line of the drawing', () => {
    const m = draw(drawRun([...frameMarks], [{ n: b3.n, status: 'not_built' }], false), b3.n);
    expect(m).toContain('class="pd-ground"');
    expect(m).toContain('class="pd-m"');
    expect(m.split('class="pu-ring').length - 1).toBe(3);
    expect(m).not.toContain('class="pd"');
  });

  it('a number with no mark renders nothing', () => {
    expect(draw(run, 4242)).toBe('');
  });

  it('writes the still page of the pair', () => {
    const cell = (inner: ReturnType<typeof h> | null, style: string) => h('div', { className: 'ev', style: { height: 164, ...(style ? { background: 'var(--board)' } : {}) } }, inner, h('span', { className: 'ev-tab' }, style || 'Drawing'));
    const pair = h('div', { className: 'pair evs' }, cell(null, 'Virtual site'), cell(h(EvidenceDrawing, { run, n: b3.n, project, win: pairWindow(picture, b3.hull, 164, 164, 0, { w: 60, h: 22 }), alt: 'The drawing' }), ''));
    shotPage('evidence', renderToStaticMarkup(pair), [
      'web/src/styles/system.css',
      'web/src/ui/draw/draw.css',
      'web/src/ui/draw/hatch.css',
      'web/src/ui/draw/paper.css',
      'web/src/ui/draw/evidence.css',
    ], { width: 340 });
  });
});

describe('EvidenceRing', () => {
  const ring = (status: string, animate = false): string =>
    renderToStaticMarkup(
      h('svg', null, h(EvidenceRing, { run: drawRun(frameMarks, [{ n: b3.n, status }]), n: b3.n, win, ...(animate ? { animate } : {}) })),
    );

  it('a finding that cannot be judged has a broken ring: dashes 16 10, 12 14, 16 10; with animate it is wiped, with no pathLength', () => {
    const m = ring('cannot_judge');
    expect(m).toContain('class="ring cj"');
    expect([...m.matchAll(/stroke-dasharray="([^"]+)"/g)].map((x) => x[1])).toEqual(['16 10', '12 14', '16 10']);
    expect(m).toContain('stroke-dashoffset="-2"');
    const a = ring('cannot_judge', true);
    expect(a.split('a-wipe-r').length - 1).toBe(3);
    expect(a).not.toContain('pathLength');
    expect(a).toContain('--d:200ms');
  });

  it('any other status: a solid ring; with animate it is drawn along its path', () => {
    const m = ring('not_built');
    expect(m).toContain('class="ring"');
    expect(m).not.toContain('stroke-dasharray');
    const a = ring('not_built', true);
    expect(a.split('a-draw').length - 1).toBe(3);
    expect(a.split('pathLength="1"').length - 1).toBe(3);
  });
});

describe('evidence.css', () => {
  const css = readFileSync(new URL('./evidence.css', import.meta.url), 'utf8');
  it('holds no colour but the tokens', () => {
    expect(css).not.toContain('#');
  });
  it('places an image by left and top, in two columns', () => {
    expect(css).toMatch(/\.evs \.ev > img \{[^}]*position: absolute/);
    expect(css).toMatch(/\.evs \{[^}]*grid-template-columns: 1fr 1fr/);
  });
});
