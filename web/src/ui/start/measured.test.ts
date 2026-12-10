import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { MEASURED_PATH, MEASURED_TITLE, eachSentence, measuredNotes } from './measured';
import { Notes } from './Notes';

vi.mock('../../lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/api')>();
  return { ...real, api: { ...real.api, health: () => new Promise(() => {}) } };
});

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const live = measuredNotes({ mode: 'live', provider: 'gemini', region: 'asia-south1', retentionDays: 30 });
const en = (groups: typeof live) => groups.flatMap((g) => g.notes.map((n) => n[0]));

describe('the address is a state of Settings', () => {
  it('is the settings route with a view, and is titled', () => {
    expect(MEASURED_PATH).toBe('/privacy?view=measured');
    expect([...MEASURED_TITLE]).toEqual(['What was measured', 'क्या नापा गया']);
  });
});

describe('with a model connected', () => {
  it('has four groups with short titles', () => {
    expect(live.map((g) => g.title[0])).toEqual(['Limits', 'Kept', 'Not kept', 'Sent on']);
    expect(live.map((g) => g.title[1])).toEqual(['सीमाएँ', 'रखा गया', 'नहीं रखा', 'आगे भेजा']);
    for (const g of live) for (const side of g.title) expect(side.split(/\s+/).length).toBeLessThanOrEqual(2);
  });

  it('holds each sentence as a note of its own', () => {
    const notes = en(live);
    for (const sentence of [
      'Seen by eye. A model looked at the photo. Nothing was measured.',
      'Seen built. Position and size not checked from this photo.',
      'Checks are deleted after 30 days.',
      'A project is deleted 30 days after it was made or last used for a check.',
      'No account, name or location.',
      'Checks and pictures are stored by this service in the asia-south1 region.',
      'To make a check, close-ups cut from your photo and from the design picture are sent to Google’s Gemini API.',
      'Google processes them outside this service and may do so outside India.',
      'The model has no tools and cannot change anything here.',
    ]) {
      expect(notes.filter((n) => n === sentence)).toHaveLength(1);
    }
    expect(notes.some((n) => n.includes('Anthropic'))).toBe(false);
  });

  it('says who can open the model once, under Kept', () => {
    const kept = live.find((g) => g.title[0] === 'Kept');
    const hits = kept?.notes.filter((n) => n[0] === 'Anyone with a sheet’s link can open the model.') ?? [];
    expect(hits).toHaveLength(1);
    expect(hits[0]?.[1]).toBe('जिसके पास शीट का लिंक है, वह मॉडल खोल सकता है।');
    expect(en(live).filter((n) => n.includes('link can open'))).toHaveLength(1);
  });
});

describe('with no model', () => {
  const none = measuredNotes({ mode: 'no_model', region: 'local', retentionDays: 30 });
  it('says that no picture is sent, and names no provider', () => {
    const last = none[3]?.notes.map((n) => n[0]) ?? [];
    expect(last).toContain('On this server no AI model is connected, so no picture is sent anywhere.');
    for (const n of en(none)) expect(n).not.toMatch(/sent to (Google|the model|Anthropic|Gemini|Claude)/);
    expect(last[0]).toBe('Checks and pictures are stored by this service.');
  });
});

describe('both languages, each fact once', () => {
  it('has English and Hindi for every note, no repeats, and not the long lines', () => {
    const all = live.flatMap((g) => g.notes);
    for (const [e, hi] of all) {
      expect(e.length).toBeGreaterThan(0);
      expect(hi).toMatch(/[ऀ-ॿ]/);
    }
    const english = all.map((n) => n[0]);
    expect(new Set(english).size).toBe(english.length);
    const joined = english.join(' ');
    expect(joined).not.toContain('No name, phone number');
    expect(joined).not.toContain('Every photo is re-encoded');
    expect(joined).not.toContain('never leaves your phone');
  });
});

describe('a string of sentences becomes one note a sentence', () => {
  it('splits when both sides have as many, else keeps the pair', () => {
    expect(eachSentence(['One. Two.', 'एक। दो।'])).toEqual([['One.', 'एक।'], ['Two.', 'दो।']]);
    expect(eachSentence(['One. Two.', 'एक।'])).toEqual([['One. Two.', 'एक।']]);
  });
});

describe('notes are numbered through the groups, figures lettered', () => {
  it('starts each list after the notes before it', () => {
    const markup = render(
      h(Notes, {
        groups: [
          { title: 'Kept', notes: ['Checks are deleted after 30 days.', 'Issues you save.'] },
          { title: 'Not kept', notes: ['No account.'] },
        ],
      }),
    );
    expect(markup).toContain('<h2 class="notes-h">Kept</h2><ol class="notes" start="1">');
    expect(markup).toContain('<h2 class="notes-h">Not kept</h2><ol class="notes" start="3">');
    expect(markup).toContain('<span class="note-n" aria-hidden="true">1</span>');
    expect(markup).toContain('after <span class="fig">30</span> days.');
    expect(markup).toContain('<span class="note-n" aria-hidden="true">3</span>');
  });
});

// On a case-insensitive disk './Measured' also names measured.ts, so the page is loaded by its whole file name.
const PAGE = './Measured.tsx';

describe('the page before the server answers', () => {
  it('shows the heading, the loading state and a title block with no mark', async () => {
    const { Measured } = (await import(/* @vite-ignore */ PAGE)) as { Measured: () => ReactElement };
    const markup = render(h(Measured, {}));
    expect(markup).toContain('<div class="page notes-sheet">');
    expect(markup.match(/<h1 class="sr">What was measured<\/h1>/g)).toHaveLength(1);
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toMatch(/<a [^>]*href="\/privacy"/);
    expect(markup).toContain('<p class="t1">What was measured</p><p class="t2">Setout</p>');
    expect(markup).not.toContain('tb-mark');
    expect(render(h(Measured, {}), 'hi')).toContain('<h1 class="sr">क्या नापा गया</h1>');
  });
});
