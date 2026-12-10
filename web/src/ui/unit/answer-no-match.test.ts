import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { UnitCheck } from '../../../../shared/unit/types';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { AnswerCannotRead, AnswerNoOrder, AnswerNotAssessed, AnswerSide } from './AnswerNoMatch';
import { PLANT, SAMPLE, checkOf, placedAt } from './testing/checks';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const CSS = ['web/src/styles/system.css', 'web/src/ui/draw/hatch.css', 'web/src/ui/draw/floor.css', 'web/src/ui/unit/answer.css'];

const noOrder = (lang: UiLanguage = 'en') => render(h(AnswerNoOrder, { check: SAMPLE.noOrder, project: PLANT }), lang);
const cannot = (check: UnitCheck, lang: UiLanguage = 'en') => render(h(AnswerCannotRead, { check, project: PLANT }), lang);
const none = (check: UnitCheck, lang: UiLanguage = 'en') => render(h(AnswerNotAssessed, { check, project: PLANT }), lang);

const timedOut = checkOf(
  { status: 'not_assessed', reason: 'timeout', failure: { outcome: 'timeout', message: 'The model took too long to answer.' } },
  placedAt('P-1'),
  'P-1',
  { outcome: null, model: '' },
);
const side: UnitCheck = { ...SAMPLE.right, outcome: 'model_only', why: 'no_serial_on_plate', proposals: [] };

/** The number of keys drawn: a key is a link or a button of class `key`. */
const keys = (m: string): string[] => m.match(/<(?:a|button)[^>]*class="key[^"]*"[^>]*>/g) ?? [];

describe('on no order', () => {
  it('draws the whole answer in red pen, the crossed level and the comparison before the rows', () => {
    const m = noOrder();
    expect(m).toContain('s7-noorder');
    expect(m).toMatch(/<span class="pu">On no order<\/span>/);
    expect(m).toContain('aria-label="Level: no order for this unit"');
    expect(m).toContain('class="pv"');
    expect(m.indexOf('class="pv"')).toBeLessThan(m.indexOf('class="rows u-rows"'));
    expect((m.match(/class="no"/g) ?? []).length).toBe(2);
  });

  it('has one key, Tell procurement, inked, and no decision', () => {
    const m = noOrder();
    expect(keys(m)).toHaveLength(1);
    expect(m).toMatch(/class="key key--ink"[\s\S]*pg-next[\s\S]*Tell procurement/);
    expect(m).not.toContain('Confirm');
    expect(m).not.toContain('False alarm');
    expect(m).not.toContain('No order line has this model or serial.');
    expect(m).not.toContain('Nearest order lines');
    expect(m).not.toContain('Planned here');
  });

  it('says the key in Hindi', () => {
    expect(noOrder('hi')).toContain('प्रोक्योरमेंट को बताएँ');
  });
});

describe('cannot read the plate, covered characters: the cells say it', () => {
  it('draws no reason line, and keeps the sentences for a screen reader', () => {
    const m = cannot(SAMPLE.hidden);
    expect(m).toContain('s7-noplate');
    expect(m).toMatch(/class="pu pu--cj"/);
    expect(m).toContain('aria-label="Plate cannot be read"');
    expect(m).not.toContain('class="u-why"');
    expect(m).toMatch(/<p class="sr">[^<]*Last characters hidden\./);
    expect((m.match(/is-hid/g) ?? []).length).toBeGreaterThanOrEqual(1);
  });

  it('has Retake alone, back to the sheet', () => {
    const m = cannot(SAMPLE.hidden);
    expect(keys(m)).toHaveLength(1);
    expect(m).toMatch(/<a href="\/units\/plant-sample\/F3" class="key key--ink"[\s\S]*?pg-retake[\s\S]*?Retake/);
    expect(cannot(SAMPLE.hidden, 'hi')).toContain('दोबारा लें');
  });
});

