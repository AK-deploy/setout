import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark, RunView } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';
import { LanguageProvider } from '../../lib/i18n';
import type { Project } from '../../../../shared/types';
import { DesignLines } from './DesignLines';
import type { OutlineMark } from './design';
import { hullPoints } from './picture';
import { shotPage } from './testing/shot';
import { PictureCaption } from './PictureCaption';
import { RingThumb } from './RingThumb';
import { RunPicture, type RunPictureProps } from './RunPicture';

vi.mock('./useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:photo' }) }));

const hullOf = (n: number): Mark['hull'] => [
  [0.05 + n * 0.1, 0.2],
  [0.12 + n * 0.1, 0.2],
  [0.12 + n * 0.1, 0.5],
  [0.05 + n * 0.1, 0.5],
];

const demo = demoProject();
/** The marks are the demo project's elements, numbered in their order. */
const idOf = (n: number): string => demo.elements[n - 1]!.id;

function mark(n: number, depth?: number): Mark {
  return { n, elementId: idOf(n), box: [0.05 + n * 0.1, 0.2, 0.12 + n * 0.1, 0.5], hull: hullOf(n), area: 0.02, ...(depth !== undefined ? { depth } : {}) };
}

function finding(n: number): Finding {
  return { n, elementId: idOf(n), kind: 'column', label: `Column ${n}`, status: 'missing', confidence: 0.5, note: '', severity: 'low', why: '', reference: '', secondLook: 'not_needed' } as unknown as Finding;
}

const view: RunView = { focalPx: 1248, atM: 19, eye: [-4.5, 21.5], towards: [0.503, -0.864] };
const project = { elements: demo.elements } as Pick<Project, 'elements'>;
const five = [1, 2, 3, 4, 5];

function run(over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'r1',
    anchorId: 'P1',
    source: 'upload',
    width: 1200,
    height: 900,
    images: { photo: '/api/checks/r1/image/photo', design: '/api/checks/r1/image/design' },
    marks: demo.elements.map((_, i) => mark(i + 1, 10 + i)),
    findings: five.map(finding),
    view,
    ...over,
  } as unknown as CheckRun;
}

