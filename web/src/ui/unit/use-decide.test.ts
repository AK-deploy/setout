import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UNIT_WORDS } from '../../../../shared/unit/words';
import type { UnitCheck } from '../../../../shared/unit/types';
import { WORDS } from '../../../../shared/words';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { SendText } from './SendText';
import { SAMPLE, decided } from './testing/checks';
import { useDecide } from './useDecide';
import type { DecisionAbout } from './unitApi';
import type { Pair } from '../../../../shared/words';

type Props = { check: UnitCheck; about?: DecisionAbout; mainWord?: Pair; otherWord?: Pair; onChange?: (c: UnitCheck) => void };

function Probe(props: Props) {
  const { keys, stamp, below } = useDecide({
    check: props.check,
    about: props.about ?? 'answer',
    mainWord: props.mainWord ?? WORDS.confirm,
    otherWord: props.otherWord ?? WORDS.falseAlarm,
    ...(props.onChange ? { onChange: props.onChange } : {}),
  });
  return h('div', null, h('p', { id: 'k' }, keys), h('p', { id: 's' }, stamp), h('p', { id: 'b' }, below));
}

const page = (node: ReturnType<typeof h>, lang: UiLanguage = 'en') => renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
/** What stands between this slot's opening tag and the next slot's (a stamp is itself a p, so a closing tag cannot end a slot). */
const slot = (markup: string, id: 'k' | 's' | 'b') => {
  const order = ['k', 's', 'b'];
  const from = markup.indexOf(`<p id="${id}">`) + `<p id="${id}">`.length;
  const next = order[order.indexOf(id) + 1];
  const to = next ? markup.indexOf(`<p id="${next}">`) : markup.lastIndexOf('</div>');
  return markup.slice(from, to).replace(/<\/p>$/, '');
};
const onChange = () => undefined;
const key = (words: string, ink = false) => `<button type="button" class="key${ink ? ' key--ink' : ''}"><span>${words}</span></button>`;

describe('two keys, words only, the main one inked and last', () => {
  it('False alarm then Confirm', () => {
    const m = page(h(Probe, { check: SAMPLE.elsewhere, onChange }));
    const k = slot(m, 'k');
    expect(k).toContain(key('False alarm') + key('Confirm', true));
    expect(k).not.toContain('<svg');
    expect(slot(m, 's')).toBe('');
    expect(slot(m, 'b')).toBe('');
  });
  it('in Hindi', () => {
    const k = slot(page(h(Probe, { check: SAMPLE.elsewhere, onChange }), 'hi'), 'k');
    expect(k).toContain(key('ग़लत चेतावनी') + key('पुष्टि करें', true));
  });
});

describe('after Confirm: the stamp, Undo and Send', () => {
  const check = decided(SAMPLE.elsewhere, 'confirmed');
  it('English', () => {
    const m = page(h(Probe, { check, onChange }));
    expect(slot(m, 's')).toMatch(/<p class="stamp a-set" role="status"[^>]*>Confirmed<\/p>/);
    expect(slot(m, 'k')).toContain(key('Undo') + key('Send on WhatsApp', true));
    expect(slot(m, 'b')).toBe('');
  });
  it('Hindi', () => {
    const m = page(h(Probe, { check, onChange }), 'hi');
    expect(slot(m, 's')).toContain('पुष्टि हुई');
    expect(slot(m, 'k')).toContain(key('वापस लें') + key('WhatsApp पर भेजें', true));
  });
});

describe('after a dismissal: the pressed word and Undo alone', () => {
  it('stamps the pressed word and keeps Undo with its pictogram', () => {
    const m = page(h(Probe, { check: decided(SAMPLE.elsewhere, 'dismissed'), onChange }));
    expect(slot(m, 's')).toMatch(/role="status"[^>]*>False alarm<\/p>/);
    const k = slot(m, 'k');
    expect(k).toContain('<span>Undo</span>');
    expect(k).toContain('pg-undo');
    expect(k).not.toContain('Send on WhatsApp');
    expect(k.match(/<button/g)).toHaveLength(1);
  });
});

describe('a check with nothing to decide, and a page that only shows', () => {
  it('has empty slots', () => {
    for (const m of [page(h(Probe, { check: SAMPLE.noOrder, onChange })), page(h(Probe, { check: SAMPLE.elsewhere }))]) {
      expect(slot(m, 'k')).toBe('');
      expect(slot(m, 's')).toBe('');
      expect(slot(m, 'b')).toBe('');
    }
  });
});

describe('the drop-off proposal', () => {
  const props = { about: 'drop_off_not_free' as const, mainWord: UNIT_WORDS.approve, otherWord: UNIT_WORDS.dismiss, onChange };
  it('Dismiss then Approve, and the stamp says Approve once approved', () => {
    expect(slot(page(h(Probe, { check: SAMPLE.dropOff, ...props })), 'k')).toContain(key('Dismiss') + key('Approve', true));
    const m = page(h(Probe, { check: decided(SAMPLE.dropOff, 'confirmed'), ...props }));
    expect(slot(m, 's')).toContain('>Approve</p>');
    expect(slot(m, 'k')).toContain(key('Undo') + key('Send on WhatsApp', true));
  });
});

describe('the text that is sent', () => {
  it('shows the message and two keys', () => {
    const m = page(h(SendText, { check: decided(SAMPLE.elsewhere, 'confirmed') }));
    expect(m).toContain('class="msg"');
    expect(m).toContain('<span>Copy</span>');
    expect(m.indexOf('<span>Copy</span>')).toBeLessThan(m.indexOf('Send on WhatsApp'));
    expect(m).toMatch(/<a href="https:\/\/wa\.me\/[^"]*" target="_blank"[^>]*class="key key--ink"/);
  });
  it('draws nothing where nothing is offered', () => {
    expect(page(h(SendText, { check: SAMPLE.elsewhere }))).toBe('');
  });
  it('carries none of the retired sentences', () => {
    for (const file of ['useDecide.tsx', 'SendText.tsx']) {
      const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
      for (const needle of ['nothingSent', 'eitherUndone', 'Nothing is sent', 'can be undone']) expect(source).not.toContain(needle);
    }
  });
});