describe('cannot read the plate, a reason no picture carries: it is said', () => {
  it('says that no plate was found, and the next step', () => {
    const m = cannot(SAMPLE.noPlate);
    expect((m.match(/class="u-why"/g) ?? []).length).toBe(2);
    expect(m).toContain('No plate was found in the photo.');
    expect(m).toContain('Aim the centre mark at the plate. Take the photo again.');
    expect(m).not.toContain('class="pv"');
    expect(m).not.toContain('Nothing was matched.');
  });

  it('says it in Hindi', () => {
    const m = cannot(SAMPLE.noPlate, 'hi');
    expect(m).toContain('फ़ोटो में कोई प्लेट नहीं मिली।');
    expect(m).toContain('बीच का निशान प्लेट पर रखें। फ़ोटो फिर से लें।');
  });

  it('says glare in two lines and draws the cells of the model that was read', () => {
    const m = cannot(SAMPLE.glare);
    expect((m.match(/class="u-why"/g) ?? []).length).toBe(2);
    expect(m).toContain('class="pv"');
    expect(m).toContain('WC-350-A'.slice(0, 1));
    expect(m).not.toContain('Nothing was matched.');
  });
});

describe('a plate nobody assessed', () => {
  it('draws the word with the broken underline, no mark, the reason, the rows and no key', () => {
    const m = none(SAMPLE.noModel);
    expect(m).toContain('s7-none');
    expect((m.match(/<h1/g) ?? []).length).toBe(1);
    expect(m).toMatch(/<span class="pu pu--cj">Not assessed<\/span>/);
    expect(m).not.toContain('u-mark');
    expect(m).toMatch(/class="u-why"[^>]*>No AI model is connected\./);
    expect(m).toContain('class="rows u-rows"');
    expect(m).toContain('P-1');
    expect(keys(m)).toHaveLength(0);
  });

  it('says the reason in Hindi', () => {
    expect(none(SAMPLE.noModel, 'hi')).toContain('कोई AI मॉडल नहीं जुड़ा है।');
  });

  it("gives the provider's sentence in English, and offers to check again", () => {
    const m = none(timedOut);
    expect(m).toContain('<p class="u-why" lang="en">The model took too long to answer.</p>');
    expect(keys(m)).toHaveLength(1);
    expect(m).toMatch(/pg-retake[\s\S]*?Check again/);
  });
});

describe('a side answer', () => {
  it('says its English sentence, marked English, under the feature name', () => {
    const m = render(h(AnswerSide, { check: side, project: PLANT }));
    expect(m).toContain('s7-side');
    expect(m).toContain('<p class="u-why" lang="en">This model is on an order line. The plate shows no serial to tell units apart.</p>');
    expect(keys(m)).toHaveLength(0);
  });
});

describe('every state draws in both languages', () => {
  const screens: [string, (lang: UiLanguage) => string][] = [
    ['no order', noOrder],
    ['hidden', (l) => cannot(SAMPLE.hidden, l)],
    ['no plate', (l) => cannot(SAMPLE.noPlate, l)],
    ['glare', (l) => cannot(SAMPLE.glare, l)],
    ['no model', (l) => none(SAMPLE.noModel, l)],
    ['timeout', (l) => none(timedOut, l)],
    ['side', (l) => render(h(AnswerSide, { check: side, project: PLANT }), l)],
  ];
  for (const [name, draw] of screens) {
    it(`${name}: one heading, in English and in Hindi`, () => {
      for (const lang of ['en', 'hi'] as const) {
        const m = draw(lang);
        expect((m.match(/<h1/g) ?? []).length).toBe(1);
      }
    });
  }
});

describe('still pages', () => {
  it('writes noorder and noplate when DRAW_SHOT_DIR is set', () => {
    shotPage('noorder', noOrder(), CSS);
    shotPage('noplate', cannot(SAMPLE.hidden), CSS);
  });
});
