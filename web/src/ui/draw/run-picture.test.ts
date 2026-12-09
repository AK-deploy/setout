import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark, RunView } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import { LanguageProvider } from '../../lib/i18n';
import type { Project } from '../../../../shared/types';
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

function mark(n: number, depth?: number): Mark {
  return { n, elementId: `E${n}`, box: [0.05 + n * 0.1, 0.2, 0.12 + n * 0.1, 0.5], hull: hullOf(n), area: 0.02, ...(depth !== undefined ? { depth } : {}) };
}

function finding(n: number): Finding {
  return { n, elementId: `E${n}`, kind: 'column', label: `Column ${n}`, status: 'missing', confidence: 0.5, note: '', severity: 'low', why: '', reference: '', secondLook: 'not_needed' } as unknown as Finding;
}

const view: RunView = { focalPx: 1800, atM: 6, eye: [4, -3], towards: [0, 1], outlineErrorCm: 12 };
const five = [1, 2, 3, 4, 5];

function run(over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'r1',
    anchorId: 'P1',
    source: 'upload',
    width: 1200,
    height: 900,
    images: { photo: '/api/checks/r1/image/photo', design: '/api/checks/r1/image/design' },
    marks: five.map((n) => mark(n, 10 + n)),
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
  it('an upload with five numbers: five plates, no button, no scale bar, no design', () => {
    const markup = draw(run());
    expect(count(markup, 'class="pu-plate"')).toBe(5);
    expect(markup).not.toContain('pic-toggle');
    expect(markup).not.toContain('scalebar');
    expect(markup).not.toContain('data-avoid');
    expect(markup).not.toContain('Show the drawing');
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('pu-design');
  });

  it('a virtual run has rings with no mask stroke and no scale bar', () => {
    const markup = draw(run({ source: 'virtual' }));
    expect(markup).toContain('stroke-width="0"');
    expect(markup).not.toContain('scalebar');
  });

  it("design 'toggle' draws the design only when the caller says shown", () => {
    expect(draw(run())).not.toContain('pu-design');
    expect(draw(run(), { shown: false })).not.toContain('pu-design');
    expect(draw(run(), { shown: true })).toContain('pu-design');
  });

  it('marks with no depth never draw the design', () => {
    const markup = draw(run({ marks: five.map((n) => mark(n)) }), { shown: true });
    expect(markup).not.toContain('pu-design');
  });

  it("design 'on' with nothing in need draws the design and no plates", () => {
    const markup = draw(run(), { need: [], design: 'on' });
    expect(markup).toContain('pu-design');
    expect(markup).not.toContain('pu-plate');
  });

  it("design 'off' draws no design, even when shown", () => {
    expect(draw(run(), { design: 'off', shown: true })).not.toContain('pu-design');
  });

  it('a check with no model: one outline for each mark when the project is given, none without it', () => {
    const project = { elements: five.map((n) => ({ id: `E${n}`, kind: 'column' })) } as unknown as Pick<Project, 'elements'>;
    const bare = run({ findings: [] });
    const withProject = draw(bare, { need: [], design: 'on', project });
    expect(count(withProject, '<polygon')).toBe(five.length);
    expect(withProject).toContain('pu-design');
    expect(count(draw(bare, { need: [], design: 'on' }), '<polygon')).toBe(0);
  });

  it('rings only what the caller lists', () => {
    const markup = draw(run(), { need: [2, 4] });
    expect(count(markup, 'class="pu-plate"')).toBe(2);
  });

  it('passes its class to the frame', () => {
    expect(draw(run(), { className: 'pic--x' })).toContain('pic--x');
  });
});

describe('PictureCaption', () => {
  const say = (p: { lines: readonly string[]; tight?: boolean; sim?: boolean }): string => renderToStaticMarkup(h(PictureCaption, p));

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

  it('sim adds capband--sim', () => {
    expect(say({ lines: ['One.'], tight: true, sim: true })).toContain('class="capband capband--tight capband--sim"');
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
