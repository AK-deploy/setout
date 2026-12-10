import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UNIT_ANSWER } from '../../../../shared/words';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { AnswerHead, AnswerMark, EndMark, answerLines, type AnswerKind } from './AnswerHead';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const KINDS: AnswerKind[] = ['right', 'elsewhere', 'noOrder', 'noPlate', 'cannot'];
const NAMES_HI: Record<AnswerKind, string> = {
  right: 'लेवल: यूनिट अपनी तय जगह पर है',
  elsewhere: 'लेवल: यूनिट अपनी तय जगह पर नहीं है',
  cannot: 'लेवल: कोई रीडिंग नहीं',
  noOrder: 'लेवल: इस यूनिट का कोई ऑर्डर नहीं',
  noPlate: 'प्लेट पढ़ी नहीं जा सकी',
};

describe('answer lines', () => {
  it('breaks at the comma', () => {
    expect(answerLines('Right unit, right place')).toEqual(['Right unit,', 'right place']);
    expect(answerLines('सही मॉडल, प्लान में दूसरी जगह')).toEqual(['सही मॉडल,', 'प्लान में दूसरी जगह']);
    expect(answerLines('On no order')).toEqual(['On no order']);
  });
});

describe('the faulty half', () => {
  it('is in red pen, a right answer is plain', () => {
    const right = render(h(AnswerHead, { words: 'Right unit, right place', kind: 'right' }));
    expect(right.match(/<h1 class="t-answer">/g)).toHaveLength(1);
    expect(right.match(/class="l"/g)).toHaveLength(2);
    expect(right).not.toContain('class="pu');

    const last = render(h(AnswerHead, { words: 'Right model, planned elsewhere', kind: 'elsewhere', pen: 'last' }));
    expect(last.match(/<span class="pu">/g)).toHaveLength(1);
    expect(last).toMatch(/<span class="l">Right model,<\/span> <span class="l"><span class="pu">planned elsewhere<\/span><\/span>/);

    const all = render(h(AnswerHead, { words: 'On no order', kind: 'noOrder', pen: 'all' }));
    expect(all).toMatch(/<h1 class="t-answer"><span class="pu">On no order<\/span><\/h1>/);

    const cj = render(h(AnswerHead, { words: 'Cannot place', kind: 'cannot', pen: 'cj' }));
    expect(cj).toContain('class="pu pu--cj"');
  });
});

describe('the five marks', () => {
  const marks = Object.fromEntries(KINDS.map((k) => [k, render(h(AnswerMark, { kind: k }))])) as Record<AnswerKind, string>;
  const hiMarks = Object.fromEntries(KINDS.map((k) => [k, render(h(AnswerMark, { kind: k }), 'hi')])) as Record<AnswerKind, string>;

  it('each is named in both languages and stands in one box', () => {
    for (const k of KINDS) {
      expect(marks[k]).toContain('role="img"');
      expect(marks[k]).toContain('viewBox="0 -8 96 48"');
      expect(marks[k]).toMatch(/aria-label="[^"]+"/);
      expect(hiMarks[k]).toContain(`aria-label="${NAMES_HI[k]}"`);
    }
  });

  it('each is drawn as its answer says', () => {
    expect(marks.right).toContain('cx="48"');
    expect(marks.right.match(/<ellipse/g)).toHaveLength(1);
    expect(marks.right).not.toContain('class="r');
    expect(marks.elsewhere).toContain('cx="71"');
    expect(marks.elsewhere).toContain('class="varr"');
    expect(marks.cannot).toContain('stroke-dasharray="7 5"');
    expect(marks.cannot).toContain('class="r vx"');
    expect(marks.right).not.toContain('stroke-dasharray');
    for (const k of ['noOrder', 'noPlate'] as const) {
      const keyline = marks[k].match(/class="vk" d="([^"]+)"/);
      expect(keyline).not.toBeNull();
      const pen = marks[k].match(/class="r" d="([^"]+)"/);
      expect(pen?.[1]).toBe(keyline?.[1]);
      expect(marks[k].indexOf('class="vk"')).toBeLessThan(marks[k].indexOf('class="r"'));
    }
  });
});

describe('the head', () => {
  it('shows the mark as a step and has room for a stamp', () => {
    const withMark = render(h(AnswerHead, { words: 'Right unit, right place', kind: 'right', stamp: h('b', { className: 'stamp' }, 'Done') }));
    expect(withMark).toContain('class="u-mark a-appear"');
    expect(withMark).toContain('--d:200ms');
    expect(withMark.indexOf('class="stamp"')).toBeGreaterThan(withMark.indexOf('class="u-mark'));
    expect(render(h(AnswerHead, { words: 'Cannot place' }))).not.toContain('u-mark');
  });
});

describe('the end of a row', () => {
  it('is a tick or a cross with its name', () => {
    const yes = render(h(EndMark, { match: true }));
    expect(yes).toContain('pg-tick');
    expect(yes).toContain('aria-label="matches"');
    expect(render(h(EndMark, { match: true }), 'hi')).toContain('aria-label="मेल खाता है"');
    const no = render(h(EndMark, { match: false }));
    expect(no).toContain('pg-cross');
    expect(no).toContain('aria-label="does not match"');
    expect(render(h(EndMark, { match: false }), 'hi')).toContain('aria-label="मेल नहीं खाता"');
  });
});

describe('looking', () => {
  it('writes a still page of the five heads', () => {
    const cases: Array<{ words: string; kind: AnswerKind; pen?: 'last' | 'all' | 'cj' }> = [
      { words: UNIT_ANSWER.right.en, kind: 'right' },
      { words: UNIT_ANSWER.elsewhere.en, kind: 'elsewhere', pen: 'last' },
      { words: UNIT_ANSWER.noOrder.en, kind: 'noOrder', pen: 'all' },
      { words: UNIT_ANSWER.cannotRead.en, kind: 'noPlate', pen: 'cj' },
      { words: 'Cannot place', kind: 'cannot', pen: 'cj' },
    ];
    const markup = cases
      .map((c) => `<div class="page s7 go"><header class="head">${render(h(AnswerHead, c))}</header></div>`)
      .join('');
    shotPage('heads', markup, ['web/src/styles/system.css', 'web/src/ui/unit/answer.css']);
    expect(markup).toContain('t-answer');
  });
});
