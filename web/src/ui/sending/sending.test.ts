import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import { MESSAGE_WORDS, issueMessage, messageDate } from '../../../../shared/messages';
import { WORDS } from '../../../../shared/words';
import { ApiFailure, api } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { SEVERITY_SENTENCE, STATUS_HI } from '../status-words';
import { CrewLanguageField, DraftField, EditButton, SendFoot, WrittenBy } from './Draft';
import { IssuePage, composeIssue, type IssueReply } from './IssuePage';
import { checkSending, reportAsked, sendingLinks } from './links';
import { ReportPage, composeReport, type ReportReply } from './ReportPage';
import { markSent, recordOpened, sentRecord } from './sent';
import { SentLines, SentPage } from './SentPage';
import { clockOf, localDay } from './when';

// What the project loader answers: the issue page loads the check's project for the evidence pair. The pair is the draw workstream's and has its own tests.
const loader = vi.hoisted(() => ({ answer: undefined as unknown }));
vi.mock('../../lib/project', async (original) => {
  const { demoProject } = await import('../../../../shared/demo');
  return { ...(await original<typeof import('../../lib/project')>()), useProject: () => loader.answer ?? { state: 'ready', project: demoProject() } };
});
vi.mock('../draw/EvidencePair', async () => {
  const { createElement } = await import('react');
  return { EvidencePair: (props: { n: number }) => createElement('div', { className: 'pair', 'data-n': props.n }) };
});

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
    expect(reportAsked(new URLSearchParams('report=shanti-a&day=2026-13-45'))).toEqual({ projectId: 'shanti-a' });
    expect(reportAsked(new URLSearchParams('report=shanti-a&day=2026-02-31'))).toEqual({ projectId: 'shanti-a' });
    expect(reportAsked(new URLSearchParams('report=shanti-a&day=2026-12-09'))).toEqual({ projectId: 'shanti-a', day: '2026-12-09' });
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
  it('names the virtual site as the interface does', () => {
    expect(MESSAGE_WORDS.en.demoCheck).toContain('virtual site');
    expect(MESSAGE_WORDS.hi.demoCheck).toContain(WORDS.simSite.hi);
    expect(MESSAGE_WORDS.hi.demoInReport).toContain(WORDS.simSite.hi);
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
  it('says when anything is sent, after the two buttons', () => {
    const markup = render(h(SendFoot, { text: 'a b' }));
    expect(markup).toContain('<p class="foot-after">Nothing is sent until you send it.</p>');
    expect(markup.indexOf('foot-after')).toBeGreaterThan(markup.indexOf('>Send on WhatsApp<'));
    expect(markup.indexOf('foot-after')).toBeGreaterThan(markup.indexOf('>Copy<'));
    expect(render(h(SendFoot, { text: 'a b' }), 'hi')).toContain('<p class="foot-after">आपके भेजने तक कुछ नहीं जाता।</p>');
  });
});

const F19: Finding = {
  n: 19,
  elementId: 'B3',
  kind: 'column',
  label: 'Column B3 · second floor',
  status: 'missing',
  confidence: 0.96,
  note: '',
  severity: 'high',
  why: '',
  reference: 'IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)',
  secondLook: 'agreed',
  decision: { verdict: 'confirmed', at: new Date(2026, 11, 8, 15, 41).toISOString() },
};
const F68: Finding = {
  n: 68,
  elementId: 'C2',
  kind: 'chajja',
  label: 'Chajja over window C2-C3 · ground floor',
  status: 'missing',
  confidence: 0.9,
  note: '',
  severity: 'medium',
  why: '',
  reference: '',
  secondLook: 'agreed',
};
const RUN = {
  id: 'k3f9a2c71d0e4b86a5c1',
  createdAt: '2026-12-08T06:00:00.000Z',
  projectId: 'shanti-a',
  projectName: 'Shanti Residency · Block A',
  anchorId: 'P1',
  source: 'virtual',
  mode: 'live',
  width: 1200,
  height: 900,
  marks: [
    { n: 19, elementId: 'B3', box: [0.55, 0.3, 0.58, 0.37], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.02, depth: 10 },
    { n: 68, elementId: 'C2', box: [0.2, 0.2, 0.3, 0.25], hull: [[0.2, 0.2], [0.3, 0.2], [0.3, 0.25], [0.2, 0.25]], area: 0.005, depth: 8 },
  ],
  images: { photo: '/api/checks/k3f9a2c71d0e4b86a5c1/image/photo', design: '/api/checks/k3f9a2c71d0e4b86a5c1/image/design' },
  findings: [F19, F68],
} as unknown as CheckRun;
const REPLY: IssueReply = {
  draft: {
    title: 'Column B3, second floor: Not built',
    location: 'Column B3 · second floor',
    description: 'A photo check flagged this element as not built.',
    action: 'Inspect on site today and report to the structural engineer or safety officer before work continues here.',
  },
  by: 'template',
  model: 'none',
  language: 'en',
};

