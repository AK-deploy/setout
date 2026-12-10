// SPEC section 6 rules 5 and 6 and the owner's decisions 1, 2, 5 and 7, held over what the product can say
// rather than over one rendered screen: every string passed to t(en, hi), every two-string array and every
// pair of the fixed vocabularies must match no retired shape and nothing about the inside, except in the
// files that are the Details sheets, the measured page, the messages the product sends, paper and the
// scoreboard. The old language switch must not exist as a file, a class or a pair of links.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyStrings, vocabularyStrings, type CopyString } from '../copy-strings';
import { ROOT } from '../design-md';
import { INSIDE, RETIRED_SHAPES } from './screen-rules';

// A real breach that was not plain to fix: the file, the English text found, one line of reason, written
// `file :: en :: reason`. The closing task prints every entry. An entry is never a pass.
const KNOWN: Record<string, string[]> = {
  inside: [
    'web/src/ui/result/text.ts :: Model calls :: the Details row label (recordRowLabels), said only by result/record.ts; text.ts is not a file of the allowed list and is not a vocabulary key',
    'web/src/ui/result/text.ts :: Tokens :: the Details row label (recordRowLabels), said only by result/record.ts; text.ts is not a file of the allowed list and is not a vocabulary key',
    'web/src/ui/status-words.ts :: Two looks agree :: SECOND_LOOK_TEXT, said only by RecordSheet.tsx through secondLookWords; status-words.ts is not a vocabulary key and may not be allowed as a whole',
    'web/src/ui/status-words.ts :: Two looks disagree :: SECOND_LOOK_TEXT, said only by RecordSheet.tsx through secondLookWords; status-words.ts is not a vocabulary key and may not be allowed as a whole',
    'shared/words.ts :: The model did not answer {f} of {c} calls. :: WORDS.notAssessedCalls is said on the result page itself by ResultParts.tsx NotAssessedRow (a p.why under the not-assessed row), not in a Details sheet',
  ],
};

const ALL: CopyString[] = [...copyStrings(), ...vocabularyStrings()];
const where = (c: CopyString): string => {
  const f = c.file.replace(/\\/g, '/');
  return f.startsWith('/') ? relative(ROOT, f).replace(/\\/g, '/') : f;
};

// The places rule 6 names, as files.
const MAY_SAY_THE_INSIDE: readonly RegExp[] = [
  /^web\/src\/ui\/start\/measured\.ts$/, // the measured page
  /^web\/src\/ui\/setup\/privacy\.ts$/, // the provider's names the measured page says
  /^web\/src\/ui\/result\/(RecordSheet|CheckDetails|AgentFold)\.tsx$/, // the Details sheets of a finding and of a check
  /^web\/src\/ui\/result\/record\.ts$/,
  /^web\/src\/ui\/unit\/UnitRecord\.tsx$/, // the Details of a unit check
  /^web\/src\/ui\/unit\/repair\/words\.ts$/, // the repaired result's words it says
  /^web\/src\/ui\/setup\/(CheckRecord\.tsx|record\.ts)$/, // the printed record
  /^web\/src\/ui\/Scoreboard\.tsx$/, // the scoreboard
  /^eval\/core\/words\.ts$/,
  /^shared\/messages\.ts$/, // the messages the product sends
  /^server\//,
];

// A key of shared/words.ts or web/src/ui/status-words.ts that only a file of MAY_SAY_THE_INSIDE says:
// the key, the file that says it. Single keys only, never a whole file.
const SAID_ONLY_THERE = new Map<string, string>([
  ['WORDS.secondLook', 'RecordSheet.tsx and CheckRecord.tsx (the Details row and the printed record)'],
  ['WORDS.saidModel', 'RecordSheet.tsx (the Details row that quotes the model)'],
  ['WORDS.saidTable', 'RecordSheet.tsx (the Details row that quotes the rule table)'],
]);

const allowedFile = (f: string): boolean => MAY_SAY_THE_INSIDE.some((re) => re.test(f));
// `{name}` and `${...}` parts are cut. "second" as an ordinal ("second floor", "second look") is not a time in seconds, so it is cut too.
const cut = (s: string): string =>
  s
    .replace(/\$\{[^}]*\}/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\bsecond(?=[- ](floor|look)\b)/gi, ' ');

function breaches(patterns: readonly RegExp[], rule: string): string[] {
  const known = KNOWN[rule] ?? [];
  const out: string[] = [];
  for (const c of ALL) {
    if (allowedFile(where(c))) continue;
    if (c.key && SAID_ONLY_THERE.has(c.key)) continue;
    for (const side of [c.en, c.hi]) {
      const text = cut(side);
      const re = patterns.find((p) => p.test(text));
      if (re) {
        if (!known.some((k) => k.startsWith(`${where(c)} :: ${c.en} :: `))) {
          out.push(`${where(c)}:${c.line}${c.key ? ` ${c.key}` : ''} "${c.en}" / "${c.hi}" (${re})`);
        }
        break;
      }
    }
  }
  return out;
}

