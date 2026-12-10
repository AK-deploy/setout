// @vitest-environment jsdom
// SPEC section 6, rules 1 to 10, held on the start screens as their own tests render them,
// in English and in Hindi, from the product's own word lists. The rules are the functions of
// ./screen-rules. Each builder below copies the rendering of the test file it names.
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark } from '../../../shared/api';
import { demoProject } from '../../../shared/demo';
import type { Finding, FindingStatus } from '../../../shared/findings';
import { jobProject } from '../../../shared/place/job';
import { SAMPLE_JOB } from '../../../shared/place/sample';
import { linkReport, type BuyerRecords } from '../../../shared/records';
import type { Project } from '../../../shared/types';
import { LanguageProvider, useT } from '../lib/i18n';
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

// What the screens' own tests mock, in one place: the jobs the phone holds (none: a first
// visit), the projects the start screens read, the query of the Settings route, a run's picture.
const projects: Record<string, Loaded> = {};
type Loaded = { state: 'loading' } | { state: 'ready'; project: Project };

vi.mock('../lib/project', async () => {
  const real = await vi.importActual<typeof import('../lib/project')>('../lib/project');
  return { ...real, heldJobs: () => [], useProject: (id: string): Loaded => projects[id] ?? { state: 'loading' } };
});
vi.mock('../lib/router', async (original) => ({ ...(await original<typeof import('../lib/router')>()), useQuery: () => new URLSearchParams('') }));
vi.mock('../ui/draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const { LanguageBlock } = await import('../ui/kit/LanguageBlock');
const { Home } = await import('../ui/Home');
const { plantProject } = await import('../ui/start/jobs');
const { Returning } = await import('../ui/start/Returning');
const { ChecksSheet } = await import('../ui/start/RevisionTable');
const { RecordsPage } = await import('../ui/unit/Records');
const { Sheets } = await import('../ui/Sheets');
const { Privacy } = await import('../ui/Privacy');
// On a case-insensitive disk '../ui/start/Measured' also names measured.ts, so the page is loaded by its whole file name.
const PAGE = '../ui/start/Measured.tsx';
const { Measured } = (await import(/* @vite-ignore */ PAGE)) as { Measured: () => ReactElement };
const { Notes } = await import('../ui/start/Notes');
const { MEASURED_TITLE, measuredNotes } = await import('../ui/start/measured');
const { getDemo } = await import('../lib/project');

// sheets-page.test.ts and revision-table.test.ts run with no browser address of their own: a page is not on a local host.
vi.stubGlobal('location', { origin: 'http://localhost', host: '' });

const page = (node: ReactElement, lang: Lang) => parse(renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node })));

// ---- the data each screen's own test gives ----

// returning.test.ts: two jobs, both loaded.
const PLANT = { id: 'plant-sample', name: 'Plant building, sample job' };
const SHANTI = { id: 'shanti-a', name: 'Shanti Residency · Block A' };
const JOBS = [PLANT, SHANTI];

// revision-table.test.ts: three checks of one project (the helpers are copied from that file).
let counter = 0;
function finding(n: number, status: FindingStatus, over: Partial<Finding> = {}): Finding {
  counter += 1;
  const deviation = status === 'missing' || status === 'shifted' || status === 'different';
  return {
    n,
    elementId: `E${counter}`,
    kind: 'column',
    label: `Column B${n} · second floor`,
    status,
    confidence: 0.95,
    box: [0.554, 0.309, 0.571, 0.361],
    note: '',
    severity: deviation ? 'high' : 'none',
    why: '',
    reference: '',
    secondLook: 'none',
    ...over,
  };
}
const mark = (n: number): Mark => ({ n, elementId: `E${n}`, box: [0.55, 0.3, 0.58, 0.37], hull: [[0.55, 0.3], [0.58, 0.3], [0.58, 0.37], [0.55, 0.37]], area: 0.02, depth: 10 });
function run(id: string, findings: Finding[], over: Partial<CheckRun> = {}): CheckRun {
  return {
    id,
    createdAt: '2026-12-08T08:21:00Z',
    projectId: 'shanti-a',
    projectName: 'Shanti Residency Block A',
    anchorId: 'P1',
    source: 'upload',
    mode: 'live',
    model: 'gemini-3.5-flash',
    appVersion: '1',
    durationMs: 96000,
    usage: { inputTokens: 1, outputTokens: 1 },
    costUsd: 0.05,
    costInr: 3.97,
    width: 1200,
    height: 900,
    marks: findings.map((f) => mark(f.n)),
    findings,
    warnings: [],
    hashes: { photo: 'a'.repeat(64), design: 'f'.repeat(64) },
    images: { photo: `/api/checks/${id}/image/photo`, design: `/api/checks/${id}/image/design` },
    ...over,
  } as unknown as CheckRun;
}
const passes = (from: number, count: number): Finding[] => Array.from({ length: count }, (_, i) => finding(from + i, 'as_designed'));
const decided = { verdict: 'confirmed', at: '2026-12-08T09:00:00Z' } as const;
const measured = (id: string, over: Partial<CheckRun> = {}): CheckRun =>
  run(
    id,
    [
      finding(2, 'shifted', { decision: decided }),
      finding(19, 'missing', { decision: decided }),
      finding(51, 'missing'),
      finding(56, 'cannot_judge', { secondLook: 'disagreed' }),
      finding(68, 'different'),
      ...passes(200, 70),
    ],
    over,
  );
