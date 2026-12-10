import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { ResultFigure, RunLine } from './parts';
import type { RunPictureProps } from '../draw/RunPicture';

/** What the picture was asked for, in the order it was drawn. */
const asked: RunPictureProps[] = [];
vi.mock('../draw/RunPicture', async (original) => {
  const real = await original<typeof import('../draw/RunPicture')>();
  return {
    ...real,
    RunPicture: (props: RunPictureProps) => {
      asked.push(props);
      return real.RunPicture(props);
    },
  };
});

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

let counter = 0;
function finding(status: FindingStatus, over: Partial<Finding> = {}): Finding {
  counter += 1;
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n: counter,
    elementId: `E${counter}`,
    kind: 'column',
    label: `Column B${counter} · second floor`,
    status,
    confidence: status === 'not_assessed' ? 0 : 0.95,
    note: '',
    severity: deviation ? 'high' : 'none',
    why: '',
    reference: '',
    secondLook: 'none',
    ...over,
  };
}

describe('the model line', () => {
  it('is three spans: the model, the time and the cost', () => {
    const run = { model: 'gemini-3.5-flash', durationMs: 96000, costInr: 3.97 } as CheckRun;
    expect(render(h(RunLine, { run }))).toBe('<p class="quiet"><span>gemini-3.5-flash</span><span>96 s</span><span>₹3.97</span></p>');
  });
});

describe('the figure of a check', () => {
  const mark = (n: number, depth?: number): Mark => ({ n, elementId: `E${n}`, box: [0.55, 0.3, 0.58, 0.37], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.02, ...(depth !== undefined ? { depth } : {}) });
  const figureRun = (over: Partial<CheckRun> = {}): CheckRun =>
    ({
      id: 'x',
      anchorId: 'P1',
      projectId: 'shanti-a',
      source: 'upload',
      mode: 'live',
      model: 'gemini-3.5-flash',
      durationMs: 96000,
      costInr: 3.97,
      width: 1200,
      height: 900,
      marks: [mark(51, 10)],
      findings: [finding('missing', { n: 51 })],
      images: { photo: '/api/checks/x/image/photo', design: '/api/checks/x/image/design' },
      view: { focalPx: 1800, atM: 19.2, eye: [4, -3], towards: [0, 1], outlineErrorCm: 16.9 },
      ...over,
    }) as unknown as CheckRun;
  const figure = (r: CheckRun, props: Partial<Parameters<typeof ResultFigure>[0]> = {}): string => {
    asked.length = 0;
    return render(h(ResultFigure, { run: r, need: [51], ...props }));
  };
  const lines = (markup: string): string[] => [...markup.matchAll(/<li>(.*?)<\/li>/g)].map((m) => (m[1] ?? '').replace(/<[^>]*>/g, ''));

  it('an upload made with a model: the picture, the band, then the quiet line with the control', () => {
    const markup = figure(figureRun());
    const at = (needle: string) => markup.indexOf(needle);
    expect(at('class="pic')).toBeGreaterThan(-1);
    expect(at('class="pic')).toBeLessThan(at('<ul class="capband capband--tight">'));
    expect(at('<ul class="capband capband--tight">')).toBeLessThan(at('<div class="quiet-line">'));
    expect(lines(markup)).toEqual(['Outlines within about 17 cm at 19 m.']);
    expect(markup).toContain('<div class="quiet-line"><p class="quiet"><span>gemini-3.5-flash</span><span>96 s</span><span>₹3.97</span></p><button type="button" class="ctl" aria-pressed="false">Show the drawing</button></div>');
    const pic = markup.slice(markup.indexOf('class="pic'), markup.indexOf('<figcaption'));
    expect(pic).not.toContain('<button');
    expect(pic).not.toContain('scalebar');
    expect(asked[0]?.design ?? 'toggle').toBe('toggle');
    expect(asked[0]?.shown).toBe(false);
  });

  it('puts the source first in the quiet line when it is given', () => {
    expect(figure(figureRun(), { source: 'Uploaded photo' })).toContain('<p class="quiet"><span>Uploaded photo</span><span>gemini-3.5-flash</span>');
  });

  it('a virtual check with the view\'s own figure: no band at all, and the quiet line', () => {
    const virtual = figureRun({ source: 'virtual', view: { focalPx: 1800, atM: 19.2, eye: [4, -3], towards: [0, 1], photoErrorCm: 16.9 } } as Partial<CheckRun>);
    const markup = figure(virtual);
    expect(markup).not.toContain('capband');
    expect(lines(markup)).toEqual([]);
    expect(markup).toContain('<div class="quiet-line">');
  });

  it('a virtual check with no figure has no band either', () => {
    const virtual = figureRun({ source: 'virtual', view: { focalPx: 1800, atM: 19.2, eye: [4, -3], towards: [0, 1] } } as Partial<CheckRun>);
    expect(figure(virtual)).not.toContain('capband');
    expect(lines(figure(virtual))).toEqual([]);
  });

  it('with no model: no quiet line, the drawing is asked for and the project is given to the picture', () => {
    const none = figureRun({ mode: 'standin', model: 'none', marks: [mark(1, 10)], findings: [] } as Partial<CheckRun>);
    const project = demoProject();
    const markup = figure(none, { need: [], design: 'on', project });
    expect(markup).not.toContain('quiet-line');
    expect(asked[0]?.design).toBe('on');
    expect(asked[0]?.project).toBe(project);
  });

  it('a run whose marks have no depth has the quiet line and no control', () => {
    const markup = figure(figureRun({ marks: [mark(51)] }));
    expect(markup).toContain('<div class="quiet-line"><p class="quiet">');
    expect(markup).not.toContain('class="ctl"');
  });

  it('the phone picture is tall, at least 250, and the caption is marked as the end of a result with no rows', () => {
    const markup = figure(figureRun(), { phone: true, tall: true, end: true });
    expect(markup).toContain('class="pic draw-frame pic--tall"');
    expect(asked[0]?.className).toBe('pic--tall');
    expect(asked[0]?.minH).toBe(250);
    expect(asked[0]?.maxH).toBe(250);
    expect(markup).toContain('<figcaption data-room-end="">');
    expect(figure(figureRun())).not.toContain('data-room-end');
  });

  it('says the control in Hindi', () => {
    expect(render(h(ResultFigure, { run: figureRun(), need: [51] }), 'hi')).toContain('ड्रॉइंग दिखाएँ');
  });
});
