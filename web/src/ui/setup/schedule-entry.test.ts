import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import type { BuildingElement } from '../../../../shared/types';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { ScheduleEntry } from './ScheduleEntry';
import type { LastCheck } from './element';

const project = demoProject();
const element = (id: string): BuildingElement => {
  const e = project.elements.find((x) => x.id === id);
  if (!e) throw new Error(`no element ${id}`);
  return e;
};

function finding(status: FindingStatus, n: number, elementId: string): Finding {
  return { n, elementId, kind: 'column', label: 'Column B3', status, confidence: 0.9, note: '', severity: status === 'missing' ? 'high' : 'none', why: '', reference: '', secondLook: 'none' };
}

const render = (node: ReactElement, lang: UiLanguage = 'en'): string => renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
const entry = (id: string, last: LastCheck, lang: UiLanguage = 'en', extra: { animate?: boolean; delay?: number; checkPath?: string } = {}): string =>
  render(h(ScheduleEntry, { element: element(id), last, ...extra }), lang);

const NB: LastCheck = { kind: 'finding', finding: finding('missing', 19, 'COL-S2-B3') };
const OK: LastCheck = { kind: 'finding', finding: finding('as_designed', 18, 'COL-S2-B3') };
const EYE = 'Seen built. Position and size not checked.';
const EYE_HI = 'बना दिखा। जगह और साइज़ की जाँच नहीं हुई।';

describe('a column with a finding', () => {
  const markup = entry('COL-S2-B3', NB);

  it('draws the section, the last check as a plate, the symbols and the rows in order', () => {
    expect(markup.match(/<svg class="sec"/g)).toHaveLength(1);
    expect(markup).toContain('aria-label="Section, 230 by 450 mm, eight bars"');
    expect(markup).toContain('<span class="sr">Last check</span>');
    expect(markup).toMatch(/<span class="plate plate--nb">19<\/span>/);
    expect(markup).toContain('Not built');
    expect(markup).not.toContain('pg-eye');
    expect(markup).toContain('M25');
    expect(markup).toContain('Fe 500D');
    expect(markup).toContain('<span class="sr">Concrete</span>');
    expect(markup).toContain('<span class="sr">Steel</span>');
    const at = ['Main bars', 'Ties', 'Clear cover'].map((w) => markup.indexOf(`>${w}<`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(markup).toContain('<span class="nw">4 nos. 16 mm +</span>');
    expect(markup).toContain('<span class="nw">4 nos. 12 mm</span>');
    expect(markup).toContain('<span class="nw">40 mm</span>');
  });

  it('does not repeat the level, the size or the grid', () => {
    for (const word of ['Top level', 'Size', '+9.450', 'Grid']) expect(markup).not.toContain(word);
  });

  it('puts the plate in a link to the check when it is given a path', () => {
    const linked = entry('COL-S2-B3', NB, 'en', { checkPath: '/check/r1' });
    const tag = linked.match(/<a [^>]*>/)?.[0] ?? '';
    expect(tag).toContain('class="ent-plate"');
    expect(tag).toContain('href="/check/r1"');
    expect(tag).toContain('aria-label="19, Not built"');
    expect(markup).not.toContain('ent-plate');
  });

  it('writes the swatches of the two symbol rows', () => {
    expect(markup).toContain('class="sw-box"');
    expect(markup).toContain('class="sw-bar"');
    expect(markup).toContain('class="sw-rib"');
  });
});

describe('a pass shows the eye, in both languages', () => {
  it('english', () => {
    const markup = entry('COL-S2-B3', OK);
    expect(markup).toContain('plate plate--ok');
    expect(markup).toMatch(/<svg class="pg pg-eye[^"]*"[^>]*role="img"/);
    expect(markup).toContain(`aria-label="${EYE}"`);
    expect(markup.indexOf('plate--ok')).toBeLessThan(markup.indexOf('pg-eye'));
    expect(markup.indexOf('pg-eye')).toBeLessThan(markup.indexOf('Seen built</span>'));
  });

  it('hindi', () => {
    const markup = entry('COL-S2-B3', OK, 'hi');
    expect(markup).toContain(`aria-label="${EYE_HI}"`);
    expect(markup).toContain('बना दिखा</span>');
    for (const w of ['मुख्य सरिया', 'टाई', 'कवर', '4 नग 16 mm +', 'पिछली जाँच', 'कंक्रीट', 'स्टील']) expect(markup).toContain(w);
  });
});

describe('no last check, no line', () => {
  it.each([{ kind: 'none' }, { kind: 'notIn' }, { kind: 'noModel' }] as LastCheck[])('%j', (last) => {
    const markup = entry('COL-S2-B3', last);
    expect(markup).not.toContain('ent-last');
    expect(markup).not.toContain('plate');
    expect(markup).not.toContain('No check has been run');
    expect(markup).not.toContain('Not in the last check');
    expect(markup).toContain('class="sec"');
    expect(markup).toContain('>Main bars<');
  });
});

describe('a beam, a wall, a scaffold', () => {
  const none: LastCheck = { kind: 'none' };

  it('a beam has its own rows', () => {
    const markup = entry('BM-S1-C2-C3', none);
    const at = ['Main bars', 'Stirrups', 'Clear cover', 'Span'].map((w) => markup.indexOf(`>${w}<`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
  });

  it('a wall has no symbol rows', () => {
    const markup = entry('WAL-S0-A1-A2', none);
    expect(markup).not.toContain('ent-sym');
    for (const w of ['Masonry', 'Opening', 'Height']) expect(markup).toContain(`>${w}<`);
  });

  it('every kind of the demo project renders in both languages', () => {
    const kinds = new Map<string, BuildingElement>();
    for (const e of project.elements) if (!kinds.has(e.kind)) kinds.set(e.kind, e);
    expect(kinds.size).toBeGreaterThan(5);
    for (const e of kinds.values()) {
      for (const lang of ['en', 'hi'] as const) {
        expect(() => render(h(ScheduleEntry, { element: e, last: { kind: 'none' } }), lang)).not.toThrow();
        expect(() => render(h(ScheduleEntry, { element: e, last: { kind: 'finding', finding: finding('as_designed', 3, e.id) }, animate: true }), lang)).not.toThrow();
      }
    }
  });
});

describe('drawn in, or at once', () => {
  it('with animate the rows carry the motion and the delay adds to the base', () => {
    const markup = entry('COL-S2-B3', NB, 'en', { animate: true, delay: 1700 });
    expect(markup).toContain('--b:1700ms');
    expect(markup).toContain('a-wipe-r');
    expect(markup).toContain('--d:calc(var(--b, 0ms) + 200ms)');
  });

  it('without it nothing is drawn in', () => {
    const markup = entry('COL-S2-B3', NB);
    expect(markup).not.toContain('a-wipe-r');
    expect(markup).not.toContain('--d');
  });
});

describe('looking', () => {
  it('writes the page for a look when asked', () => {
    const column = render(h('div', { className: 'page s5 go' }, h('div', { className: 'ent-box' }, h(ScheduleEntry, { element: element('COL-S2-B3'), last: OK, checkPath: '/check/r1' }))));
    shotPage('entry', column, ['web/src/styles/system.css', 'web/src/ui/draw/hatch.css', 'web/src/ui/draw/section.css', 'web/src/ui/model.css']);
    expect(column).toContain('ent-box');
  });
});
