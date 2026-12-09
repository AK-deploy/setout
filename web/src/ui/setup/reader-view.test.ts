import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type ReadField, type Trust } from '../../../../shared/reading';
import { ApiFailure } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { PlanPicker, SheetRows } from './PlanPicker';
import { ReaderStart, type ReaderStartProps } from './ReaderStart';
import { ReaderValues } from './ReaderValues';
import { type StageChoice, StandsToday } from './StandsToday';
import { fieldLabel } from './words';

const f = (key: FieldKey, value: string, readAs: string, trust: Trust, extra: Partial<ReadField> = {}): ReadField => ({ key, label: FIELD_LABEL[key], value, readAs, trust, ...extra });

const clean: DrawingReading = {
  title: 'Shanti Residency',
  units: 'mm',
  fields: [
    f('baysX', '3600, 4200, 3600', '3600 · 4200 · 3600', 'checked', { note: 'The bays add up to the overall 11400 mm printed on the drawing.', overallMm: 11400 }),
    f('baysZ', '4000, 4500', '4000 · 4500', 'checked', { note: 'The bays add up to the overall 8500 mm printed on the drawing.', overallMm: 8500 }),
    f('storeyHeight', '3000', '3000', 'read'),
    f('plinth', '450', '+450', 'read'),
    f('columnX', '230', '230', 'read'),
    f('columnZ', '450', '450', 'read'),
    f('beamWidth', '230', '230', 'read'),
    f('beamDepth', '450', '450', 'read'),
    f('slab', '125', '125 thick', 'read'),
    f('storeys', '4', 'G+3 (4 storeys)', 'read'),
    f('concreteGrade', 'M25', 'M25', 'read'),
    f('steelGrade', 'Fe 500D', 'Fe 500D', 'read'),
    f('columnBars', '4 nos. 16 mm + 4 nos. 12 mm', '4 nos. 16 mm + 4 nos. 12 mm', 'read'),
  ],
  missing: [],
  notes: [],
  needsReview: false,
};

const mixed: DrawingReading = {
  title: 'Shanti Residency',
  units: 'unknown',
  fields: [
    f('baysX', '3600, 4200', '3600 · 4200', 'unsure', { note: 'The bays add up to 7800 mm but the drawing gives 11400 mm overall. A bay was misread or missed.', overallMm: 11400 }),
    f('baysZ', '4000, 4500', '4000 · 4500', 'read', { note: 'No overall dimension was found to check the bays against.' }),
    f('storeyHeight', '3000', '3000', 'unsure', { note: 'The model reported 3300 but the text it read says 3000. The text is used; check it.', said: 3300 }),
    f('plinth', '450', '+450', 'read'),
    f('columnX', '230', '230', 'read'),
    f('columnZ', '450', '450', 'read'),
    f('beamWidth', '230', '230', 'read'),
    f('beamDepth', '450', '450', 'read'),
    f('storeys', '4', 'G+3 (4 storeys)', 'read'),
    f('concreteGrade', 'M25', 'M25', 'read'),
    f('steelGrade', 'Fe 500', 'Fe 500D', 'unsure', { note: 'Check this against the schedule on the drawing.' }),
    f('columnBars', '4 nos. 16 mm + 4 nos. 12 mm', '4 nos. 16 mm + 4 nos. 12 mm', 'read'),
  ],
  missing: ['slab'],
  notes: ['The drawing does not say what its units are. Lengths were read as millimetres unless written otherwise.', 'The model could not read: slab thickness is smudged'],
  needsReview: true,
};

const valuesOf = (reading: DrawingReading | undefined): Record<FieldKey, string> =>
  Object.fromEntries(FIELD_KEYS.map((k) => [k, reading?.fields.find((x) => x.key === k)?.value ?? ''])) as Record<FieldKey, string>;

const start = (over: Partial<ReaderStartProps> = {}, lang: UiLanguage = 'en'): string =>
  renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(ReaderStart, { noModel: false, busy: false, seconds: 0, onFile: () => undefined, onSample: () => undefined, sampleFailed: false, ...over }) }));

const values = (reading: DrawingReading | undefined, confirmed: FieldKey[] = [], lang: UiLanguage = 'en'): string =>
  renderToStaticMarkup(
    h(LanguageProvider, { initial: lang, children: h(ReaderValues, { reading, values: valuesOf(reading), confirmed: new Set(confirmed), onChange: () => undefined, onConfirm: () => undefined }) }),
  );