function draw(r: CheckRun, props: Partial<RunPictureProps> = {}): string {
  const all: RunPictureProps = { run: r, need: five, labelFor: (f) => `Finding ${f.n}`, alt: 'The photograph', width: 360, ...props };
  return renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(RunPicture, all) }));
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('RunPicture', () => {
  it('an upload with five numbers: five plates, no button, no scale bar, no design, the photograph in colour', () => {
    const markup = draw(run(), { project });
    expect(count(markup, 'class="pu-plate"')).toBe(5);
    expect(markup).not.toContain('pic-toggle');
    expect(markup).not.toContain('scalebar');
    expect(markup).not.toContain('data-avoid');
    expect(markup).not.toContain('Show the drawing');
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('pu-design');
    expect(markup).not.toContain('pu-grey');
    expect(markup).toContain('class="pic draw-frame');
  });

  it('a virtual run has rings with no mask stroke and no scale bar', () => {
    const markup = draw(run({ source: 'virtual' }));
    expect(markup).toContain('stroke-width="0"');
    expect(markup).not.toContain('scalebar');
  });

  it("design 'toggle' draws the design only when the caller says shown", () => {
    expect(draw(run(), { project })).not.toContain('pu-design');
    expect(draw(run(), { project, shown: false })).not.toContain('pu-design');
    expect(draw(run(), { project, shown: true })).toContain('pu-design');
  });

  it("design 'toggle' and shown: the photograph grey, the merged outline of each storey laid from the left in 320 ms", () => {
    const plain = draw(run(), { project });
    const markup = draw(run(), { project, shown: true });
    expect(markup).toContain('class="is-grey pu-grey"');
    expect(markup).toContain('class="pu-design dr a-wipe-r"');
    expect(markup).toContain('--t:320ms');
    expect(count(markup, 'class="pu-merge-case"')).toBe(3);
    expect(count(markup, 'class="pu-merge-core"')).toBe(3);
    expect(markup.indexOf('class="pu-merge-core"')).toBeGreaterThan(markup.lastIndexOf('class="pu-merge-case"'));
    expect(count(markup, '<mask') - count(plain, '<mask')).toBe(6);
    expect(markup).not.toContain('class="pu-casing"');
  });

  it('with no project, no view or design off there is no design and the photograph stays in colour', () => {
    for (const markup of [
      draw(run(), { shown: true }),
      draw(run({ view: undefined }), { project, shown: true }),
      draw(run(), { project, design: 'off', shown: true }),
      draw(run(), { project }),
    ]) {
      expect(markup).not.toContain('pu-design');
      expect(markup).not.toContain('is-grey');
      expect(markup).not.toContain('pu-grey');
    }
  });

  it("design 'on' with nothing in need draws the design and no plates", () => {
    const markup = draw(run(), { need: [], design: 'on', project });
    expect(markup).toContain('pu-design');
    expect(markup).not.toContain('a-wipe-r');
    expect(markup).not.toContain('pu-plate');
  });

  it('a check with no model: the storeys come from the project, none without it', () => {
    const bare = run({ findings: [] });
    expect(count(draw(bare, { need: [], design: 'on', project }), 'class="pu-merge-case"')).toBe(3);
    expect(draw(bare, { need: [], design: 'on' })).not.toContain('pu-design');
  });

  it("'start' plots the storeys from 1100 ms, 550 ms apart, and closes the ring from 2800 ms", () => {
    const markup = draw(run(), { project, design: 'on', animate: 'start', need: [1] });
    expect(markup).toContain('a-draw');
    expect(markup).toContain('--d:1100ms');
    expect(markup).toContain('--d:1650ms');
    expect(markup).toContain('--d:2200ms');
    expect(markup).toContain('--d:2800ms');
    expect(markup).toContain('--t:400ms');
    expect(markup).toContain('--d:3200ms');
    expect(markup).not.toContain('a-wipe-r"');
  });

  it('animate: the plates land; without it none do', () => {
    expect(draw(run(), { animate: true })).toContain('a-land');
    expect(draw(run())).not.toContain('a-land');
  });

  it('rings only what the caller lists', () => {
    const markup = draw(run(), { need: [2, 4] });
    expect(count(markup, 'class="pu-plate"')).toBe(2);
  });

  it('passes its class to the frame', () => {
    expect(draw(run(), { className: 'pic--x' })).toContain('pic--x');
  });
});

describe('DesignLines', () => {
  const box = (x: number, w: number): OutlineMark['hull'] => [[x, 0.2], [x + w, 0.2], [x + w, 0.8], [x, 0.8]];
  const marks: OutlineMark[] = [1, 2, 3].map((n) => ({ n, kind: 'column', hull: box(n * 0.2, 0.05), depth: 10 - n }));
  const svg = (props: Partial<Parameters<typeof DesignLines>[0]> = {}): string =>
    renderToStaticMarkup(h('svg', null, h(DesignLines, { marks, imgW: 360, imgH: 270, ...props })));

  it('without storeys draws the two groups of today, mitred', () => {
    const markup = svg();
    expect(markup).toContain('class="pu-casing"');
    expect(markup).toContain('class="pu-core"');
    expect(markup).toContain('stroke-linejoin="miter"');
    expect(markup).not.toContain('round');
    expect(markup).not.toContain('pu-merge');
  });

  it('with storeys draws a casing group and a core group each storey, a mark in no list not at all', () => {
    const markup = svg({ storeys: [[1, 2], [3]] });
    expect(count(markup, 'class="pu-merge-case"')).toBe(2);
    expect(count(markup, 'class="pu-merge-core"')).toBe(2);
    const groups = markup.split('<g class="pu-merge-case"').slice(1);
    expect(count(groups[0]!.split('</g>')[0]!, '<polygon')).toBe(2);
    expect(count(groups[1]!.split('</g>')[0]!, '<polygon')).toBe(1);
    expect(svg({ storeys: [[1]] })).not.toContain(hullPoints(marks[1]!.hull, 360, 270));
    expect(markup.indexOf('class="pu-merge-core"')).toBeGreaterThan(markup.lastIndexOf('class="pu-merge-case"'));
  });
});