const decode = (markup: string) =>
  markup
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'");
const messageOf = (markup: string) => decode(/<p class="msg-text sd-text" lang="[^"]*">([\s\S]*?)<\/p>/.exec(markup)?.[1] ?? '');
const issue = (reply: IssueReply, lang: UiLanguage = 'en', extra: Partial<Parameters<typeof IssuePage>[0]> = {}) =>
  render(h(IssuePage, { run: RUN, n: 19, place: 'P1 front, left corner', initial: reply, ...extra }), lang);

describe('the text of an issue', () => {
  it('is the message of messages.md with seven lines', () => {
    const text = composeIssue(RUN, F19, REPLY, '');
    expect(text).toBe(
      issueMessage({
        language: 'en',
        project: RUN.projectName,
        day: localDay(new Date(RUN.createdAt)),
        finding: F19,
        title: REPLY.draft.title,
        seen: REPLY.draft.description,
        action: REPLY.draft.action,
        assignee: '',
        simulated: true,
        checkId: RUN.id,
      }),
    );
    const lines = text.split('\n');
    expect(lines).toHaveLength(7);
    expect(lines[0]).toBe('Setout demo check on the virtual site. Shanti Residency Block A, ' + messageDate(localDay(new Date(RUN.createdAt)), 'en') + '.');
    expect(lines[1]).toBe('Column B3, second floor: Not built.');
    expect(lines[4]).toBe('Confirmed by a person.');
    expect(lines[6]).toBe('Check k3f9a2c7');
    expect(text).not.toMatch(/Simulated|drawn by code|not a photo|not a survey/);
  });
  it('adds the assignee after the to-do line', () => {
    const lines = composeIssue(RUN, F19, REPLY, 'Ravi').split('\n');
    expect(lines).toHaveLength(8);
    expect(lines[6]).toBe(MESSAGE_WORDS.en.assign + 'Ravi');
  });
});

describe('the issue page, ready', () => {
  it('lays out the head, the pair, the edit key, one message field, the two fields and the title block', () => {
    const markup = issue(REPLY);
    expect(markup.startsWith('<div class="page sd">')).toBe(true);
    expect(markup.match(/<h1 class="sr">Issue for the crew<\/h1>/g)).toHaveLength(1);
    const head = /<header class="head">([\s\S]*?)<\/header>/.exec(markup)?.[1] ?? '';
    expect(head).toContain('<span class="plate plate--nb plate--l">19</span>');
    expect(head).toContain('<p class="sd-name"><span class="t-title">Column B3</span><span class="t-min">second floor</span></p>');
    const order = ['class="pair"', 'class="key key--tool"', 'class="msg msg--field"', '<p class="msg-text sd-text"', 'class="sd-fields"', '<select class="fld" name="crew"', 'name="assign"', '<footer class="tb"'];
    let at = -1;
    for (const part of order) {
      const next = markup.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    expect(markup.match(/class="msg msg--field"/g)).toHaveLength(1);
    expect(markup).toContain('<p class="msg-text sd-text" lang="en">');
    expect(markup).toContain('>Edit<');
    expect(markup.match(/<option /g)).toHaveLength(12);
    expect(messageOf(markup)).toBe(composeIssue(RUN, F19, REPLY, ''));
    const assign = /<input [^>]*name="assign"[^>]*>/.exec(markup)?.[0] ?? '';
    expect(assign).not.toContain('placeholder');
    expect(markup).toMatch(/<span class="lab">Assign to<\/span>/);
  });
  it('has the title block name the sheet, the job and the view, a way back, and Copy then the inked Send', () => {
    const markup = issue(REPLY);
    const foot = markup.slice(markup.indexOf('<footer class="tb"'));
    expect(/<a [^>]*href="[^"]*\?n=19"[^>]*class="tb-back"|<a [^>]*class="tb-back"[^>]*href="[^"]*\?n=19"/.test(foot)).toBe(true);
    expect(foot).toContain('<p class="t1">Issue for the crew</p><p class="t2">Shanti Residency Block A</p>');
    expect(foot).toContain('P1');
    const act = foot.slice(foot.indexOf('tb-act'));
    expect(act.indexOf('>Copy<')).toBeGreaterThan(-1);
    expect(act.indexOf('>Send<')).toBeGreaterThan(act.indexOf('>Copy<'));
    expect(act).toContain('key--ink');
    const href = /<a [^>]*href="(https:\/\/wa\.me[^"]*)"/.exec(act)?.[1] ?? '';
    expect(decodeURIComponent(decode(href).replace('https://wa.me/?text=', ''))).toBe(composeIssue(RUN, F19, REPLY, ''));
  });
});