const count = (markup: string, pattern: RegExp): number => (markup.match(pattern) ?? []).length;
/** The rows of the list, each as its own markup, in order. */
const rowsOf = (markup: string): string[] => markup.split('<div class="rd-row').slice(1).map((r) => `<div class="rd-row${r}`);
const rowOf = (markup: string, key: FieldKey): string => {
  const row = rowsOf(markup).find((r) => r.includes(`data-key="${key}"`));
  if (!row) throw new Error(key);
  return row;
};

describe('before a reading', () => {
  it('offers the upload and the sample', () => {
    const m = start();
    expect(m).toContain('Upload the column layout plan (photo, scan or PDF) or type the values. Sizes in mm.');
    expect(m).toMatch(/<label class="btn rd-upload"[^>]*>Upload a drawing<input[^>]*type="file"[^>]*accept="image\/jpeg,image\/png,image\/webp,application\/pdf"/);
    expect(m).toMatch(/<button[^>]*class="btn2"[^>]*>Get a sample drawing<\/button>/);
    expect(m).not.toContain('aria-disabled');
  });

  it('with no model says only so', () => {
    const m = start({ noModel: true });
    expect(m).toContain('<p class="notice">No AI model is connected: type the values in.</p>');
    expect(m).not.toContain('type="file"');
    expect(m).not.toContain('Upload a drawing');
    expect(m).not.toContain('Get a sample drawing');
  });

  it('shows the sheet once there is one', () => {
    expect(start({ sheet: { url: 'blob:x', pdf: false } })).toMatch(/<img class="rd-sheet" src="blob:x" alt="The column layout plan that was read."/);
    expect(start({ sheet: { url: 'blob:y', pdf: true } })).toMatch(/<iframe class="rd-sheet rd-sheet--pdf" src="blob:y" title="The column layout plan that was read."/);
  });
});

describe('while reading', () => {
  it('shows the seconds so far and no promise of how long', () => {
    const m = start({ busy: true, seconds: 7 });
    expect(m).toContain('Reading the drawing…');
    expect(m).toContain('<small>7 s</small>');
    expect(m).toContain('aria-disabled="true"');
    expect(m).toMatch(/<input[^>]*disabled/);
    expect(m).not.toContain('10 to 40');
  });
});

describe("a refusal is shown in the server's words", () => {
  it('says the sentence the server gave', () => {
    const m = start({ failure: new ApiFailure('The spending limit for the AI model is reached.', 503, 'budget_reached') });
    expect(m).toContain('<p class="notice" role="alert"><span lang="en">The spending limit for the AI model is reached.</span></p>');
    expect(m).not.toContain('The server cannot be reached');
  });

  it('says there is no connection when the request never arrived', () => {
    expect(start({ failure: new ApiFailure('x', 0, 'network') })).toContain('<p class="notice" role="alert">No connection.</p>');
  });

  it('throws a failure that is not the server answering', () => {
    expect(() => start({ failure: new Error('broken') })).toThrow('broken');
  });

  it('says when the sample could not be made', () => {
    expect(start({ sampleFailed: true })).toContain('<p class="notice" role="alert">The sample could not be made.</p>');
  });
});

describe('the mixed reading', () => {
  const m = values(mixed);

  it('marks three values to check and one not read', () => {
    expect(count(m, /<div class="rd-row loud"/g)).toBe(4);
    expect(count(m, /<i class="mark"><\/i>/g)).toBe(3);
    expect(count(m, /<i class="mark mark--none"><\/i>/g)).toBe(1);
    expect(count(m, />Confirm<\/button>/g)).toBe(3);
    expect(rowOf(m, 'slab')).toContain('Not read: type it in');
    expect(rowOf(m, 'slab')).toMatch(/<input[^>]*value=""/);
    expect(count(m, /data-need/g)).toBe(4);
  });

  it('puts the nine read values under their heading', () => {
    const after = m.split('<h2 class="rd-group">Read from the sheet</h2>')[1] ?? '';
    expect(count(after, /<div class="rd-row"/g)).toBe(9);
    expect(m).not.toContain('Checked by arithmetic');
  });

  it('marks the dropped character in red pen', () => {
    expect(m).toContain('<q class="rd-chars">Fe 500<b>D</b></q>');
  });

  it('says what code found, and draws the bays that do not add up', () => {
    expect(count(m, /<svg class="chain"/g)).toBe(1);
    expect(m).toContain('data-state="short"');
    expect(m).toContain('3600 + 4200 = 7800. The sheet prints 11400 overall, 3600 more.');
    expect(m).toContain('The model said 3300; the characters it quoted say 3000. Using 3000.');
    expect(m).toContain('<p class="rd-say" lang="en">Check this against the schedule on the drawing.</p>');
  });

  it("gives the reader's own sentences last", () => {
    expect(m.endsWith('<p class="rd-say" lang="en">The model could not read: slab thickness is smudged</p></div>')).toBe(true);
  });

  it('names the first row by the project own grid', () => {
    const first = rowsOf(m)[0] ?? '';
    expect(first).toContain('Bay widths, 1 to 3');
    expect(first).toContain('aria-label="Bay widths, 1 to 3"');
    expect(first).toContain('inputMode="text"');
  });
});

