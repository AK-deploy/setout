// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type ReadField, type Trust } from '../../../shared/reading';
import { LanguageProvider } from '../lib/i18n';
import { BLANK_FORM, type SpecForm } from '../lib/specForm';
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
  unitsTwice,
  unnamed,
  type Lang,
  type Over,
} from './screen-rules';

// The three screens are rendered the way their own tests render them: the session and the query
// are the test's own stand-ins (no server, no browser, no model), and no effect runs.
const state = vi.hoisted(() => ({ query: '', store: {} as Record<string, unknown> }));
vi.mock('../lib/router', async (original) => ({ ...(await original<typeof import('../lib/router')>()), useQuery: () => new URLSearchParams(state.query) }));
vi.mock('../lib/session', async (original) => ({
  ...(await original<typeof import('../lib/session')>()),
  recall: (key: string) => state.store[key],
  remember: () => undefined,
  forget: () => undefined,
}));

const { NewProject } = await import('../ui/NewProject');
const { useNewProject } = await import('../ui/setup/useNewProject');
const { DrawingField, DrawingPanel } = await import('../ui/setup/DrawingStep');
const { SheetsField, SheetsPanel } = await import('../ui/setup/SheetsStep');

const page = (node: ReactElement, lang: Lang) => parse(renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node })));

// The test data of web/src/ui/setup/new-project.test.ts, drawing-step.test.ts and sheets-step.test.ts, copied as they are.
const SAMPLE_VALUES: Record<FieldKey, string> = {
  baysX: '3600, 4200, 3600',
  baysZ: '4000, 4500',
  storeys: '4',
  storeyHeight: '3000',
  plinth: '450',
  columnX: '230',
  columnZ: '450',
  beamWidth: '230',
  beamDepth: '450',
  slab: '125',
  concreteGrade: 'M25',
  steelGrade: 'Fe 500D',
  columnBars: '4 nos. 16 mm + 4 nos. 12 mm',
};

const complete: SpecForm = {
  ...BLANK_FORM,
  ...SAMPLE_VALUES,
  name: 'Shanti Residency Block A',
  place: 'Baner, Pune',
  castStoreys: '2',
  brickworkStoreys: '1',
  columnsAbove: true,
  edgeProtection: 'yes',
  scaffold: 'left',
  anchors: [{ node: 'C1', face: 'south', height: 1.3 }],
};

const fieldOf = (key: FieldKey, trust: Trust, extra: Partial<ReadField> = {}): ReadField => ({ key, label: FIELD_LABEL[key], value: SAMPLE_VALUES[key], readAs: SAMPLE_VALUES[key], trust, ...extra });

/** Every value read, the second string of bays in doubt: its figures add up to 8500, the sheet prints 9000. */
const doubtful: DrawingReading = {
  title: '',
  units: 'mm',
  fields: FIELD_KEYS.map((key) => (key === 'baysZ' ? fieldOf(key, 'unsure', { overallMm: 9000 }) : fieldOf(key, 'read'))),
  missing: [],
  notes: [],
  needsReview: true,
};
const stored = (confirmed: FieldKey[]) => ({ reading: doubtful, model: 'm', seconds: 1, costInr: 0, confirmed });

function Drawing() {
  const p = useNewProject();
  return createElement('div', null, createElement(DrawingField, { p }), createElement('hr'), createElement(DrawingPanel, { p }));
}

function Sheets() {
  const p = useNewProject();
  return createElement('div', null, createElement(SheetsField, { p }), createElement('hr'), createElement(SheetsPanel, { p }));
}

// Each function sets what its own test sets and hands back the element; the page is rendered straight after.
type Screen = (lang: Lang) => ReactElement;
const SCREENS: Record<string, Screen> = {
  // new-project.test.ts: `given({})`, the page with nothing typed and no reading.
  s8: () => {
    state.store = {};
    state.query = '';
    return createElement(NewProject);
  },
  // drawing-step.test.ts: `render(complete, stored([]))`, DrawingField and DrawingPanel in one fragment, the second string of bays in doubt.
  's8-read': () => {
    state.store = { draftProject2: complete, draftReading: stored([]) };
    state.query = '';
    return createElement(Drawing);
  },
  // sheets-step.test.ts: `render(complete)`, SheetsField and SheetsPanel in one fragment.
  's8-step2': () => {
    state.store = { draftProject2: complete };
    state.query = '';
    return createElement(Sheets);
  },
};

/** A screen that is over its budget of SPEC 6.1 for a reason the plan already gave the owner. Each entry is reported to the owner by the round. Empty is the aim. */
const OVER: Record<string, Over> = {};

