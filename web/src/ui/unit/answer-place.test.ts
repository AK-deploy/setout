import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CANNOT_PLACE_REASONS, type Place } from '../../../../shared/place/place';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { AnswerCannotPlace, AnswerPad, AnswerReading } from './AnswerPlace';
import { PLANT, SAMPLE } from './testing/checks';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

/** The text of the page's h1, with its line spans folded to single spaces. */
const headOf = (markup: string): string => (/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(markup)?.[1] ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

const count = (text: string, part: string): number => text.split(part).length - 1;

describe('no sheet in the photo: the picture says it', () => {
  const m = render(h(AnswerCannotPlace, { check: SAMPLE.noSheet, project: PLANT }));

  it('has the answer with its broken underline and the level with no reading', () => {
    expect(m).toContain('s7-cannot');
    expect(count(m, '<h1')).toBe(1);
    expect(m).toMatch(/<h1[^>]*>[\s\S]*class="pu pu--cj"[^>]*>Cannot place</);
    expect(m).toContain('aria-label="Level: no reading"');
    expect(render(h(AnswerCannotPlace, { check: SAMPLE.noSheet, project: PLANT }), 'hi')).toContain('जगह तय नहीं हो सकी');
  });

  it('draws the photograph with the broken-line sheet, named, and no reason line', () => {
    expect(m).toContain('class="gsh"');
    expect(m).toContain('aria-label="No floor sheet is in this photo. Step back until the unit and the sheet are both in the frame."');
    expect(m).not.toContain('class="u-why"');
  });

  it('puts the unit row before the comparison, and Retake alone', () => {
    expect(m).toContain('CH-01');
    expect(m.indexOf('CH-01')).toBeLessThan(m.indexOf('class="pv"'));
    expect(m).toMatch(/href="\/units\/plant-sample\/F3"[^>]*>[\s\S]*Retake/);
    expect(count(m, 'class="key')).toBe(1);
  });
});

describe('between two pads: the photograph and its reason', () => {
  const m = render(h(AnswerCannotPlace, { check: SAMPLE.between, project: PLANT }));
  it('has the reason lines, then the plate half as its own line', () => {
    expect(m).not.toContain('gsh');
    const why = m.slice(m.indexOf('class="u-why"'));
    expect(why).toContain('P-1');
    expect(why).toContain('P-3');
    expect(count(m, 'class="u-why"')).toBeGreaterThanOrEqual(3);
    expect(m).toContain('Not assessed. No AI model is connected.');
    expect(m.indexOf('Not assessed. No AI model is connected.')).toBeGreaterThan(m.indexOf('P-3'));
    expect(m.indexOf('<h1')).toBeLessThan(m.indexOf('class="u-why"'));
  });
});

describe('a pad with nothing asked of its plate', () => {
  const m = render(h(AnswerPad, { check: SAMPLE.pad, project: PLANT }));
  it('names the pad and its level and draws no mark', () => {
    expect(count(m, '<h1')).toBe(1);
    expect(headOf(m)).toBe('Pad P-3, Level 3');
    expect(headOf(render(h(AnswerPad, { check: SAMPLE.pad, project: PLANT }), 'hi'))).toBe('पैड P-3, लेवल 3');
    expect(m).not.toContain('u-mark');
    expect(m).toContain('s7-pad');
  });
  it('draws the pad hot with no unit box, and the planned rows', () => {
    expect(m).toContain('fs-pad is-hot');
    expect(m).toContain('G-01');
    expect(m).toContain('D-017');
    expect(m).toContain('Check a unit');
    expect(m).toMatch(/href="\/units\/plant-sample\/F3"/);
    expect(m).not.toContain('No model call.');
    expect(m).not.toContain('Planned here');
  });
});

describe('while the plate is being read', () => {
  const m = render(h(AnswerReading, { check: SAMPLE.reading, project: PLANT }));
  it('names the pad and shows the wait, with no answer', () => {
    expect(m).toContain('s7-reading');
    expect(headOf(m)).toBe('Pad P-1, Level 3');
    expect(m).not.toContain('u-mark');
    expect(m).not.toContain('class="key');
    expect(m).not.toContain('u-details');
    expect(m).toContain('class="u-wait"');
    expect(m).toMatch(/role="status"[^>]*>Checking</);
    expect(render(h(AnswerReading, { check: SAMPLE.reading, project: PLANT }), 'hi')).toContain('जाँच चल रही है');
    expect(m).not.toContain('Right unit');
    expect(m).not.toContain('class="ok"');
  });
});

describe('every reason a place cannot be stated draws', () => {
  for (const reason of CANNOT_PLACE_REASONS) {
    it(reason, () => {
      const place = { status: 'cannot_place', reason, sheet: 'F3', level: 3, pads: ['P-1', 'P-3'] } as Place;
      const check = { ...SAMPLE.between, place };
      for (const lang of ['en', 'hi'] as const) {
        const m = render(h(AnswerCannotPlace, { check, project: PLANT }), lang);
        expect(count(m, '<h1')).toBe(1);
        if (reason === 'no_sheet_in_view') expect(m).toContain('class="gsh"');
        else {
          expect(m).not.toContain('class="gsh"');
          expect(count(m, 'class="u-why"')).toBeGreaterThanOrEqual(1);
        }
      }
    });
  }
});

describe('a still page to look at', () => {
  it('writes cannot.html when DRAW_SHOT_DIR is set', () => {
    const markup = render(h(AnswerCannotPlace, { check: SAMPLE.noSheet, project: PLANT }));
    shotPage('cannot', markup, ['web/src/styles/system.css', 'web/src/ui/draw/hatch.css', 'web/src/ui/draw/floor.css', 'web/src/ui/unit/answer.css']);
    expect(markup.length).toBeGreaterThan(0);
  });
});