describe('confirming takes one off', () => {
  it('shows the confirmation and no mark', () => {
    const m = values(mixed, ['baysX']);
    const row = rowOf(m, 'baysX');
    expect(row).not.toContain('class="mark"');
    expect(row).toContain('Confirmed in this browser');
    expect(row).not.toContain('Confirm</button>');
    expect(row).not.toContain('data-need');
    expect(count(m, /data-need/g)).toBe(3);
  });

  it('says typed by you once a value that was not read holds text', () => {
    const typed = renderToStaticMarkup(
      h(LanguageProvider, { initial: 'en', children: h(ReaderValues, { reading: mixed, values: { ...valuesOf(mixed), slab: '125' }, confirmed: new Set<FieldKey>(), onChange: () => undefined, onConfirm: () => undefined }) }),
    );
    const row = rowOf(typed, 'slab');
    expect(row).toContain('Typed by you');
    expect(row).not.toContain('mark--none');
    expect(row).not.toContain('data-need');
  });
});

describe('the clean reading', () => {
  const m = values(clean);

  it('draws the two closed chains and marks nothing', () => {
    expect(count(m, /<svg class="chain"[^>]*data-state="closed"/g)).toBe(2);
    expect(count(m, /<svg class="chain"/g)).toBe(2);
    expect(m).not.toContain('class="mark');
    expect(m).not.toContain('data-need');
    expect(m).not.toContain('Confirm');
  });

  it('groups two rows by arithmetic and eleven by reading', () => {
    const [, rest = ''] = m.split('<h2 class="rd-group">Checked by arithmetic</h2>');
    const [checked = '', read = ''] = rest.split('<h2 class="rd-group">Read from the sheet</h2>');
    expect(count(checked, /<div class="rd-row"/g)).toBe(2);
    expect(count(read, /<div class="rd-row"/g)).toBe(11);
  });
});

describe('typing with no drawing', () => {
  const m = values(undefined);

  it('gives thirteen form rows with an input each and no characters', () => {
    expect(count(m, /<div class="rd-row form"/g)).toBe(13);
    expect(count(m, /<input /g)).toBe(13);
    expect(m).not.toContain('<q');
    expect(m).not.toContain('rd-group');
    expect(m).not.toContain('class="mark');
  });

  it('carries mm on the nine lengths and numeric keys on all but the bays', () => {
    expect(count(m, /<span class="rd-unit">mm<\/span>/g)).toBe(9);
    expect(count(m, /inputMode="numeric"/g)).toBe(7);
  });

  it('says the long labels before the grid is known', () => {
    expect(rowOf(m, 'baysX')).toContain('Bay widths along the numbered grid');
    expect(rowOf(m, 'columnZ')).toContain('Column size along the lettered grid');
  });
});

describe('the labels', () => {
  it('say the own grid of the project', () => {
    expect(fieldLabel('baysX', { lastNumber: 4 })).toEqual(['Bay widths, 1 to 4', 'बे की चौड़ाई, 1 से 4']);
    expect(fieldLabel('baysZ', { lastLetter: 'C' })).toEqual(['Bay widths, A to C', 'बे की चौड़ाई, A से C']);
    expect(fieldLabel('columnX', { lastNumber: 4 })[0]).toBe('Column size, 1 to 4');
    expect(fieldLabel('columnZ', { lastLetter: 'C' })[1]).toBe('कॉलम का नाप, A से C');
    expect(fieldLabel('baysX', {})[0]).toBe('Bay widths along the numbered grid');
    expect(fieldLabel('baysX', { lastLetter: 'C' })[0]).toBe('Bay widths along the numbered grid');
    expect(fieldLabel('slab', { lastNumber: 4, lastLetter: 'C' })[0]).toBe('Slab thickness');
  });
});

