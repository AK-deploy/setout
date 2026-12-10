import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type ReadField, type Trust } from '../../../../shared/reading';
import { LanguageProvider } from '../../lib/i18n';
import { BLANK_FORM, type SpecForm } from '../../lib/specForm';
import { shotPage } from '../draw/testing/shot';

const state = vi.hoisted(() => ({ query: '', store: {} as Record<string, unknown> }));
vi.mock('../../lib/router', async (original) => ({ ...(await original<typeof import('../../lib/router')>()), useQuery: () => new URLSearchParams(state.query) }));
vi.mock('../../lib/session', async (original) => ({
  ...(await original<typeof import('../../lib/session')>()),
  recall: (key: string) => state.store[key],
  remember: () => undefined,
  forget: () => undefined,
}));

const { NewProject } = await import('../NewProject');

const page = (lang: 'en' | 'hi' = 'en') => renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(NewProject) }));
const text = (m: string) => m.replace(/<[^>]+>/g, ' ');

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

const NOTE = 'The drawing does not say what its units are. Lengths were read as millimetres unless written otherwise.';

/** Every value read, the second string of bays in doubt: its figures add up to 8500, the sheet prints 9000. */
const doubtful: DrawingReading = {
  title: '',
  units: 'mm',
  fields: FIELD_KEYS.map((key) => (key === 'baysZ' ? fieldOf(key, 'unsure', { overallMm: 9000 }) : fieldOf(key, 'read'))),
  missing: [],
  notes: [NOTE],
  needsReview: true,
};
const reading = { reading: doubtful, model: 'm-secret-model', seconds: 7, costInr: 3, confirmed: [] as FieldKey[] };

const given = (store: Record<string, unknown>, query = '', lang: 'en' | 'hi' = 'en') => {
  state.store = store;
  state.query = query;
  return page(lang);
};
const first = given({});
const typed = given({ draftProject2: complete });

describe('the first screen is a drawing sheet', () => {
  it('has the frame, one hidden h1, a head and a title block, and nothing of the old pages', () => {
    expect(first).toContain('class="page s8"');
    expect(first).toContain('class="frame sheet"');
    expect(first.match(/<h1/g)).toHaveLength(1);
    expect(first).toContain('<h1 class="sr">New project</h1>');
    expect(first).toContain('<header class="head">');
    expect(first).toContain('<footer class="tb">');
    for (const old of ['class="phone"', 'class="wide', 'class="hdr', 'class="lang', 'class="foot', 'rd-', 'pj-', 'btn2']) expect(first).not.toContain(old);
  });
});

describe('the name is the title cell, not a bare field and not last', () => {
  it('is an input with the name as its placeholder, after the sheet pictogram and before the plan', () => {
    expect(first).toMatch(/<input[^>]*id="np-name"[^>]*placeholder="Project name"/);
    const cell = first.indexOf('class="np-name"');
    expect(cell).toBeGreaterThan(-1);
    expect(first.indexOf('pg pg-sheet-new')).toBeGreaterThan(cell);
    expect(first.indexOf('id="np-name"')).toBeGreaterThan(first.indexOf('pg pg-sheet-new'));
    expect(first.indexOf('id="np-name"')).toBeLessThan(first.indexOf('class="dw dw-plan"'));
  });
});

describe('two paper keys, one inked key, and it is hatched', () => {
  it('inks only the title block key', () => {
    expect(first).toMatch(/<button[^>]*class="key"[^>]*>[^]*?Read a drawing/);
    expect(first).toMatch(/class="key"[^>]*>[^]*?<span>Sample<\/span>/);
    expect(first.match(/class="key key--ink"/g)).toHaveLength(1);
    const ink = first.slice(first.indexOf('class="key key--ink"'));
    expect(ink).toContain('pg pg-qrsheet');
    // A hatched key holds its pictogram and its words in one span.
    expect(ink).toMatch(/Place QR sheets<\/span>/);
    expect(first).toMatch(/<button[^>]*class="key key--ink"[^>]*aria-disabled="true"|<button[^>]*aria-disabled="true"[^>]*class="key key--ink"/);
    expect(first).not.toMatch(/<(button|input)[^>]*\sdisabled/);
  });
});

