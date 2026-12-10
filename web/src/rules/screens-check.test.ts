// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEMO_DEFECTS, demoProject } from '../../../shared/demo';
import type { Finding, FindingStatus } from '../../../shared/findings';
import { scoreCheck, type Score } from '../check/score';
import { LanguageProvider } from '../lib/i18n';
import { SiteSheet, type SiteSheetProps } from '../ui/capture/SiteSheet';
import { FindingSheet } from '../ui/result/FindingSheet';
import type { JustMade } from '../ui/result/just-made';
import { resultOf } from '../ui/result/model';
import { RecordSheet } from '../ui/result/RecordSheet';
import { ResultSheet } from '../ui/result/ResultSheet';
import { decision, eight, mark, run } from '../ui/result/testing';
import {
  BUDGET,
  INSIDE,
  NEED_HEADLINE,
  allowed,
  checkBudget,
  headings,
  latinInHindi,
  longLabels,
  longPlaceholders,
  parse,
  retiredOn,
  seenTexts,
  seenWords,
  sentences,
  unnamed,
  type Lang,
  type Over,
} from './screen-rules';

// The pictures of the result screens need the stored picture: as in the screens' own tests.
vi.mock('../ui/draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

/**
 * The way every screen's own test renders: no effect runs, so a screen stands as it does before the server
 * answers unless its test gives it data. A grid range such as C2-C3 (the product sets it with a non-breaking
 * hyphen) is two grid marks: the rules' mark pattern takes one mark at a time, so a range is read as its two marks.
 */
const page = (node: ReactElement, lang: Lang): HTMLElement => {
  const root = parse(renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node })));
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    n.nodeValue = (n.nodeValue ?? '').replace(/([A-Z]\d+)[‑-]([A-Z]\d+)/g, '$1 $2');
  }
  return root;
};

// ---- the screens, each built exactly as its own test file builds it ----

// S2: web/src/ui/capture/site-sheet.test.ts, `base` and `draw` (the states `looking` and `waiting`).
const siteBase: SiteSheetProps = {
  project: demoProject(),
  spot: 'P1',
  onSpot: () => undefined,
  storey: 'all',
  onStorey: () => undefined,
  phase: 'looking',
  expectedMs: 30000,
  noModel: false,
  unsupported: false,
  scene: createElement('div', { className: 'scene-view' }),
  onTurn: () => undefined,
  onCheck: () => undefined,
  onStop: () => undefined,
  onClosed: () => undefined,
};
const site = (over: Partial<SiteSheetProps>): ReactElement => createElement(SiteSheet, { ...siteBase, ...over });

// S3: web/src/ui/result/result-sheet.test.ts, `sheet(eight(), 'en', { over: virtual })`.
const base = '/checks/x';
const view = { focalPx: 1248, atM: 19, eye: [-4.5, 21.5], towards: [0.503, -0.864] };
// A mark that stands on a column of the demo project (as in result-sheet.test.ts).
const marks = [{ ...mark(19), elementId: 'COL-S2-B3' }];
const virtual = { source: 'virtual', view, marks } as unknown as Parameters<typeof run>[1];
const result = (): ReactElement => createElement(ResultSheet, { run: run(eight(), virtual), base, project: demoProject() });

// S4: web/src/ui/result/finding-sheet.test.ts, `sheet(findings, n)` and `decided('confirmed', 19)`.
const findingOf = (findings: Finding[], n: number): ReactElement => {
  const r = run(findings, {});
  const f = findings.find((x) => x.n === n);
  if (!f) throw new Error(`no finding ${n}`);
  return createElement(FindingSheet, { run: r, finding: f, view: resultOf(r), base, onRun: () => undefined, project: demoProject() });
};
const decided = (verdict: 'confirmed' | 'dismissed', ...ns: number[]): Finding[] =>
  eight().map((f) => (ns.includes(f.n) ? { ...f, decision: decision(verdict) } : f));

// No screen of this file shows a fixed answer as text: every sentence on these screens stands in a `.why`.
const FIXED: readonly string[] = [];

