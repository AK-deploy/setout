// @vitest-environment jsdom
import { createElement, createRef, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { UNIT_ANSWER } from '../../../shared/words';
import { jobProject } from '../../../shared/place/job';
import { SAMPLE_JOB } from '../../../shared/place/sample';
import { LanguageProvider } from '../lib/i18n';
import {
  BUDGET,
  NEED_HEADLINE,
  allowed,
  checkBudget,
  headings,
  inside,
  latinInHindi,
  longLabels,
  longPlaceholders,
  parse,
  retiredOn,
  seenWords,
  sentences,
  unnamed,
  type Lang,
  type Over,
} from './screen-rules';

// The screens are rendered the way their own tests render them: the project, the address and the
// stored phone are the tests' own stand-ins (no server, no browser, no model), and no effect runs.
vi.mock('../lib/project', async (original) => {
  const real = await original<typeof import('../lib/project')>();
  const { jobProject: plant } = await import('../../../shared/place/job');
  const { SAMPLE_JOB: job } = await import('../../../shared/place/sample');
  return { ...real, useProject: (id: string) => (id === 'plant-sample' ? { state: 'ready', project: plant(job) } : real.useProject(id)) };
});
vi.mock('../lib/router', async (original) => ({ ...(await original<typeof import('../lib/router')>()), useQuery: () => new URLSearchParams('') }));
vi.mock('../ui/draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const { Viewer } = await import('../ui/Viewer');
const { UnitsLive } = await import('../ui/unit/UnitsLive');
const { CamView, CheckKey } = await import('../ui/capture/CamView');
const { AnswerNamed } = await import('../ui/unit/AnswerNamed');
const { AnswerCannotRead, AnswerNoOrder } = await import('../ui/unit/AnswerNoMatch');
const { AnswerCannotPlace } = await import('../ui/unit/AnswerPlace');
const { UnitRecord } = await import('../ui/unit/UnitRecord');
const { PLANT, SAMPLE } = await import('../ui/unit/testing/checks');

const page = (node: ReactElement, lang: Lang) => parse(renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node })));

/** The stored phone of web/src/ui/setup/viewer.test.ts (`seen`) and web/src/ui/unit/units-live.test.ts: nothing stored, the cue already played. */
function phone(cueSeen: boolean): void {
  const stored = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: () => (cueSeen ? '1' : null), setItem: () => undefined });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
  vi.stubGlobal('location', { origin: 'https://example.test', search: '' });
}

/** The camera view as web/src/ui/capture/cam-view.test.ts builds it (`view`), with its key beside it as the page holds them. */
const cam = (p: Partial<Parameters<typeof CamView>[0]>, ready: boolean): ReactElement =>
  createElement(
    'div',
    null,
    createElement(CamView, {
      video: createRef<HTMLVideoElement>(),
      canvas: createRef<HTMLCanvasElement>(),
      stage: createRef<HTMLDivElement>(),
      ticks: createRef<never>(),
      on: true,
      lock: 'locked',
      calibrated: true,
      seen: [true, true],
      ...p,
    }),
    createElement(CheckKey, { ready, onCheck: () => undefined }),
  );

const onChange = () => undefined;