describe('the drawing is the form', () => {
  it('holds every figure as an empty input, two cuts with no cell checked, no select, no Confirm', () => {
    for (const id of ['f-baysX-0', 'f-baysZ-0', 'f-slab', 'f-storeyHeight', 'f-plinth', 'f-columnX', 'f-columnZ', 'f-beamWidth', 'f-beamDepth', 'f-columnBars-0', 'f-columnBars-1', 'f-columnBars-2', 'f-columnBars-3']) {
      expect(first).toMatch(new RegExp(`<input[^>]*id="${id}"[^>]*value=""`));
    }
    expect(first.match(/role="radiogroup"/g)).toHaveLength(2);
    expect(first).not.toMatch(/role="radio"[^>]*aria-checked="true"/);
    expect(first).not.toContain('<select');
    expect(first).not.toContain('Confirm');
  });
});

describe('the title block names the sheet and says the unit once', () => {
  it('writes mm one time, named for a screen reader', () => {
    expect(first).toContain('<p class="t1">New project</p>');
    expect(first).toContain('<span class="m" role="img" aria-label="All sizes in millimetres">mm</span>');
    expect(text(first).match(/\bmm\b/g)).toHaveLength(1);
  });
});

describe('the steps string stands on step one', () => {
  it('marks one step, before the QR sheet step', () => {
    expect(first.match(/aria-current="step"/g)).toHaveLength(1);
    expect(first.indexOf('aria-current="step"')).toBeLessThan(first.indexOf('pg-qrsheet'));
  });
});

describe('no sentence of the old page, and none in its place', () => {
  it('says none of the old words and ends no text in a full stop, question or exclamation mark', () => {
    const words = text(first);
    for (const old of ['Nothing is saved', 'until you save', 'Upload', 'photo, scan or PDF', 'Sizes in mm', 'Where the QR sheets go', 'values need you', 'Read by', 'Still compare', 'Anyone with', 'Saving', 'Typed by you', 'Confirmed in this browser', 'Checked by arithmetic', 'Read from the sheet']) expect(words).not.toContain(old);
    for (const piece of words.split(/\s{2,}/)) expect(piece.trim()).not.toMatch(/[.?!]$/);
  });
});