// The job and the place of the demo project, as the title block shows them (names, in Hindi too).
const JOB = ['Shanti Residency Block A', 'Baner, Pune'];
// The standards that finding 2 of eight() names in its reference (shared/severity table, in Latin on a Hindi screen).
const STANDARDS = ['IS 4912:1978', 'BOCW Central Rules, 1998'];

interface Screen {
  key: string;
  build: () => ReactElement;
  budget: number;
  /** What is data and left out of the count. */
  without?: string;
  names: string[];
}

const SCREENS: Screen[] = [
  { key: 's2', build: () => site({}), budget: BUDGET.s2, names: JOB },
  { key: 's2-wait', build: () => site({ phase: 'waiting' }), budget: BUDGET.s2, names: JOB },
  { key: 's3', build: result, budget: BUDGET.s3 + 8 * BUDGET.s3PerFinding, names: JOB },
  { key: 's4', build: () => findingOf(eight(), 19), budget: BUDGET.s4, without: '.why', names: JOB },
  { key: 's4-cannot', build: () => findingOf(eight(), 2), budget: BUDGET.s4, without: '.why', names: [...JOB, ...STANDARDS] },
  { key: 's4-confirmed', build: () => findingOf(decided('confirmed', 19), 19), budget: BUDGET.s4, without: '.why', names: JOB },
];

/**
 * A screen that is over its budget of SPEC 6.1 for a reason the plan already gave the owner. Each entry is
 * reported to the owner by the round. Empty is the aim.
 */
const OVER: Record<string, Over> = {};

/**
 * Real breaches of rules 2 to 10, by `<screen>-<lang>-<rule>`: the strings found. Each is a finding the
 * closing task and the owner see. Empty is the aim.
 */
const KNOWN: Record<string, string[]> = {
  // SPEC 6.3 gives a label three words; the Hindi of "Check as-built" is four.
  's2-hi-rule3': ['"बने काम की जाँच" (4 words)'],
  // SPEC 6.2 gives a section title (h2) two words; the Hindi of "Cannot judge" is four.
  's3-hi-rule2': ['h2 "तय नहीं हो सका 5" (4 words)'],
  // SPEC 6.3 gives a label three words; the Hindi of "Confirm on site" is four, and so is the Hindi of the title block's
  // second line "second floor slab" (the finding's place, from the code table).
  's4-cannot-hi-rule3': ['"दूसरी मंज़िल का स्लैब" (4 words)', '"साइट पर पुष्टि करें" (4 words)'],
};

const known = (key: string): string[] => KNOWN[key] ?? [];

/** The inside's patterns with the ordinal of a storey ("second floor") taken out: it is not a count of seconds. */
const insideOf = (root: ParentNode): string[] =>
  seenTexts(root, '.rec, .notes-sheet, .notes, .sb, .a4, .msg').filter((t) =>
    INSIDE.some((re) => re.test(t.replace(/\bsecond (floor|slab)\b/gi, ' '))),
  );

const textOf = (el: Element): string => seenTexts(el).join(' ');