type Screen = () => ReactElement;
const SCREENS: Record<string, Screen> = {
  // viewer.test.ts: `render()`, the Viewer of project shanti-a with the cue already seen. That test does not pick a part
  // (it holds the entry of the first ground-floor column, A1), so the nearest state is rendered: no part picked by hand.
  s5: () => (phone(true), createElement(Viewer, { projectId: 'shanti-a' })),
  // units-live.test.ts: `page('F3')`, UnitsLive of the plant sample, a first time on this phone (nothing stored).
  s6: () => (phone(false), createElement(UnitsLive, { projectId: 'plant-sample', anchorId: 'F3' })),
  // cam-view.test.ts: `view(lang, { lock })` with CheckKey; the key is hatched until the page is ready.
  's6-cam-search': () => cam({ lock: 'searching' }, false),
  's6-cam-found': () => cam({ lock: 'locked' }, true),
  's6-cam-held': () => cam({ lock: 'held' }, true),
  's6-cam-lost': () => cam({ lock: 'lost' }, false),
  's6-cam-first': () => cam({ lock: 'locked', calibrated: false, seen: [true, false] }, false),
  // answer-named.test.ts: `screen(SAMPLE.right)` and `screen(SAMPLE.elsewhere)`, with onChange.
  's7-right': () => createElement(AnswerNamed, { check: SAMPLE.right, project: PLANT, onChange }),
  's7-elsewhere': () => createElement(AnswerNamed, { check: SAMPLE.elsewhere, project: PLANT, onChange }),
  // answer-no-match.test.ts: `noOrder()` and `cannot(SAMPLE.hidden)`.
  's7-noorder': () => createElement(AnswerNoOrder, { check: SAMPLE.noOrder, project: PLANT }),
  's7-noplate': () => createElement(AnswerCannotRead, { check: SAMPLE.hidden, project: PLANT }),
  // answer-place.test.ts: the first `m`, AnswerCannotPlace with SAMPLE.noSheet.
  's7-cannot': () => createElement(AnswerCannotPlace, { check: SAMPLE.noSheet, project: PLANT }),
};

const BUDGETS: Record<string, number> = {
  s5: BUDGET.s5,
  s6: BUDGET.s6,
  's6-cam-search': BUDGET.s6Camera,
  's6-cam-found': BUDGET.s6Camera,
  's6-cam-held': BUDGET.s6Camera,
  's6-cam-lost': BUDGET.s6Camera,
  's6-cam-first': BUDGET.s6Camera,
  's7-right': BUDGET.s7,
  's7-elsewhere': BUDGET.s7,
  's7-noorder': BUDGET.s7,
  's7-noplate': BUDGET.s7,
  's7-cannot': BUDGET.s7,
};

/** A screen that is over its budget of SPEC 6.1 for a reason the plan already gave the owner. Each entry is reported to the owner by the round. Empty is the aim. */
const OVER: Record<string, Over> = {};

/** A real breach of rules 2 to 10: key `<screen>-<lang>-<rule>`, the strings found. Every entry is a finding for the closing task and the owner. */
const KNOWN: Record<string, string[]> = {
  // Rule 2: the hidden h1 of the model page names the sheet and the job ("3D model, Shanti Residency Block A"): six words, the job's own name being three.
  's5-en-rule2': ['3D model, Shanti Residency Block A'],
  's5-hi-rule2': ['3D मॉडल, Shanti Residency Block A'],
  // Rule 3: the title block's second line is the job's own name, which the buyer wrote (four words in the sample job).
  's6-en-rule3': ['"Plant building, sample job" (4 words)'],
  's6-hi-rule3': ['"प्लांट बिल्डिंग, सैंपल जॉब" (4 words)'],
  's7-right-en-rule3': ['"Plant building, sample job" (4 words)'],
  's7-right-hi-rule3': ['"प्लांट बिल्डिंग, सैंपल जॉब" (4 words)'],
  's7-elsewhere-en-rule3': ['"Plant building, sample job" (4 words)'],
  's7-elsewhere-hi-rule3': ['"प्लांट बिल्डिंग, सैंपल जॉब" (4 words)'],
  's7-noorder-en-rule3': ['"Plant building, sample job" (4 words)'],
  's7-noorder-hi-rule3': ['"प्लांट बिल्डिंग, सैंपल जॉब" (4 words)'],
  's7-noplate-en-rule3': ['"Plant building, sample job" (4 words)'],
  's7-noplate-hi-rule3': ['"प्लांट बिल्डिंग, सैंपल जॉब" (4 words)'],
  's7-cannot-en-rule3': ['"Plant building, sample job" (4 words)'],
  's7-cannot-hi-rule3': ['"प्लांट बिल्डिंग, सैंपल जॉब" (4 words)'],
  // Rule 2: the Hindi of three of the fixed answers (UNIT_ANSWER, and CANNOT_PLACE in shared/place/words.ts) is five words where the rule gives four.
  's7-elsewhere-hi-rule2': ['सही मॉडल, प्लान में दूसरी जगह'],
  's7-noplate-hi-rule2': ['प्लेट पढ़ी नहीं जा सकी'],
  's7-cannot-hi-rule2': ['जगह तय नहीं हो सकी'],
  // Rule 10: the setting-out sketch of the unit start is an svg with role="group" and a name, not role="img" (UnitsLive, the first-time step).
  's6-en-rule10': ['<svg class="sk fsheet keep" viewBox="0 0 360 384" role="group" aria-label="Sheet F3, stations 1 and 2">'],
  's6-hi-rule10': ['<svg class="sk fsheet keep" viewBox="0 0 360 384" role="group" aria-label="शीट F3, स्टेशन 1 और 2">'],
  // Rule 2, the Details sheet in Hindi: the wait for what an agent receives is the h2 "लोड हो रहा है" (four words; the rule gives a section title two).
  's7-record-hi-rule2': ['लोड हो रहा है'],
};