/** A real breach of rules 2 to 10: key `<screen>-<lang>-<rule>`, the strings found. Every entry is a finding for the closing task and the owner. */
const KNOWN: Record<string, string[]> = {
  // Rule 3, new-project plan, for the owner, 2: PLAN_WORDS.columnsAbove is seven words (English) and seven (Hindi). The Hindi
  // label of the brickwork storeys is five words where the English one is short; it is a finding of the same kind.
  's8-step2-en-rule3': ['"Columns of the next storey are cast" (7 words)'],
  's8-step2-hi-rule3': ['"ईंट के काम वाली मंज़िलें" (5 words)', '"अगली मंज़िल के कॉलम ढल चुके हैं" (7 words)'],
  // Rule 8: the Hindi placeholder of the name cell is three words ("प्रोजेक्ट का नाम"); the rule allows two. Held by new-project.test.ts as the Hindi text.
  's8-hi-rule8': ['प्रोजेक्ट का नाम'],
};

// Fixed answers each screen may show as text: none (every sentence of these screens is a mark, a figure or a label).
const FIXED: Record<string, string[]> = { s8: [], 's8-read': [], 's8-step2': [] };

// The job and place names the screens show, copied from the test data above (`complete.name`, `complete.place`).
const NAMES = ['Shanti Residency Block A', 'Baner,', 'Baner', 'Pune'];

const BUDGETS: Record<string, number> = { s8: BUDGET.s8, 's8-read': BUDGET.s8, 's8-step2': BUDGET.s8 };

for (const key of Object.keys(SCREENS)) {
  describe(key, () => {
    for (const lang of ['en', 'hi'] as const) {
      const root = page(SCREENS[key]!(lang), lang);
      const name = `${key}-${lang}`;
      const known = (rule: string) => KNOWN[`${name}-${rule}`] ?? [];

      describe(lang, () => {
        it('rule 1: the word budget', () => {
          const n = seenWords(root).length;
          expect(checkBudget(name, n, allowed(BUDGETS[key]!, lang), OVER)).toBeUndefined();
        });

        it('rule 2: one heading of at most four words', () => {
          const { h1, h2 } = headings(root);
          // The h1 is the page's (its title block). s8-read and s8-step2 are the body of the page as its own tests
          // render it (a field and a panel), so they hold none; the page holds the one h1 on s8.
          expect(h1).toHaveLength(key === 's8' ? 1 : 0);
          for (const words of h1) expect(words.length <= 4 || NEED_HEADLINE.test(words.join(' '))).toBe(true);
          expect(h2.filter((w) => w.length > 2).map((w) => w.join(' '))).toEqual(known('rule2'));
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
          expect(unnamed(root)).toEqual(known('rule10'));
        });
      });
    }
  });
}

describe('s8: the owner\'s fourth and fifth sentences are gone, the unit stands once', () => {
  for (const lang of ['en', 'hi'] as const) {
    it(`rule 7, ${lang}`, () => {
      const root = page(SCREENS.s8!(lang), lang);
      const seen = root.textContent ?? '';
      expect(seen).not.toMatch(/nothing is saved|until you save|upload|sizes in mm|photo, scan/i);
      expect(unitsTwice(root, 'mm')).toBe(1);
      const holder = [...root.querySelectorAll('[aria-label]')].find((e) => (e.textContent ?? '').trim() === 'mm');
      expect(holder).toBeDefined();
      expect(holder!.getAttribute('aria-label')).toBe(lang === 'en' ? 'All sizes in millimetres' : 'सभी नाप मिलीमीटर में');
    });
  }
});

describe('s8-read: every figure in doubt carries its name', () => {
  for (const lang of ['en', 'hi'] as const) {
    it(lang, () => {
      const root = page(SCREENS['s8-read']!(lang), lang);
      const unsure = [...root.querySelectorAll('input.figf.is-unsure')];
      expect(unsure.length).toBeGreaterThan(0);
      for (const input of unsure) {
        const id = input.getAttribute('aria-describedby');
        expect(id).toBeTruthy();
        expect(root.querySelector(`#${id}`)?.textContent).toBe(lang === 'en' ? 'Check this figure' : 'यह आँकड़ा जाँचें');
      }
    });
  }
});

describe('the exceptions', () => {
  it('every exception is still needed', () => {
    const screens = new Set(Object.keys(SCREENS));
    for (const k of [...Object.keys(OVER), ...Object.keys(KNOWN)]) {
      const m = /^(.+)-(en|hi)(-rule\d+)?$/.exec(k);
      expect(m, k).not.toBeNull();
      expect(screens.has(m![1]!), k).toBe(true);
    }
  });
});