for (const s of SCREENS) {
  describe(s.key, () => {
    for (const lang of ['en', 'hi'] as const) {
      const tag = `${s.key}-${lang}`;
      const root = page(s.build(), lang);

      describe(lang, () => {
        it('rule 1: the word budget', () => {
          const n = seenWords(root, s.without).length;
          expect(checkBudget(tag, n, allowed(s.budget, lang), OVER)).toBeUndefined();
        });

        it('rule 2: one heading of at most four words', () => {
          const h = headings(root);
          const found: string[] = [];
          if (h.h1.length !== 1) found.push(`${h.h1.length} h1`);
          Array.from(root.querySelectorAll('h1')).forEach((el, i) => {
            const text = el.getAttribute('aria-label') ?? textOf(el);
            if ((h.h1[i]?.length ?? 0) > 4 && !NEED_HEADLINE.test(text)) found.push(`h1 "${text}"`);
          });
          Array.from(root.querySelectorAll('h2')).forEach((el, i) => {
            const n = h.h2[i]?.length ?? 0;
            if (n > 2) found.push(`h2 "${textOf(el)}" (${n} words)`);
          });
          expect(found).toEqual(known(`${tag}-rule2`));
        });

        it('rule 3: labels of at most three words', () => {
          expect(longLabels(root)).toEqual(known(`${tag}-rule3`));
        });

        it('rule 4: no sentence outside its places', () => {
          expect(sentences(root, FIXED)).toEqual(known(`${tag}-rule4`));
        });

        it('rules 5 and 6: nothing retired, nothing about the inside', () => {
          expect(retiredOn(root)).toEqual(known(`${tag}-rule5`));
          expect(insideOf(root)).toEqual(known(`${tag}-rule6`));
        });

        it('rule 8: placeholders', () => {
          expect(longPlaceholders(root)).toEqual(known(`${tag}-rule8`));
        });

        if (lang === 'hi') {
          it('rule 9: no English left on a Hindi screen', () => {
            expect(latinInHindi(root, s.names)).toEqual(known(`${tag}-rule9`));
          });
        }

        it('rule 10: every picture is named or hidden', () => {
          expect(unnamed(root)).toEqual(known(`${tag}-rule10`));
        });
      });
    }
  });
}

describe('s3: the owner\'s decisions 1 and 2', () => {
  const total = eight().length;
  const need = eight().filter((f) => f.status !== 'as_designed').length;
  const SEEN_NAME = { en: 'Seen built. Position and size not checked.', hi: 'बना दिखा। जगह और साइज़ की जाँच नहीं हुई।' };
  const COUNT_NAME = { en: `${need} of ${total} need a person`, hi: `${total} में से ${need} ख़ुद देखें` };

  for (const lang of ['en', 'hi'] as const) {
    const root = page(result(), lang);

    it(`holds no sign-off wording and no "Position and size" as text (${lang})`, () => {
      const text = seenTexts(root).join(' ');
      expect(text).not.toMatch(/\bsign/i);
      expect(text).not.toMatch(/show no difference/i);
      expect(text).not.toMatch(/Position and size/i);
    });

    it(`has one picture on the seen-built row, named exactly (${lang})`, () => {
      const row = root.querySelectorAll('.seenrow [role="img"]');
      expect(row).toHaveLength(1);
      expect(row[0]?.getAttribute('aria-label')).toBe(SEEN_NAME[lang]);
      expect(Array.from(root.querySelectorAll('[aria-label]')).filter((e) => e.getAttribute('aria-label') === SEEN_NAME[lang])).toHaveLength(1);
    });

    it(`names the count as the product's fixed headline (${lang})`, () => {
      expect(root.querySelector('h1')?.getAttribute('aria-label')).toBe(COUNT_NAME[lang]);
    });
  }
});

describe('s4: the owner\'s decisions 5 and 6', () => {
  const SEVERITY = { en: ['Serious', 'Moderate', 'Minor'], hi: ['गंभीर', 'मध्यम', 'मामूली'] };
  for (const s of SCREENS.filter((x) => x.key.startsWith('s4'))) {
    for (const lang of ['en', 'hi'] as const) {
      const root = page(s.build(), lang);
      it(`${s.key} ${lang}: no confidence in the normal flow, a severity word from the code table`, () => {
        expect(root.querySelectorAll('.conf')).toHaveLength(0);
        expect(seenTexts(root, '.why').filter((t) => /confidence|भरोसा|high|medium|low/i.test(t))).toEqual([]);
        const sev = root.querySelectorAll('p.sev');
        expect(sev).toHaveLength(1);
        expect(SEVERITY[lang]).toContain(textOf(sev[0] as Element));
      });
    }
  }
});

// ---- the Details sheets: where the inside may stand ----