describe('a finding that cannot be judged has the broken plate', () => {
  it('draws the cj plate', () => {
    const run = { ...RUN, findings: [{ ...F19, status: 'cannot_judge' as const }, F68] } as CheckRun;
    expect(render(h(IssuePage, { run, n: 19, initial: REPLY }))).toContain('class="plate plate--cj plate--l"');
  });
});

describe('the interface follows the page, the message the crew', () => {
  it('reads the page in Hindi and the message in English', () => {
    const markup = issue(REPLY, 'hi');
    for (const word of ['क्रू के लिए इश्यू', 'क्रू की भाषा', 'किसे सौंपें', 'कॉपी करें', 'भेजें']) expect(markup).toContain(word);
    expect(markup).not.toContain('ज़रूरी नहीं');
    expect(markup).toContain('<p class="msg-text sd-text" lang="en">');
    expect(messageOf(markup)).toBe(composeIssue(RUN, F19, REPLY, ''));
  });
  it('reads the message in Hindi on an English page', () => {
    const reply: IssueReply = { ...REPLY, language: 'hi', draft: { ...REPLY.draft, title: 'कॉलम B3, दूसरी मंज़िल: नहीं बना' } };
    const markup = issue(reply, 'en');
    expect(markup).toContain('<p class="msg-text sd-text" lang="hi">Setout डेमो जाँच, वर्चुअल साइट पर।');
    expect(markup).toContain('>Edit<');
  });
});

describe('a template in a language with no wording is marked as English', () => {
  it('marks the template English and the model text in its own language', () => {
    expect(issue({ ...REPLY, language: 'ta', by: 'template' })).toContain('<p class="msg-text sd-text" lang="en">');
    expect(issue({ ...REPLY, language: 'ta', by: 'model', model: 'claude-opus-5-5' })).toContain('<p class="msg-text sd-text" lang="ta">');
  });
});

describe('no model is named, no sentence stands round the message', () => {
  it('names no model and no template for a model draft', () => {
    const markup = issue({ ...REPLY, by: 'model', model: 'gemini-3.5-flash' });
    expect(markup).not.toContain('gemini-3.5-flash');
    expect(markup).not.toContain('Fixed template');
  });
  it('says nothing about a template draft either', () => {
    const markup = issue(REPLY);
    expect(markup).not.toContain('Fixed template');
    expect(markup).not.toContain('class="sd-under"');
  });
  it('has no sentence about sending', () => {
    for (const lang of ['en', 'hi'] as const) {
      const markup = issue(REPLY, lang);
      expect(markup).not.toContain('Nothing is sent until you send it.');
      expect(markup).not.toContain(WORDS.nothingSent.hi);
      expect(markup).not.toContain('Send on WhatsApp');
    }
  });
});