// Every .ts and .tsx file under web/src and shared that is not a test and not under web/src/rules.
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sources(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}
const SOURCE_FILES = ['web/src', 'shared']
  .flatMap((d) => sources(join(ROOT, d)))
  .filter((f) => !relative(ROOT, f).replace(/\\/g, '/').startsWith('web/src/rules/'));
const rel = (f: string): string => relative(ROOT, f).replace(/\\/g, '/');
const TEXT = new Map(SOURCE_FILES.map((f) => [rel(f), readFileSync(f, 'utf8')]));
const filesWith = (needle: string): string[] => [...TEXT].filter(([, text]) => text.includes(needle)).map(([f]) => f);

// Each was on a screen on 9 Dec (SPEC section 6 and tells.md 1).
const OWNERS_SENTENCES = [
  'That is not a sign',
  'Tap an element on the model to see its schedule data.',
  'First time on this phone: look at the code from the left, then from the right, so the camera can be measured.',
  'Scan this with your phone',
  'Nothing is saved until you save.',
  'Upload the column layout plan (photo, scan or PDF) or type the values. Sizes in mm.',
  'किसी हिस्से का शेड्यूल देखने के लिए मॉडल पर उस पर टैप करें।',
  'आपके सेव करने तक कुछ सेव नहीं होता।',
  'कॉलम लेआउट प्लान अपलोड करें',
  'Simulated site, drawn by code',
  'Sample data',
  'सैंपल डेटा',
  'Visual check, not a survey.',
];

describe('retired words: what the product can say', () => {
  it('reads the strings', () => {
    expect(ALL.length).toBeGreaterThan(150);
    expect(new Set(ALL.map(where)).size).toBeGreaterThan(15);
  });

  it('rule 6: nothing about the inside outside the Details, the measured page and a message', () => {
    expect(breaches(INSIDE, 'inside')).toEqual([]);
  });

  it('rule 5: no retired shape', () => {
    expect(breaches(RETIRED_SHAPES, 'shapes')).toEqual([]);
  });

  it("the owner's sentences are in no source file", () => {
    const found = OWNERS_SENTENCES.flatMap((s) => filesWith(s).map((f) => `${f} :: ${s}`));
    expect(found).toEqual(KNOWN.sentences ?? []);
  });

  it('the language is chosen once: no switch is left', () => {
    expect(existsSync(join(ROOT, 'web/src/ui/kit/LangSwitch.tsx'))).toBe(false);
    for (const needle of ['LangSwitch', 'nav.lang', 'className="lang"', 'hreflang']) {
      expect(filesWith(needle), needle).toEqual([]);
    }
    expect(filesWith('हिन्दी').sort()).toEqual(
      ['web/src/ui/kit/LanguageBlock.tsx', 'web/src/ui/Privacy.tsx', 'shared/languages.ts'].sort(),
    );
  });

  it('the two lists agree with the product', () => {
    // A pattern that names one file literally: its source must exist (a folder pattern, /^server\//, is a folder).
    for (const re of MAY_SAY_THE_INSIDE) {
      const src = re.source.replace(/^\^/, '').replace(/\$$/, '');
      if (src.endsWith('\\/')) {
        expect(existsSync(join(ROOT, src.replace(/\\\//g, '/'))), String(re)).toBe(true);
        continue;
      }
      const m = /^(.*)\((.*?)\)(.*)$/.exec(src);
      const names = m ? (m[2] ?? '').split('|').map((n) => (m[1] ?? '') + n + (m[3] ?? '')) : [src];
      for (const n of names) {
        const path = n.replace(/\\\//g, '/').replace(/\\\./g, '.');
        expect(existsSync(join(ROOT, path)), `${re} -> ${path}`).toBe(true);
      }
    }
    const keys = new Set(ALL.map((c) => c.key).filter(Boolean));
    for (const [key] of SAID_ONLY_THERE) expect(keys.has(key), key).toBe(true);
    // A KNOWN entry must still be a real breach, or it is stale.
    const stale = Object.entries(KNOWN).flatMap(([rule, list]) =>
      list.filter((k) => {
        const [file, en] = k.split(' :: ');
        return !ALL.some((c) => where(c) === file && c.en === en);
      }).map((k) => `${rule}: ${k}`),
    );
    expect(stale).toEqual([]);
  });
});