// web/src/ui/result/check-details.test.ts: `defect`, `LABELS`, `KINDS`, `finding` and `three`.
const defect = (id: string) => {
  const d = DEMO_DEFECTS.find((x) => x.id === id);
  if (!d) throw new Error(`no defect ${id}`);
  return d;
};
const LABELS: Record<string, string> = {
  D01: 'Column B3 · second floor',
  D02: 'Column C2 · ground floor',
  D03: 'Beam C2-C3 · second floor',
  D04: 'Guardrail C1-C2 · second floor',
  D05: 'Guardrail A4-B4 · second floor',
  D06: 'Slab B2-C3 · second floor',
  D08: 'Chajja C2-C3 · ground floor',
  D10: 'Column A4 · first floor',
  D11: 'Starter bars B3 · second floor',
};
const KINDS: Record<string, Finding['kind']> = { D01: 'column', D02: 'column', D03: 'beam', D04: 'guardrail', D05: 'guardrail', D06: 'slab', D08: 'chajja', D10: 'column', D11: 'starter_bars' };
let counter = 0;
function detailFinding(id: string, status: FindingStatus, confidence = 0.95): Finding {
  counter += 1;
  return {
    n: counter,
    elementId: defect(id).elementId,
    kind: KINDS[id] ?? 'column',
    label: LABELS[id] ?? 'Column A1 · ground floor',
    status,
    confidence,
    box: [0.554, 0.309, 0.571, 0.361],
    note: '',
    severity: status === 'as_designed' ? 'none' : 'high',
    why: '',
    reference: '',
    secondLook: 'none',
  } as unknown as Finding;
}
/** Three caught (D01, D04, D06), one flagged "cannot judge" (D08), four passed wrongly (D02, D03, D10, D11). */
function three(): { score: Score; findings: Finding[] } {
  counter = 0;
  const ids = ['D01', 'D04', 'D06', 'D08', 'D02', 'D03', 'D10', 'D11'];
  const findings = [
    detailFinding('D01', 'missing'),
    detailFinding('D04', 'missing'),
    detailFinding('D06', 'missing'),
    detailFinding('D08', 'cannot_judge'),
    detailFinding('D02', 'as_designed'),
    detailFinding('D03', 'as_designed'),
    detailFinding('D10', 'as_designed'),
    detailFinding('D11', 'as_designed'),
  ];
  const defects = ids.map(defect);
  return { score: scoreCheck(findings, defects, new Set(defects.map((d) => d.elementId))), findings };
}

describe('the Details sheets', () => {
  beforeAll(() => vi.stubGlobal('location', { origin: 'https://site.test' }));
  afterAll(() => vi.unstubAllGlobals());

  // record-sheet.test.ts: `sheet(eight(), 19)`; check-details.test.ts: `sheet({ source: 'virtual', mode: 'live' }, { score })`.
  const finding19 = (): ReactElement => {
    const r = run(eight(), {});
    const f = eight().find((x) => x.n === 19) as Finding;
    return createElement(RecordSheet, { run: r, view: resultOf(r), base, project: demoProject(), finding: f });
  };
  const ofCheck = (): ReactElement => {
    const { score, findings } = three();
    const r = run(findings, { source: 'virtual', mode: 'live' });
    const made: JustMade = { score };
    return createElement(RecordSheet, { run: r, view: resultOf(r), base, project: demoProject(), made });
  };

  for (const [name, build] of [['finding 19', finding19], ['a check', ofCheck]] as const) {
    for (const lang of ['en', 'hi'] as const) {
      it(`${name} (${lang}): one h1, and every picture named or hidden`, () => {
        const root = page(build(), lang);
        expect(root.querySelectorAll('h1')).toHaveLength(1);
        expect(unnamed(root)).toEqual([]);
      });
    }
  }
});

describe('the exceptions', () => {
  it('every exception is still needed', () => {
    const names = SCREENS.flatMap((s) => (['en', 'hi'] as const).map((lang) => `${s.key}-${lang}`));
    for (const key of [...Object.keys(OVER), ...Object.keys(KNOWN)]) {
      expect(names.some((n) => key.startsWith(`${n}-`) || key === n), key).toBe(true);
    }
  });
});