const ANSWERS = Object.values(UNIT_ANSWER).flatMap((w) => [w.en, w.hi]);
/** Fixed answers a screen may show as text: the unit answers of `UNIT_ANSWER` (shared/words.ts) on the five answers; none elsewhere. */
const FIXED: Record<string, string[]> = Object.fromEntries(Object.keys(SCREENS).map((k) => [k, k.startsWith('s7') ? ANSWERS : []]));

/** The job, place and product names and the buyer's own labels the screens show, copied from the sample job (shared/place/sample.ts) and the demo project. */
const PLANT_JOB = jobProject(SAMPLE_JOB);
const NAMES = [
  PLANT_JOB.name,
  PLANT_JOB.place ?? '',
  'Shanti Residency Block A',
  'Baner, Pune',
  // The buyer's own activity names, from the sample job's schedule (the order line of the unit, shown as data).
  ...(SAMPLE_JOB.records.p6_activities ?? []).map((a) => a.name),
];

/** Places left out of the count: the value cells of the model page (data). */
const WITHOUT: Record<string, string | undefined> = { s5: '.val' };

for (const key of Object.keys(SCREENS)) {
  describe(key, () => {
    for (const lang of ['en', 'hi'] as const) {
      const whole = page(SCREENS[key]!(), lang);
      // The model page ships its element list as a hidden list of buttons (`.s5 .plist button`: clip-path inset(50%) in
      // web/src/ui/model.css; SPEC section 7). A sighted person does not read it, so the text rules read the page without it.
      const root = parse(whole.innerHTML);
      if (key === 's5') for (const el of Array.from(root.querySelectorAll('.plist'))) el.remove();
      const name = `${key}-${lang}`;
      const known = (rule: string) => KNOWN[`${name}-${rule}`] ?? [];

      describe(lang, () => {
        it('rule 1: the word budget', () => {
          const n = seenWords(root, WITHOUT[key]).length;
          expect(checkBudget(name, n, allowed(BUDGETS[key]!, lang), OVER)).toBeUndefined();
        });

        it('rule 2: one heading of at most four words', () => {
          const { h1, h2 } = headings(root);
          // The camera view is a part of the unit page (its h1 is the page's), so it holds none.
          expect(h1).toHaveLength(key.startsWith('s6-cam') ? 0 : 1);
          const long = [...h1.filter((w) => w.length > 4 && !NEED_HEADLINE.test(w.join(' '))), ...h2.filter((w) => w.length > 2)];
          expect(long.map((w) => w.join(' '))).toEqual(known('rule2'));
        });

        it('rule 3: labels of at most three words', () => {
          expect(longLabels(root)).toEqual(known('rule3'));
        });

        it('rule 4: no sentence outside its places', () => {
          expect(sentences(root, FIXED[key])).toEqual(known('rule4'));
        });

        it('rules 5 and 6: nothing retired, nothing about the inside', () => {
          expect(retiredOn(root)).toEqual(known('rule5'));
          expect(inside(root)).toEqual(known('rule6'));
        });

        it('rule 8: placeholders', () => {
          expect(longPlaceholders(root)).toEqual(known('rule8'));
        });

        if (lang === 'hi') {
          it('rule 9: no English left on a Hindi screen', () => {
            expect(latinInHindi(root, NAMES)).toEqual(known('rule9'));
          });
        }

        it('rule 10: every picture is named or hidden', () => {
          expect(unnamed(whole)).toEqual(known('rule10'));
        });

        if (key.startsWith('s6-cam')) {
          it('S6: the one seen word of the view is the key\'s; the status is a sentence in this language', () => {
            const view = root.querySelector('.cam')!;
            expect(view).not.toBeNull();
            expect(seenWords(view)).toEqual([]);
            const status = root.querySelector('[role="status"].sr, .sr[role="status"]');
            expect(status).not.toBeNull();
            const said = (status!.textContent ?? '').trim();
            expect(said.length).toBeGreaterThan(10);
            expect(/[ऄ-ह]/.test(said)).toBe(lang === 'hi');
            expect(seenWords(root)).toEqual([lang === 'en' ? 'Check' : 'जाँचें']);
          });
        }

        if (key === 's5') {
          it('S5: the owner\'s first sentence is gone', () => {
            expect(root.textContent ?? '').not.toMatch(/tap an?|to see its|schedule data/i);
            expect(root.querySelector('.sh-seg')).toBeNull();
            for (const q of Array.from(root.querySelectorAll('input, textarea'))) expect(q.hasAttribute('placeholder')).toBe(false);
          });
        }

        if (key.startsWith('s7')) {
          // SPEC S7 item 5. The rows are `dl.rows > div > dt.lab`: the label is a pictogram (`svg.pg`, hidden from a
          // screen reader) with its name in an `.sr` text beside it, or a picture with its own role and name.
          it('S7: every planned row\'s label is a pictogram with a name', () => {
            const labels = Array.from(root.querySelectorAll('.rows > div > dt.lab'));
            expect(labels.length).toBeGreaterThan(0);
            for (const label of labels) {
              expect(label.querySelector('svg.pg'), label.outerHTML.slice(0, 80)).not.toBeNull();
              const named = label.querySelector('[role="img"][aria-label]');
              const said = (label.querySelector('.sr')?.textContent ?? '').trim();
              expect(named !== null || said !== '', label.outerHTML.slice(0, 80)).toBe(true);
              if (said !== '' && lang === 'hi') expect(said, 'the name is in Hindi').toMatch(/[ऄ-ह]/);
            }
          });
        }
      });
    }
  });
}