const clear = (id: string, over: Partial<CheckRun> = {}): CheckRun => run(id, passes(200, 20), over);
const noModel = (id: string, over: Partial<CheckRun> = {}): CheckRun => run(id, [], { mode: 'standin', source: 'virtual', ...over });
const RUNS: CheckRun[] = [
  clear('c-old', { createdAt: '2026-12-07T06:02:00Z', source: 'live' }),
  measured('c-new', { createdAt: '2026-12-08T08:21:00Z' }),
  noModel('c-mid', { createdAt: '2026-12-07T10:40:00Z' }),
];

// order-schedule.test.ts: the sample job's own records.
const recordsResponse = (records: BuyerRecords) => ({
  projectId: SAMPLE_JOB.id,
  sample: true as const,
  source: 'examples/plant-building/job.json',
  records,
  report: linkReport(records, SAMPLE_JOB.equipment),
});

// measured.test.ts: a model is connected (the health the server reports).
const LIVE = { mode: 'live', provider: 'gemini', region: 'asia-south1', retentionDays: 30 } as const;

/** The measured page's notes with a model connected, as Measured.tsx lays them out once the server has answered. */
function MeasuredNotes(): ReactElement {
  const { t } = useT();
  return createElement(Notes, { groups: measuredNotes(LIVE).map((g) => ({ title: t(...g.title), notes: g.notes.map((n) => t(...n)) })) });
}

// The wordmark is the product's name drawn: its letters stand as the text nodes 'Set' and 'ut' round a drawn o.
// It is counted as one word, as home.test.ts counts it, and its pieces are the product's name in rule 9.
const WORDMARK = ['Setout', 'Set', 'ut'];

// ---- the screens ----

interface Screen {
  key: string;
  /** Builds the screen as its own test renders it. Called once a render, so a mutable fixture is set here. */
  build: () => ReactElement;
  /** The budget in seen words (SPEC 6.1); undefined where the page is the one page of sentences. */
  budget?: (root: HTMLElement) => number;
  /** A selector for what is data and left out of the count. */
  without?: string;
  /** A selector for what is not the screen: paper the screen only lays on its desk, and the print copy, which stays hidden on the screen. */
  leave?: string;
  /** The page is made of sentences (the measured page): only rules 2, 8, 9 and 10 are run. */
  prose?: boolean;
  /** Fixed answers this screen may show as text (strings the word lists hold and the SPEC shows on the face). */
  fixed: readonly string[];
  /** Job, place and product names and the buyer's own labels the screen shows (copied from the test data). */
  names: readonly string[];
  /** The decision 7 check applies (every screen but S0 and Settings). */
  noSwitch: boolean;
}