describe('with the sample typed whole the way on is open', () => {
  it('links to step two and holds every figure, grade and level', () => {
    expect(typed).toMatch(/<a [^>]*class="key key--ink"/);
    expect(typed).toContain('href="/new?step=sheets"');
    expect(typed.slice(typed.indexOf('class="key key--ink"') - 200)).not.toContain('aria-disabled');
    const values = [...typed.matchAll(/<input[^>]*id="f-[^"]*"[^>]*value="([^"]*)"/g)].map((m) => m[1]);
    for (const v of ['3600', '4200', '4000', '4500', '125', '3000', '450', '230', '4', '16', '12']) expect(values).toContain(v);
    expect(values.filter((v) => v === '3600')).toHaveLength(2);
    expect(typed).toMatch(/aria-checked="true"[^>]*>[^]*?M25/);
    expect(typed).toMatch(/aria-checked="true"[^>]*>[^]*?Fe 500D/);
    expect(typed).toContain('+12.450');
  });
});

describe('a reading in doubt shows the red box and the open chain, and says nothing else', () => {
  const doubt = given({ draftProject2: complete, draftReading: reading });
  it('boxes the figures, draws one chain, hatches the key and names what is missing', () => {
    expect(doubt.match(/<input[^>]*is-unsure/g)).toHaveLength(2);
    expect(doubt.match(/class="uq"/g)).toHaveLength(2);
    expect(doubt).toContain('<span class="sr" id="np-chk">Check this figure</span>');
    expect(doubt.match(/class="np-chains"/g)).toHaveLength(1);
    expect(doubt.match(/<svg class="chain"/g)).toHaveLength(1);
    expect(doubt).toMatch(/<button[^>]*aria-describedby="np-gap"/);
    expect(doubt).toMatch(/id="np-gap">Bay widths, A to C</);
    expect(doubt.match(/class="notice"/g)).toHaveLength(1);
    expect(doubt).toContain(`<span lang="en">${NOTE}</span>`);
  });
  it('shows no model, seconds, cost or Confirm', () => {
    for (const out of ['The model', ' s for ', '₹', 'Confirm', 'm-secret-model']) expect(doubt).not.toContain(out);
  });
});

describe('step two', () => {
  const two = given({ draftProject2: complete }, 'step=sheets');
  it('is the plan to press, the schedule and what stands today, with one Save key', () => {
    expect(two).toContain('class="page s8 is-step2"');
    expect(two.match(/aria-current="step"/g)).toHaveLength(1);
    // The marked step is the one that holds the QR sheet pictogram.
    expect(two).toMatch(/<li aria-current="step"><svg class="pg pg-qrsheet"/);
    expect(two.match(/class="colb"/g)).toHaveLength(12);
    expect(two).toContain('class="rows sched"');
    expect(two).toContain('P1');
    expect(two).toContain('aria-label="on column C1"');
    expect(two).toContain('class="rows today"');
    expect(two.match(/class="key key--ink"/g)).toHaveLength(1);
    expect(two).toMatch(/<button[^>]*class="key key--ink"[^>]*>[^]*?pg pg-tick[^]*?<span>Save<\/span>/);
    expect(two.slice(two.indexOf('class="key key--ink"') - 200, two.indexOf('class="key key--ink"') + 20)).not.toContain('aria-disabled');
    expect(two).not.toContain('Read a drawing');
    expect(two).not.toContain('bayb');
    expect(two).toMatch(/<a [^>]*href="\/new"[^>]*class="tb-back"|<a [^>]*class="tb-back"[^>]*href="\/new"/);
    expect(text(two)).not.toContain('Save and get the QR sheets');
    expect(text(two)).not.toContain('Back');
  });

  it('hatches Save while a fact is unchosen and names it', () => {
    const open = given({ draftProject2: { ...complete, scaffold: '' } }, 'step=sheets');
    expect(open).toMatch(/<button[^>]*aria-disabled="true"[^>]*aria-describedby="np-gap"|<button[^>]*aria-describedby="np-gap"[^>]*aria-disabled="true"/);
    expect(open).toMatch(/id="np-gap">Scaffold</);
  });
});

describe('asking for step two with an incomplete drawing', () => {
  it('shows step one with the hatched key', () => {
    const m = given({}, 'step=sheets');
    expect(m).toContain('class="page s8"');
    expect(m).not.toContain('is-step2');
    expect(m).toMatch(/Place QR sheets<\/span>/);
    expect(m).toMatch(/aria-disabled="true"/);
  });
});

describe('in Hindi', () => {
  it('says every word of the sheet in Hindi', () => {
    const hi = given({}, '', 'hi');
    for (const word of ['ड्रॉइंग से भरें', 'सैंपल', 'QR शीट लगाएँ', 'नया प्रोजेक्ट', 'प्लान', 'सेक्शन', 'कॉलम', 'बीम', 'placeholder="प्रोजेक्ट का नाम"', 'aria-label="सभी नाप मिलीमीटर में"']) expect(hi).toContain(word);
    expect(given({ draftProject2: complete }, 'step=sheets', 'hi')).toContain('सेव करें');
  });
});

describe('the file imports nothing old', () => {
  it('is short and imports none of the old page parts', () => {
    const source = readFileSync(new URL('../NewProject.tsx', import.meta.url), 'utf8');
    const imports = source.split('\n').filter((line) => line.startsWith('import '));
    for (const old of ['PhonePage', 'WidePage', 'useFrame', 'Header', 'FootBand', 'Button', 'TextButton', 'PlanPicker', 'ReaderStart', 'ReaderValues', 'StandsToday', "setup/project.css'"]) expect(imports.filter((line) => line.includes(old))).toEqual([]);
    expect(imports.filter((line) => /\bField\b/.test(line))).toEqual([]);
    expect(source.split('\n').length).toBeLessThan(120);
  });
});

describe('looking: still pages', () => {
  const css = ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/figures.css', 'web/src/ui/draw/draw.css', 'web/src/ui/setup/new-project.css'];
  it('writes the four pages when DRAW_SHOT_DIR is set', () => {
    shotPage('new-project', given({}), css);
    shotPage('new-project-hi', given({ draftProject2: complete }, '', 'hi'), css, { lang: 'hi' });
    shotPage('new-project-read', given({ draftProject2: complete, draftReading: reading }), css);
    shotPage('new-project-step2', given({ draftProject2: complete }, 'step=sheets'), css);
  });
});