describe('s7-record', () => {
  // unit-record.test.ts: `render(h(UnitRecord, { check: SAMPLE.right }))`.
  for (const lang of ['en', 'hi'] as const) {
    const root = page(createElement(UnitRecord, { check: SAMPLE.right }), lang);
    it(`rule 2 and rule 10, ${lang}`, () => {
      const { h1, h2 } = headings(root);
      expect(h1).toHaveLength(1);
      const long = [...h1.filter((w) => w.length > 4 && !NEED_HEADLINE.test(w.join(' '))), ...h2.filter((w) => w.length > 2)];
      expect(long.map((w) => w.join(' '))).toEqual(KNOWN[`s7-record-${lang}-rule2`] ?? []);
      expect(unnamed(root)).toEqual(KNOWN[`s7-record-${lang}-rule10`] ?? []);
    });
  }
});

describe('the exceptions', () => {
  it('every exception is still needed', () => {
    const screens = new Set([...Object.keys(SCREENS), 's7-record']);
    for (const k of [...Object.keys(OVER), ...Object.keys(KNOWN)]) {
      const m = /^(.+)-(en|hi)(-rule\d+)?$/.exec(k);
      expect(m, k).not.toBeNull();
      expect(screens.has(m![1]!), k).toBe(true);
    }
  });
});