describe('in Hindi', () => {
  const m = values(mixed, [], 'hi');

  it('says the words in Hindi and keeps Latin digits', () => {
    expect(m).toContain('पुष्टि करें');
    expect(m).toContain('शीट से पढ़ा गया');
    expect(m).toContain('पढ़ा नहीं गया: टाइप करें');
    expect(m).toContain('बे की चौड़ाई, 1 से 3');
    expect(m).toContain('3600 + 4200 = 7800। शीट पर कुल 11400 छपा है, 3600 ज़्यादा।');
    expect(m).toContain('मॉडल ने 3300 कहा; उसके बताए अक्षर 3000 कहते हैं। 3000 लिया गया।');
    expect(m).not.toMatch(/[०-९]/);
  });

  it('says who confirmed, in Hindi', () => {
    const c = values(mixed, ['baysX'], 'hi');
    expect(rowOf(c, 'baysX')).toContain('इस ब्राउज़र से पुष्टि हुई');
    expect(rowOf(c, 'baysX')).not.toContain('आपने पुष्टि की');
  });

  it('starts in Hindi too', () => {
    const s = start({}, 'hi');
    expect(s).toContain('ड्रॉइंग अपलोड करें');
    expect(s).toContain('सैंपल ड्रॉइंग लें');
    expect(start({ noModel: true }, 'hi')).toContain('कोई AI मॉडल नहीं जुड़ा है: वैल्यू टाइप करें।');
  });
});

describe('what stands today starts unchosen', () => {
  const unchosen: StageChoice = { cast: '', brick: '', columnsAbove: false, edge: '', scaffold: '' };
  const stands = (value: StageChoice, lang: UiLanguage = 'en'): string =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(StandsToday, { storeys: 4, value, onChange: () => undefined }) }));

  it('shows four selects on the empty option, the storey counts and an unchecked box', () => {
    const m = stands(unchosen);
    const selects = m.match(/<select[\s\S]*?<\/select>/g) ?? [];
    expect(selects).toHaveLength(4);
    for (const select of selects) expect(select).toMatch(/<option value="" selected=""><\/option>/);
    expect(count(m, /selected=""/g)).toBe(4);
    for (const n of [0, 1, 2, 3, 4]) expect(m).toContain(`>${n} of 4</option>`);
    expect(m).toContain('>Up</option>');
    expect(m).toContain('>Front face</option>');
    expect(m).toMatch(/<input[^>]*type="checkbox"/);
    expect(m).not.toContain('checked');
  });

  it('keeps what the person chose and says it in Hindi', () => {
    const m = stands({ cast: '2', brick: '', columnsAbove: true, edge: 'no', scaffold: 'none' }, 'hi');
    expect(m).toContain('<option value="2" selected="">4 में से 2</option>');
    expect(m).toContain('<option value="no" selected="">नहीं है</option>');
    expect(m).toContain('<option value="none" selected="">नहीं है</option>');
    expect(m).toContain('checked');
    expect(m).toContain('अगली मंज़िल के कॉलम ढल चुके हैं');
  });
});

describe('the plan to press', () => {
  const gridX = [0, 3.6, 7.8, 11.4];
  const gridZ = [0, 4, 8.5];
  const plan = (anchors: { node: string; face: 'north' | 'south' | 'east' | 'west'; height: number }[], lang: UiLanguage = 'en'): string =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(PlanPicker, { gridX, gridZ, anchors, onToggle: () => undefined }) }));

  it('has a button for each of the twelve columns, two of them pressed, and writes no colour', () => {
    const m = plan([
      { node: 'C1', face: 'south', height: 1.3 },
      { node: 'C4', face: 'south', height: 1.3 },
    ]);
    expect(count(m, /<g class="pj-col" role="button"/g)).toBe(12);
    expect(count(m, /aria-pressed="true"/g)).toBe(2);
    expect(count(m, /aria-pressed="false"/g)).toBe(10);
    expect(m).toContain('aria-label="Column A1"');
    expect(m).toContain('aria-label="Plan of the bays. Press a column to put a QR sheet on it."');
    expect(m).not.toContain('#');
  });
});

describe('the sheet rows', () => {
  const rows = (anchors: { node: string; face: 'north' | 'south' | 'east' | 'west'; height: number }[], lang: UiLanguage = 'en'): string =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(SheetRows, { anchors, onChange: () => undefined }) }));

  it('asks to press a column when there is no sheet', () => {
    expect(rows([])).toContain('<p class="pj-none">Press a column to put a QR sheet on it.</p>');
  });

  it('offers the four faces and three heights, and shows a height of its own as it is', () => {
    const m = rows([{ node: 'C1', face: 'west', height: 1.2 }]);
    expect(m).toContain('Column C1');
    expect(m).toMatch(/<option value="west" selected="">Left face<\/option>/);
    expect(m).toMatch(/<option value="1.2" selected="">1.2 m<\/option><option value="1">1.0 m<\/option><option value="1.3">1.3 m<\/option><option value="1.6">1.6 m<\/option>/);
    expect(m).not.toContain('Eight sheets');
  });

  it('says so at eight sheets', () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ node: `A${i + 1}`, face: 'south' as const, height: 1.3 }));
    expect(rows(eight)).toContain('<p class="q">Eight sheets is the most a project can have.</p>');
  });
});