const SCREENS: Screen[] = [
  {
    key: 's0',
    // language-block.test.ts: the block alone.
    build: () => createElement(LanguageBlock, { onDone: () => undefined }),
    budget: () => BUDGET.s0,
    fixed: [],
    names: [],
    noSwitch: false,
  },
  {
    key: 's1-first',
    // home.test.ts: a first visit, the phone holds no job.
    build: () => createElement(Home),
    budget: () => BUDGET.s1First,
    fixed: [],
    // The sample job's name (home.test.ts PLANT) and the product's name.
    names: ['Plant building, sample job', ...WORDMARK],
    noSwitch: true,
  },
  {
    key: 's1-returning',
    // returning.test.ts: two jobs, both loaded.
    build: () => {
      projects['plant-sample'] = { state: 'ready', project: plantProject() };
      projects['shanti-a'] = { state: 'ready', project: getDemo() };
      return createElement(Returning, { jobs: JOBS, onChange: () => undefined });
    },
    budget: () => BUDGET.s1Returning + JOBS.length * BUDGET.s1PerJob,
    fixed: [],
    // The two jobs' names and places as the test data gives them (returning.test.ts PLANT, SHANTI), in the product's own spelling.
    names: ['Plant building, sample job', 'Level 3 plant room', 'Shanti Residency Block A', 'Baner, Pune', ...WORDMARK],
    noSwitch: true,
  },
  {
    key: 'checks',
    // revision-table.test.ts: three checks of one project.
    build: () => createElement(ChecksSheet, { runs: RUNS }),
    budget: () => BUDGET.checks + RUNS.length * BUDGET.checksPerCheck,
    fixed: [],
    // The project's name (revision-table.test.ts run()).
    names: ['Shanti Residency Block A'],
    noSwitch: true,
  },
  {
    key: 'records',
    // order-schedule.test.ts: the sample job's records. The rows of the table are data.
    build: () => {
      projects[SAMPLE_JOB.id] = { state: 'ready', project: jobProject(SAMPLE_JOB) };
      return createElement(RecordsPage, { projectId: SAMPLE_JOB.id, response: recordsResponse(SAMPLE_JOB.records) });
    },
    budget: () => BUDGET.records,
    without: 'tbody',
    fixed: [],
    // The sample job's name.
    names: ['Plant building, sample job'],
    noSwitch: true,
  },
  {
    key: 'sheets',
    // sheets-page.test.ts: the sample job.
    build: () => {
      projects[SAMPLE_JOB.id] = { state: 'ready', project: jobProject(SAMPLE_JOB) };
      return createElement(Sheets, { projectId: SAMPLE_JOB.id });
    },
    budget: (root) => root.querySelectorAll('li.sh-one').length * BUDGET.sheetsPerSheet,
    // The printed pages lie on the desk as paper and keep their own words; the print copy is hidden on the screen.
    leave: '.sh-a4, .pr-print',
    fixed: [],
    // The sample job's name and the room of its floor sheet.
    names: ['Plant building, sample job', 'Level 3 plant room'],
    noSwitch: true,
  },
  {
    key: 'settings',
    // privacy.test.ts: Settings before the server answers.
    build: () => createElement(Privacy),
    budget: () => BUDGET.settings,
    fixed: [],
    names: WORDMARK,
    noSwitch: false,
  },
  {
    key: 'measured',
    // measured.test.ts: the notes with a model connected (the page itself stands loading until the server answers, and its h1 is held below).
    build: () => createElement(MeasuredNotes),
    prose: true,
    fixed: [],
    // The provider and the region the server reports (measured.test.ts LIVE), as the notes name them (the notes cut the 1 of the region into a figure).
    names: ['Google', 'Gemini', 'API', 'asia-south'],
    noSwitch: true,
  },
];

// A screen over its budget of SPEC 6.1 for a reason the plan already gave the owner.
// Each entry is reported to the owner by the round. Empty is the aim.
const OVER: Record<string, Over> = {
  // Heads When, View, Result, the title Checks, the project's four words, Day report, and the day and time of each check lettered as words (Dec, pm, am): 15 against 8 plus 2 a check of three.
  'checks-en': { words: 15, why: 'the day and time of each check are lettered as words (Dec, pm, am) and count; the screen is one word over its 8 plus 2 a check' },
  // Order, Unit, Delivery, Submittal, Records, and the job's name of four words in the title block: 9 against 6.
  'records-en': { words: 9, why: 'the job name of the sample job stands in the title block with four words (Plant building, sample job); the screen has 5 words of its own' },
  'records-hi': { words: 9, why: 'the job name of the sample job stands in the title block with four words (प्लांट बिल्डिंग, सैंपल जॉब); the screen has 5 words of its own' },
  // Setout (as one word), Language, English, हिन्दी, What was measured, Checks and issues, Erase, Settings: 12 against 10.
  'settings-en': { words: 12, why: 'the three rows of the design say 8 words and the two names of the languages and the wordmark add 4; the design budget of 10 does not count them' },
};

// A real breach of rules 2 to 10 that was not plain to fix: key `<screen>-<lang>-<rule>`, the strings found.
// Each entry is a finding for the closing task and the owner.
const KNOWN: Record<string, string[]> = {
  // The block alone is a dialog named by its aria-label; the page behind it carries the h1.
  's0-en-2': ['no h1'],
  's0-hi-2': ['no h1'],
  // The time of a check is lettered with am and pm on a Hindi screen (whenParts in RevisionTable.tsx).
  'checks-hi-9': ['pm', 'pm', 'am'],
  // The title block's second line holds the job's name, which is four words (a name from the data, not a label the product wrote).
  'records-en-3': ['"Plant building, sample job" (4 words)'],
  'records-hi-3': ['"प्लांट बिल्डिंग, सैंपल जॉब" (4 words)'],
  'sheets-en-3': ['"Plant building, sample job" (4 words)'],
  'sheets-hi-3': ['"प्लांट बिल्डिंग, सैंपल जॉब" (4 words)'],
};

const known = (key: string): string[] => KNOWN[key] ?? [];

