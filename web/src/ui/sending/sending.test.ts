import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MESSAGE_WORDS, limitsLine, simulatedLine } from '../../../../shared/messages';
import { WORDS } from '../../../../shared/words';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { SEVERITY_SENTENCE, STATUS_HI } from '../status-words';
import { CrewLanguageField, DraftField, EditButton, SendFoot, WrittenBy } from './Draft';
import { checkSending, reportAsked, sendingLinks } from './links';
import { markSent, recordOpened, sentRecord } from './sent';
import { clockOf, localDay } from './when';

describe('links', () => {
  it('writes the four addresses', () => {
    expect(sendingLinks.issue('k1', 19)).toBe('/checks/k1?n=19&issue=1');
    expect(sendingLinks.sent('k1', 19)).toBe('/checks/k1?n=19&sent=1');
    expect(sendingLinks.finding('k1', 19)).toBe('/checks/k1?n=19');
    expect(sendingLinks.report('shanti-a')).toBe('/checks?report=shanti-a');
    expect(sendingLinks.report('shanti-a', '2026-12-08')).toBe('/checks?report=shanti-a&day=2026-12-08');
  });
});

describe('reading the address', () => {
  it('reads the issue and the sent page', () => {
    expect(checkSending(new URLSearchParams('n=19&issue=1'))).toEqual({ view: 'issue', n: 19 });
    expect(checkSending(new URLSearchParams('n=19&sent=1'))).toEqual({ view: 'sent', n: 19 });
  });
  it('reads nothing from an address that asks for neither or has no whole mark number', () => {
    for (const q of ['n=19', '', 'issue=1', 'n=0&issue=1', 'n=1.5&issue=1', 'n=abc&sent=1']) {
      expect(checkSending(new URLSearchParams(q))).toBeUndefined();
    }
  });
  it('reads the day report', () => {
    expect(reportAsked(new URLSearchParams('report=shanti-a'))).toEqual({ projectId: 'shanti-a' });
    expect(reportAsked(new URLSearchParams('report=shanti-a&day=2026-12-08'))).toEqual({ projectId: 'shanti-a', day: '2026-12-08' });
    expect(reportAsked(new URLSearchParams('report=shanti-a&day=tomorrow'))).toEqual({ projectId: 'shanti-a' });
    expect(reportAsked(new URLSearchParams('report=a b'))).toBeUndefined();
    expect(reportAsked(new URLSearchParams(''))).toBeUndefined();
  });
});

describe('the record says opened, and sent only when the person says so', () => {
  it('keeps two times', () => {
    expect(sentRecord('k1', 19)).toBeUndefined();
    const opened = recordOpened('k1', 19, new Date('2026-12-08T10:17:00Z'));
    expect(opened).toEqual({ openedAt: '2026-12-08T10:17:00.000Z' });
    expect(sentRecord('k1', 19)).toEqual(opened);
    expect(markSent('k1', 19, new Date('2026-12-08T10:20:00Z'))).toEqual({
      openedAt: '2026-12-08T10:17:00.000Z',
      markedAt: '2026-12-08T10:20:00.000Z',
    });
    expect(recordOpened('k1', 19, new Date('2026-12-08T10:30:00Z'))).toEqual({
      openedAt: '2026-12-08T10:30:00.000Z',
      markedAt: '2026-12-08T10:20:00.000Z',
    });
    expect(markSent('k1', 20, new Date('2026-12-08T10:20:00Z'))).toBeUndefined();
    expect(sentRecord('k2', 19)).toBeUndefined();
  });
});

describe('clock', () => {
  it('writes the time in English', () => {
    expect(clockOf(15, 42, 'en')).toBe('3:42 pm');
    expect(clockOf(0, 5, 'en')).toBe('12:05 am');
    expect(clockOf(12, 0, 'en')).toBe('12:00 pm');
  });
  it('writes the time in Hindi', () => {
    expect(clockOf(15, 42, 'hi')).toBe('दोपहर 3:42 बजे');
    expect(clockOf(9, 5, 'hi')).toBe('सुबह 9:05 बजे');
    expect(clockOf(18, 30, 'hi')).toBe('शाम 6:30 बजे');
    expect(clockOf(22, 0, 'hi')).toBe('रात 10:00 बजे');
    expect(clockOf(2, 0, 'hi')).toBe('रात 2:00 बजे');
  });
  it('names the local day', () => {
    expect(localDay(new Date(2026, 11, 8, 23, 30))).toBe('2026-12-08');
  });
});

describe("the message says the interface's words", () => {
  it('uses the same Hindi status words', () => {
    for (const status of Object.keys(STATUS_HI) as (keyof typeof STATUS_HI)[]) {
      expect(MESSAGE_WORDS.hi.finding[status]).toBe(STATUS_HI[status]);
    }
    expect(Object.keys(STATUS_HI)).toHaveLength(6);
  });
  it('uses the same severity sentences', () => {
    for (const s of ['high', 'medium', 'low'] as const) {
      expect(MESSAGE_WORDS.en.severity[s] + '.').toBe(SEVERITY_SENTENCE[s][0]);
      expect(MESSAGE_WORDS.hi.severity[s] + '।').toBe(SEVERITY_SENTENCE[s][1]);
    }
  });
  it('uses the same limits', () => {
    expect(limitsLine('en').startsWith(WORDS.limitVisual.en)).toBe(true);
    expect(limitsLine('hi').startsWith(WORDS.limitVisual.hi)).toBe(true);
    expect(simulatedLine('en')).toBe(WORDS.limitSim.en);
    expect(simulatedLine('hi')).toBe(WORDS.limitSim.hi);
  });
});

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