describe('a failed call says why', () => {
  it('shows the reason in a notice and keeps the message and the two keys', () => {
    const markup = issue({ ...REPLY, failure: { outcome: 'timeout', message: 'The model did not answer in time.' } });
    expect(markup).toMatch(/<p class="notice"><span lang="en">The model did not answer in time\.<\/span><\/p>/);
    expect(markup).toContain('class="msg msg--field"');
    expect(markup).toContain('>Copy<');
    expect(markup).toContain('>Send<');
  });
});

describe('the evidence pair needs the project', () => {
  it('draws the pair for a project that is ready', () => {
    expect(issue(REPLY)).toContain('<div class="pair" data-n="19">');
  });
  it('says so, in an alert, when the project cannot be loaded, and draws no pair', () => {
    loader.answer = { state: 'error', message: 'No such project.', failure: new ApiFailure('No such project.', 404, 'not_found') };
    try {
      const markup = issue(REPLY);
      expect(markup).not.toContain('class="pair"');
      expect(markup).toMatch(/<p class="notice" role="alert"><span lang="en">No such project\.<\/span><\/p>/);
    } finally {
      loader.answer = undefined;
    }
  });
  it('draws neither while the project loads', () => {
    loader.answer = { state: 'loading' };
    try {
      const markup = issue(REPLY);
      expect(markup).not.toContain('class="pair"');
      expect(markup).not.toContain('No such project.');
      expect(markup).not.toContain('role="alert"');
    } finally {
      loader.answer = undefined;
    }
  });
});

describe('no picture is claimed in the message', () => {
  it('has no image or drawing in the message field', () => {
    const markup = issue(REPLY);
    const message = /<div class="msg msg--field">[\s\S]*?<\/div>/.exec(markup)?.[0] ?? '';
    expect(message).not.toContain('<img');
    expect(message).not.toContain('<svg');
  });
});

describe('an unknown finding', () => {
  it('gives the not-found state and no message', () => {
    const markup = render(h(IssuePage, { run: RUN, n: 7, initial: REPLY }));
    expect(markup).toContain('Page not found');
    expect(markup).not.toContain('class="msg');
  });
});

describe('an element with no issue has no issue page', () => {
  const draftIssue = vi.spyOn(api, 'draftIssue');
  const without = (status: Finding['status']) => ({ ...RUN, findings: [{ ...F19, status, decision: undefined }, F68] }) as CheckRun;
  it('asks for no draft and renders nothing for a pass', () => {
    draftIssue.mockClear();
    expect(render(h(IssuePage, { run: without('as_designed'), n: 19, initial: REPLY }))).toBe('');
    expect(render(h(IssuePage, { run: without('as_designed'), n: 19 }))).toBe('');
    expect(draftIssue).not.toHaveBeenCalled();
  });
  it('asks for no draft and renders nothing for an element that was not assessed', () => {
    draftIssue.mockClear();
    expect(render(h(IssuePage, { run: without('not_assessed'), n: 19, initial: REPLY }))).toBe('');
    expect(draftIssue).not.toHaveBeenCalled();
  });
  it('still shows the page of a missing element', () => {
    expect(render(h(IssuePage, { run: without('missing'), n: 19, initial: REPLY }))).toContain('class="msg msg--field"');
  });
});

describe('before the draft arrives', () => {
  it('shows the head, the loading state and the two fields, and no edit key, message or action', () => {
    const markup = render(h(IssuePage, { run: RUN, n: 19 }));
    expect(markup).toContain('class="sd-name"');
    expect(markup).not.toContain('key--tool');
    expect(markup).not.toContain('class="msg');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('<select class="fld" name="crew"');
    expect(markup).toContain('name="assign"');
    expect(markup).toContain('<footer class="tb"');
    expect(markup).not.toContain('tb-act');
  });
});