/** The screen as a person sees it: what is not the screen is taken out of the page. */
function seen(screen: Screen, lang: Lang): HTMLElement {
  const root = page(screen.build(), lang);
  if (screen.leave) for (const el of Array.from(root.querySelectorAll(screen.leave))) el.remove();
  return root;
}

/** The seen words of a screen; the wordmark counts as one word. */
function count(screen: Screen, root: HTMLElement): number {
  const sel = [screen.without, '.wm'].filter(Boolean).join(', ');
  return seenWords(root, sel).length + root.querySelectorAll('.wm').length;
}

for (const screen of SCREENS) {
  describe(screen.key, () => {
    for (const lang of ['en', 'hi'] as const) {
      const root = () => seen(screen, lang);
      const key = `${screen.key}-${lang}`;

      describe(lang, () => {
        if (screen.budget) {
          it('rule 1: the word budget', () => {
            const r = root();
            expect(checkBudget(key, count(screen, r), allowed(screen.budget!(r), lang), OVER)).toBeUndefined();
          });
        }

        it('rule 2: one heading of at most four words', () => {
          const problems: string[] = [];
          const r = root();
          const { h1, h2 } = screen.prose ? { h1: headings(page(createElement(Measured), lang)).h1, h2: headings(r).h2 } : headings(r);
          if (h1.length !== 1) problems.push(h1.length === 0 ? 'no h1' : `${h1.length} h1`);
          for (const words of h1) if (words.length > 4 && !NEED_HEADLINE.test(words.join(' '))) problems.push(`h1: ${words.join(' ')}`);
          for (const words of h2) if (words.length > 2) problems.push(`h2: ${words.join(' ')}`);
          if (screen.prose) {
            expect(h2.length).toBeGreaterThan(0);
            // the page's own heading is the title the word list holds
            expect(h1[0]?.join(' ')).toBe(MEASURED_TITLE[lang === 'en' ? 0 : 1]);
          }
          expect(problems).toEqual(known(`${key}-2`));
        });

        if (!screen.prose) {
          it('rule 3: labels of at most three words', () => {
            expect(longLabels(root())).toEqual(known(`${key}-3`));
          });

          it('rule 4: no sentence outside its places', () => {
            expect(sentences(root(), screen.fixed)).toEqual(known(`${key}-4`));
          });

          it('rules 5 and 6: nothing retired, nothing about the inside', () => {
            const r = root();
            expect(retiredOn(r)).toEqual(known(`${key}-5`));
            expect(inside(r)).toEqual(known(`${key}-6`));
          });
        }

        it('rule 8: placeholders', () => {
          expect(longPlaceholders(root())).toEqual(known(`${key}-8`));
        });

        if (lang === 'hi') {
          it('rule 9: no English left on a Hindi screen', () => {
            expect(latinInHindi(root(), screen.names)).toEqual(known(`${key}-9`));
          });
        }

        it('rule 10: every picture is named or hidden', () => {
          expect(unnamed(root())).toEqual(known(`${key}-10`));
        });

        if (screen.noSwitch) {
          it('decision 7: no language switch on the screen', () => {
            const r = root();
            expect(r.textContent ?? '').not.toContain(lang === 'en' ? 'हिन्दी' : 'English');
            expect(r.querySelector('nav.lang')).toBeNull();
            expect(r.querySelector('[hreflang]')).toBeNull();
          });
        }
      });
    }
  });
}

describe('S0: the two words', () => {
  const block = (lang: Lang) => page(createElement(LanguageBlock, { onDone: () => undefined }), lang);

  it('is a dialog of two buttons, English first, with no pressed state', () => {
    const root = block('en');
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    const buttons = Array.from(root.querySelectorAll('button'));
    expect(buttons).toHaveLength(2);
    expect(buttons[0]!.getAttribute('lang')).toBe('en');
    expect(buttons[0]!.textContent).toBe('English');
    expect(buttons[1]!.getAttribute('lang')).toBe('hi');
    expect(buttons[1]!.textContent).toBe('हिन्दी');
    for (const b of buttons) expect(b.hasAttribute('aria-pressed')).toBe(false);
  });

  it('says the same two words in both renders', () => {
    const words = (root: HTMLElement) => Array.from(root.querySelectorAll('button')).map((b) => b.textContent);
    expect(words(block('hi'))).toEqual(words(block('en')));
  });
});

describe('the lists of exceptions', () => {
  it('every exception is still needed', () => {
    const names = new Set(SCREENS.flatMap((s) => ['en', 'hi'].map((l) => `${s.key}-${l}`)));
    for (const key of Object.keys(OVER)) expect(names.has(key), key).toBe(true);
    for (const key of Object.keys(KNOWN)) expect(names.has(key.replace(/-\d+$/, '')), key).toBe(true);
  });
});