describe('draw.css', () => {
  const css = readFileSync(resolve(process.cwd(), 'web/src/ui/draw/draw.css'), 'utf8');
  const rule = (sel: string): string => css.match(new RegExp(`^${sel.replace(/[.>]/g, '\\$&')} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';

  it('the casing and the core are mitred and 5 and 2.5 px, the merge lines 10 and 7.5 px', () => {
    expect(rule('.pu-casing')).toMatch(/stroke-width: 5px/);
    expect(rule('.pu-casing')).toMatch(/stroke-linejoin: miter/);
    expect(rule('.pu-core')).toMatch(/stroke-width: 2\.5px/);
    expect(rule('.pu-core')).toMatch(/stroke-linejoin: miter/);
    expect(rule('.pu-merge-case')).toMatch(/stroke-width: 10px/);
    expect(rule('.pu-merge-core')).toMatch(/stroke-width: 7\.5px/);
    expect(count(css, '.pu-grey {')).toBe(1);
    expect(css).not.toMatch(/stroke-line(join|cap): round/);
  });

  it('the frame places its image by left and top', () => {
    expect(css).toContain('.pic.draw-frame > img');
    expect(rule('.pic.draw-frame > img')).toMatch(/position: absolute/);
  });
});

describe('the drawing as a still page', () => {
  it('writes drawing.html when DRAW_SHOT_DIR is set: three storeys of three columns joined by two beams', () => {
    const marks: OutlineMark[] = [];
    const storeys: number[][] = [];
    const W = 360, H = 270;
    for (let s = 0; s < 3; s++) {
      const top = 0.08 + s * 0.3, bottom = top + 0.26;
      const list: number[] = [];
      for (let c = 0; c < 3; c++) {
        const n = marks.length + 1;
        const x = 0.14 + c * 0.3;
        marks.push({ n, kind: 'column', hull: [[x, top], [x + 0.04, top], [x + 0.04, bottom], [x, bottom]] });
        list.push(n);
      }
      for (let b = 0; b < 2; b++) {
        const n = marks.length + 1;
        const x = 0.13 + b * 0.3;
        marks.push({ n, kind: 'beam', hull: [[x, top], [x + 0.32, top], [x + 0.32, top + 0.05], [x, top + 0.05]] });
        list.push(n);
      }
      storeys.push(list);
    }
    const inner = renderToStaticMarkup(h('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, style: { display: 'block', background: 'var(--board)' } }, h(DesignLines, { marks, imgW: W, imgH: H, storeys })));
    shotPage('drawing', inner, ['web/src/ui/draw/draw.css']);
    expect(count(inner, 'class="pu-merge-case"')).toBe(3);
  });
});

describe('PictureCaption', () => {
  const say = (p: { lines: readonly string[]; tight?: boolean }): string => renderToStaticMarkup(h(PictureCaption, p));

  it('gives nothing without lines', () => {
    expect(say({ lines: [], tight: true })).toBe('');
  });

  it('keeps the plain markup without tight', () => {
    expect(say({ lines: ['One. Two.'] })).toBe('<ul class="capband"><li>One. Two.</li></ul>');
  });

  it('tight puts each sentence in a span, the space outside', () => {
    expect(say({ lines: ['One. Two.', 'Three.'], tight: true })).toBe(
      '<ul class="capband capband--tight"><li><span>One.</span> <span>Two.</span></li><li><span>Three.</span></li></ul>',
    );
  });

  it('carries no class for a virtual picture: the virtual site has no band', () => {
    expect(say({ lines: ['One.'], tight: true })).not.toContain('capband--sim');
  });
});

describe('RingThumb', () => {
  it('draws two polygons per number, no plates and no link', () => {
    const markup = renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(RingThumb, { run: run(), need: [1, 3], width: 120, alt: 'Photo' }) }));
    expect(count(markup, '<polygon')).toBe(4);
    expect(markup).not.toContain('<a');
    expect(markup).toContain('width:120px;height:90px');
    expect(markup).toContain('aria-hidden="true"');
  });
});