const REPORT: ReportReply = {
  report: {
    headline: '75 elements checked. 5 of 75 need a person.',
    safety: ['Edge guardrail C1-C2, second floor slab: Not built. Confirmed by a person.'],
    deviations: ['Column B3, second floor: Not built. Not yet confirmed by a person.'],
    progress: ['Seen built: 70. Position and size not checked.'],
    actions: ['Send the structural deviations to the structural engineer and hold the next pour in those bays.'],
  },
  by: 'template',
  model: 'none',
  facts: { checks: 1, elements: 75, matched: 70, unsure: 0, needPerson: 5, notAssessed: 0, noDifference: 70, virtualChecks: 1 },
  project: 'Shanti Residency \u00b7 Block A',
  day: '2026-12-08',
  language: 'en',
  withoutModel: 0,
};
const EMPTY: ReportReply = {
  ...REPORT,
  report: { headline: '0 elements checked.', safety: [], deviations: [], progress: [], actions: [] },
  facts: { checks: 0, elements: 0, matched: 0, unsure: 0, needPerson: 0, notAssessed: 0, noDifference: 0, virtualChecks: 0 },
};
const reportPage = (initial: ReportReply | undefined, lang: UiLanguage = 'en') => render(h(ReportPage, { projectId: 'shanti-a', day: '2026-12-08', ...(initial ? { initial } : {}) }), lang);

describe('the text of a day report', () => {
  it('is the message of messages.md with nine lines', () => {
    const lines = composeReport(REPORT).split('\n');
    expect(lines).toEqual([
      'Setout site check, day report. Shanti Residency Block A, 8 Dec 2026.',
      'Includes demo checks on the virtual site.',
      '75 elements checked. 5 of 75 need a person.',
      'Safety: 1',
      'Edge guardrail C1-C2, second floor slab: Not built. Confirmed by a person.',
      'Differences: 1',
      'Column B3, second floor: Not built. Not yet confirmed by a person.',
      'Seen built: 70. Position and size not checked.',
      'To do: Send the structural deviations to the structural engineer and hold the next pour in those bays.',
    ]);
  });
  it('has no demo line when no check was on the virtual site', () => {
    const lines = composeReport({ ...REPORT, facts: { ...REPORT.facts, virtualChecks: 0 } }).split('\n');
    expect(lines).toHaveLength(8);
    expect(lines.some((l) => l.includes('virtual site'))).toBe(false);
  });
});

describe('the day report page, ready', () => {
  it('lays out the two fields, the edit key, one message field and the title block', () => {
    const markup = reportPage(REPORT);
    expect(markup.startsWith('<div class="page sd">')).toBe(true);
    expect(markup.match(/<h1 class="sr">Day report<\/h1>/g)).toHaveLength(1);
    expect(markup).not.toContain('<header');
    const order = ['class="sd-fields"', '<label class="fldl sd-date"><span class="lab">Date</span><span class="fig">8 Dec 2026</span>', '<input class="sd-day" type="date"', '<select class="fld" name="crew"', 'class="key key--tool"', 'class="msg msg--field"', '<footer class="tb"'];
    let at = -1;
    for (const part of order) {
      const next = markup.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    expect(markup.match(/<option /g)).toHaveLength(12);
    expect(markup).toContain('>Edit<');
    const dateInput = /<input [^>]*name="day"[^>]*>/.exec(markup)?.[0] ?? '';
    expect(dateInput).toContain('value="2026-12-08"');
    expect(dateInput).toContain(`max="${localDay()}"`);
    expect(markup.match(/class="msg msg--field"/g)).toHaveLength(1);
    const text = composeReport(REPORT);
    expect(messageOf(markup)).toBe(text);
    expect(text.split('\n')).toHaveLength(9);
    expect(markup).not.toContain('class="notice"');
  });
  it('has the title block name the sheet and the job, a way back to the checks, and Copy then the inked Send', () => {
    const markup = reportPage(REPORT);
    const foot = markup.slice(markup.indexOf('<footer class="tb"'));
    expect(/<a [^>]*href="\/checks"[^>]*class="tb-back"|<a [^>]*class="tb-back"[^>]*href="\/checks"/.test(foot)).toBe(true);
    expect(foot).toContain('<p class="t1">Day report</p><p class="t2">Shanti Residency Block A</p>');
    const act = foot.slice(foot.indexOf('tb-act'));
    expect(act.indexOf('>Copy<')).toBeGreaterThan(-1);
    expect(act.indexOf('>Send<')).toBeGreaterThan(act.indexOf('>Copy<'));
    expect(act).toContain('key--ink');
    const href = /<a [^>]*href="(https:\/\/wa\.me[^"]*)"/.exec(act)?.[1] ?? '';
    expect(decodeURIComponent(decode(href).replace('https://wa.me/?text=', ''))).toBe(composeReport(REPORT));
  });
});

