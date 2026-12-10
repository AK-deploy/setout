import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { SAMPLE, PLANT } from './testing/checks';
import { UnitDrawing, UnitSheet, drawingLabel } from './UnitSheet';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const sheet = (check = SAMPLE.right, over: { details?: boolean } = {}) =>
  h(UnitSheet, { check, title: 'Right unit, right place', className: 's7-right', head: h('h1', null, 'H'), drawing: h('i', null, 'D'), ...over });

describe('one sheet, the title block names the room, the job and the sheet', () => {
  it('writes the sheet class, the head, the title block and its mark in English', () => {
    const m = render(sheet());
    expect(m.startsWith('<div class="page s7 s7-right">')).toBe(true);
    expect(m).toContain('<div class="u-top" data-outcome="right_unit_right_place"><h1>H</h1></div>');
    expect(m).toContain('<p class="t1">Level 3 plant room</p>');
    expect(m).toContain('<p class="t2">Plant building, sample job</p>');
    expect(m).toMatch(/class="m"[^>]*aria-label="Sheet F3"[^>]*>F3</);
    expect(m).toMatch(/<a href="\/units\/plant-sample\/F3" class="tb-back"/);
    expect(m).not.toContain('class="hdr"');
    expect(m).not.toContain('class="lang"');
    expect(m).not.toContain('class="phone"');
  });

  it('writes the same in Hindi', () => {
    const m = render(sheet(), 'hi');
    expect(m).toContain('<p class="t1">लेवल 3 प्लांट रूम</p>');
    expect(m).toContain('<p class="t2">प्लांट बिल्डिंग, सैंपल जॉब</p>');
    expect(m).toMatch(/aria-label="शीट F3"[^>]*>F3</);
  });
});

describe('a place that cannot be stated still names the room of its sheet', () => {
  const lost = (over: { project?: typeof PLANT } = {}) =>
    h(UnitSheet, { check: SAMPLE.noSheet, title: 'Cannot place', className: 's7-cannot', head: h('h1', null, 'H'), drawing: h('i', null, 'D'), ...over });
  it('takes the room of the floor sheet the check was taken at', () => {
    expect(render(lost({ project: PLANT }))).toContain('<p class="t1">Level 3 plant room</p>');
    expect(render(lost({ project: PLANT }), 'hi')).toContain('<p class="t1">लेवल 3 प्लांट रूम</p>');
  });
  it('says Unit check when the project is not loaded', () => {
    expect(render(lost())).toContain('<p class="t1">Unit check</p>');
  });
});

describe('Details is one press away, off the main path', () => {
  it('ends the panel with the row that opens the record', () => {
    const m = render(sheet());
    expect(m).toContain('<a href="/unit/u1?show=record" class="u-details">');
    const row = m.slice(m.indexOf('<a href="/unit/u1?show=record"'));
    expect(row.slice(0, row.indexOf('</a>'))).toMatch(/pg-doc[\s\S]*Details/);
    expect(m.indexOf('class="u-details"')).toBeGreaterThan(m.indexOf('<section class="panel">'));
    expect(m.indexOf('class="u-details"')).toBeLessThan(m.indexOf('<footer class="tb">'));
    expect(render(sheet(), 'hi')).toMatch(/class="u-details"[\s\S]*ब्योरा/);
  });

  it('has no row with details={false}', () => {
    expect(render(sheet(SAMPLE.right, { details: false }))).not.toContain('u-details');
  });
});

describe('the drawing: the pad drawing when the check was placed, else the photograph', () => {
  it('draws the floor sheet, named for the person who cannot see it', () => {
    const m = render(h(UnitDrawing, { check: SAMPLE.right, project: PLANT }));
    expect(m).toContain('class="u-draw"');
    expect(m).toMatch(/<svg class="fsheet keep[ "]/);
    expect(m).toContain('Floor sheet F3. The unit stands on pad P-1; the aim mark is on it.');
    expect(render(h(UnitDrawing, { check: SAMPLE.right, project: PLANT }), 'hi')).toContain('फ़्लोर शीट F3। यूनिट पैड P-1 पर है; निशाना उसी पर है।');
  });

  it('names the pad and the sheet where a unit planned elsewhere belongs', () => {
    const m = render(h(UnitDrawing, { check: SAMPLE.elsewhere, project: PLANT }));
    expect(m).toContain('Floor sheet F3. The unit stands on pad P-1; it is planned on pad P-2, sheet F4.');
  });

  it('shows the photograph with no project, and for a check with no sheet', () => {
    for (const m of [render(h(UnitDrawing, { check: SAMPLE.right })), render(h(UnitDrawing, { check: SAMPLE.noSheet, project: PLANT }))]) {
      expect(m).toContain('class="u-photo pic"');
      expect(m).toContain('<figure>');
      expect(m).not.toContain('fsheet');
    }
  });

  it('labels only a place stated on a floor sheet', () => {
    const t = (en: string) => en;
    expect(drawingLabel(SAMPLE.noSheet, t)).toBe('');
  });
});

describe('a check with no sheet known has no mark cell', () => {
  it('draws the unit check as the room and leads back to the start', () => {
    const check = { ...SAMPLE.noSheet, anchorId: undefined };
    const m = render(sheet(check));
    expect(m).not.toContain('tb-mark');
    expect(m).toContain('<p class="t1">Unit check</p>');
    expect(m).toContain('href="/"');
    expect(render(sheet(check), 'hi')).toContain('<p class="t1">यूनिट की जाँच</p>');
  });
});