describe('the message is one field, read first', () => {
  const text = 'Line one\nLine two\n\nLine four';
  it('reads as one paragraph inside a field edge', () => {
    const markup = render(h(DraftField, { text, lang: 'hi', label: 'Message', editing: false, value: '', onChange: () => undefined }));
    expect(markup.startsWith('<div class="msg msg--field">')).toBe(true);
    expect(markup.match(/<p class="msg-text sd-text" lang="hi">/g)).toHaveLength(1);
    expect(markup).toContain(`>${text}</p>`);
    expect(markup).not.toContain('<textarea');
  });
  it('edits as one textarea with the same lang and a label', () => {
    const markup = render(h(DraftField, { text, lang: 'ta', label: 'Message', editing: true, value: text, onChange: () => undefined }));
    expect(markup.startsWith('<div class="msg msg--field">')).toBe(true);
    expect(markup.match(/<textarea/g)).toHaveLength(1);
    expect(markup).toContain('class="sd-edit"');
    expect(markup).toContain('lang="ta"');
    expect(markup).toContain('aria-label="Message"');
    expect(markup).not.toContain('msg-text');
  });
});

describe('edit and done', () => {
  it('says Edit and Done and whether it is pressed', () => {
    const idle = render(h(EditButton, { editing: false, onToggle: () => undefined }));
    expect(idle).toContain('class="btn-text"');
    expect(idle).toContain('aria-pressed="false"');
    expect(idle).toContain('>Edit<');
    const active = render(h(EditButton, { editing: true, onToggle: () => undefined }));
    expect(active).toContain('aria-pressed="true"');
    expect(active).toContain('>Done<');
  });
  it('says them in Hindi', () => {
    expect(render(h(EditButton, { editing: false, onToggle: () => undefined }), 'hi')).toContain('>एडिट करें<');
    expect(render(h(EditButton, { editing: true, onToggle: () => undefined }), 'hi')).toContain('>हो गया<');
  });
});

describe('who wrote it', () => {
  it('says the template wrote it', () => {
    expect(render(h(WrittenBy, { by: 'template', model: '' }))).toContain('Fixed template, not written by a model.');
    expect(render(h(WrittenBy, { by: 'template', model: '' }), 'hi')).toContain('तय टेम्पलेट, किसी मॉडल ने नहीं लिखा।');
  });
  it('names the model by its own id', () => {
    const markup = render(h(WrittenBy, { by: 'model', model: 'claude-opus-5-5' }));
    expect(markup).toContain('claude-opus-5-5');
    expect(markup).not.toContain('Fixed template');
  });
  it('gives the provider sentence when the model gave no answer', () => {
    const failure = { outcome: 'budget_reached' as const, message: 'The spending limit for the AI model is reached.' };
    expect(render(h(WrittenBy, { by: 'template', model: '', failure }))).toContain('<p lang="en">The spending limit for the AI model is reached.</p>');
  });
});

describe('twelve languages in one select', () => {
  it('lists them with their own lang and marks the chosen one', () => {
    const markup = render(h(CrewLanguageField, { value: 'hi', onChange: () => undefined }));
    expect(markup).toContain('<select name="crew"');
    const options = markup.match(/<option[^>]*>[^<]*<\/option>/g) ?? [];
    expect(options).toHaveLength(12);
    expect(options[0]).toContain('lang="en"');
    expect(options[0]).toContain('>English<');
    expect(options[1]).toContain('lang="hi"');
    expect(options[1]).toContain('selected');
    expect(options[1]).toContain('>हिन्दी Hindi<');
    expect(options.filter((o) => o.includes('selected'))).toHaveLength(1);
    expect(markup).toContain('<span>Crew language</span>');
    expect(render(h(CrewLanguageField, { value: 'hi', onChange: () => undefined }), 'hi')).toContain('<span>क्रू की भाषा</span>');
  });
});

describe('send and copy', () => {
  it('has Copy on the left and Send on WhatsApp with the text in the link', () => {
    const markup = render(h(SendFoot, { text: 'a b' }));
    expect(markup).toContain('<footer class="foot sd-foot">');
    const two = markup.slice(markup.indexOf('<div class="foot-two">'));
    const copy = two.indexOf('<button type="button" class="btn btn--alt">');
    const send = two.indexOf('<a ');
    expect(copy).toBeGreaterThan(-1);
    expect(send).toBeGreaterThan(copy);
    expect(two).toContain('>Copy<');
    expect(two).toContain('href="https://wa.me/?text=a%20b"');
    expect(two).toContain('target="_blank"');
    expect(two).toContain('rel="noopener"');
    expect(two).toContain('class="btn"');
    expect(two).toContain('>Send on WhatsApp<');
    expect(markup).toContain('<p class="sd-live" aria-live="polite"></p>');
    expect(markup).not.toContain('Sent');
    expect(markup).not.toContain('Copied');
  });
});