describe('the day report page, in Hindi', () => {
  it('reads the heading, the date label and the date in Hindi', () => {
    const markup = reportPage(REPORT, 'hi');
    expect(markup).toContain('<h1 class="sr">दिन की रिपोर्ट</h1>');
    expect(markup).toContain('<p class="t1">दिन की रिपोर्ट</p>');
    expect(markup).toContain('<span class="lab">तारीख</span>');
    expect(markup).toContain('<span class="fig">8 दिसंबर 2026</span>');
  });
});

describe('checks with no model are said, in a notice and not in the message', () => {
  it('says how many in a notice and not in the message', () => {
    const reply = { ...REPORT, withoutModel: 2 };
    const markup = reportPage(reply);
    expect(markup).toMatch(/<p class="notice">No model: 2<\/p>|class="notice"[^>]*>(<[^>]+>)*No model: 2/);
    expect(markup.indexOf('No model: 2')).toBeGreaterThan(markup.indexOf('</p>', markup.indexOf('class="msg-text')));
    expect(messageOf(markup)).not.toContain('No AI model');
    expect(messageOf(markup)).not.toContain('No model');
    expect(reportPage(reply, 'hi')).toMatch(/class="notice"[^>]*>(<[^>]+>)*मॉडल नहीं जुड़ा: 2/);
  });
});

describe('no model is named and no sentence stands round the message', () => {
  it('names no model and has no sentence about sending or templates', () => {
    for (const lang of ['en', 'hi'] as const) {
      const markup = reportPage({ ...REPORT, by: 'model', model: 'gemini-3.5-flash' }, lang);
      expect(markup).not.toContain('gemini-3.5-flash');
      expect(markup).not.toContain('Fixed template');
      expect(markup).not.toContain('Nothing is sent until you send it.');
      expect(markup).not.toContain(WORDS.nothingSent.hi);
      expect(markup).not.toContain('Send on WhatsApp');
    }
  });
});

describe('a day with no check', () => {
  it('is a message of two lines with the two keys', () => {
    const markup = reportPage(EMPTY);
    expect(messageOf(markup).split('\n')).toEqual([
      'Setout site check, day report. Shanti Residency Block A, 8 Dec 2026.',
      '0 elements checked.',
    ]);
    expect(markup).toContain('>Copy<');
    expect(markup).toContain('>Send<');
  });
});

describe('no optional fields of the old dialog', () => {
  it('asks for no weather or labour and has no Write button', () => {
    const markup = reportPage(REPORT);
    expect(markup).not.toContain('name="weather"');
    expect(markup).not.toContain('name="labour"');
    expect(markup).not.toMatch(/<button[^>]*>[^<]*Write/);
  });
});

describe('before the report arrives', () => {
  it('shows the two fields and the loading state, with no edit key and no action', () => {
    const markup = reportPage(undefined);
    expect(markup).toContain('<h1 class="sr">Day report</h1>');
    expect(markup).toContain('name="day"');
    expect(markup).toContain('<select class="fld" name="crew"');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).not.toContain('key--tool');
    expect(markup).not.toContain('class="msg');
    expect(markup).toContain('<footer class="tb"');
    expect(markup).not.toContain('tb-act');
  });
});

describe('the sent state', () => {
  const sent = (lang: UiLanguage = 'en', extra: Partial<Parameters<typeof SentPage>[0]> = {}, n = 19, run: CheckRun = RUN) => render(h(SentPage, { run, n, place: 'P1 front, left corner', ...extra }), lang);
  const lines = (markup: string) => /<div class="sd-state">([\s\S]*?)<\/div>/.exec(markup)?.[1] ?? '';

  beforeAll(() => {
    // The decided line says the clock only on the day of the decision.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 8, 18, 0));
    recordOpened(RUN.id, 19, new Date(2026, 11, 8, 15, 47));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it('says what the product knows', () => {
    const markup = sent();
    const strip = /<nav class="strip"[\s\S]*?<\/nav>/.exec(markup)?.[0] ?? '';
    expect(strip.match(/<a /g)).toHaveLength(2);
    expect(/<a [^>]*aria-current="true"[^>]*><span>19<\/span>/.test(strip)).toBe(true);
    expect(markup).toContain('<h1 class="name">Column B3</h1>');
    expect(markup).toContain('<p class="q">second floor</p>');
    expect(markup).toContain('<p class="outcome">Not built</p>');
    const conf = /<p class="conf">([^<]*)<\/p>/.exec(markup)?.[1] ?? '';
    expect(conf).toBe('Confidence high: seen by eye.');
    expect(conf).not.toMatch(/\d/);
    const state = lines(markup);
    expect(state).toContain('Confirmed 3:41 pm');
    expect(state).toContain('WhatsApp opened with the message 3:47 pm.');
    expect(state).toMatch(/<button type="button" class="btn-text">Mark as sent<\/button>/);
  });

  it('never says the message was sent', () => {
    const markup = sent();
    expect(lines(markup).replace('Mark as sent', '')).not.toMatch(/\bsent\b/i);
    expect(markup.replace('Mark as sent', '').replace('phone sd-sent', 'phone')).not.toMatch(/\bsent\b/i);
    const hi = sent('hi');
    expect(hi).toContain('पुष्टि हुई, 3:41 pm');
    expect(hi).toContain('3:47 pm पर WhatsApp मैसेज के साथ खुला।');
    expect(hi).toContain('भेजा हुआ मार्क करें');
  });

  it('leaves out the confirmed line when the finding is not confirmed', () => {
    const run = { ...RUN, findings: [{ ...F19, decision: undefined }, F68] } as unknown as CheckRun;
    const state = lines(sent('en', {}, 19, run));
    expect(state).not.toMatch(/Confirmed/);
    expect(state).toContain('WhatsApp opened with the message 3:47 pm.');
  });

  it('where it leads: the next finding, then the day report', () => {
    const first = sent().match(/<footer[\s\S]*<\/footer>/)?.[0] ?? '';
    expect(first.match(/<a /g)).toHaveLength(1);
    expect(first).toMatch(/<a [^>]*class="btn"[^>]*href="\/checks\/k3f9a2c71d0e4b86a5c1\?n=68"[^>]*>Next: 68<\/a>|<a [^>]*href="\/checks\/k3f9a2c71d0e4b86a5c1\?n=68"[^>]*class="btn"[^>]*>Next: 68<\/a>/);
    recordOpened(RUN.id, 68, new Date(2026, 11, 8, 15, 50));
    const last = sent('en', {}, 68).match(/<footer[\s\S]*<\/footer>/)?.[0] ?? '';
    expect(last.match(/<a /g)).toHaveLength(1);
    expect(last).toContain(`href="/checks?report=${RUN.projectId}"`);
    expect(last).toContain('>Day report<');
  });

  it('states nothing without a record', () => {
    const other = { ...RUN, id: 'unrecorded' } as CheckRun;
    expect(sent('en', {}, 19, other)).toBe('');
    expect(render(h(SentLines, { run: other, n: 19 }))).toBe('');
  });

  it('shows the caller\'s own head in place of the four lines', () => {
    const markup = sent('en', { head: h('p', { className: 'mine' }, 'The open finding') });
    expect(markup).toContain('<p class="mine">The open finding</p>');
    expect(markup).not.toContain('class="outcome"');
    expect(markup).not.toContain('class="name"');
  });

  it('gives the not-found state for a finding that is not there', () => {
    expect(sent('en', {}, 7)).not.toContain('sd-state');
  });

  it('says it was marked, by the person, and offers no button then', () => {
    markSent(RUN.id, 19, new Date());
    const state = lines(sent());
    expect(state).toContain('Marked as sent by you.');
    expect(state).not.toContain('<button');
    expect(lines(sent('hi'))).toContain('आपने इसे भेजा हुआ मार्क किया।');
  });
});
