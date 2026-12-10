import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CheckRun } from '../../../../shared/api';
import { demoProject } from '../../../../shared/demo';
import type { Finding, FindingStatus } from '../../../../shared/findings';
import { WORDS } from '../../../../shared/words';
import type { BuildingElement } from '../../../../shared/types';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { entryRows, entrySig, floorName, floorsOf, lastCheckOf, lastCheckWords, lastMark, onFloor, panelRows, partName, propLabel, terms, valueHi, valueText } from './element';
import { FloorControl } from './FloorControl';

const project = demoProject();
const element = (id: string): BuildingElement => {
  const e = project.elements.find((x) => x.id === id);
  if (!e) throw new Error(`no element ${id}`);
  return e;
};

function finding(status: FindingStatus, confidence: number, elementId = 'COL-S0-C2', n = 1, secondLook: Finding['secondLook'] = 'none'): Finding {
  return {
    n,
    elementId,
    kind: 'column',
    label: 'Column C2',
    status,
    confidence,
    note: '',
    severity: status === 'missing' ? 'high' : 'none',
    why: '',
    reference: '',
    secondLook,
  };
}

function run(findings: Finding[], mode: 'live' | 'standin' = 'live'): CheckRun {
  return { mode, findings } as unknown as CheckRun;
}

describe('the rows of the panel', () => {
  it('four first, the rest behind', () => {
    const rows = panelRows(element('COL-S0-C2'));
    expect(rows.first).toEqual([
      ['Size', '230 × 450 mm'],
      ['Main bars', '4 nos. 16 mm + 4 nos. 12 mm'],
      ['Concrete', 'M25'],
      ['Steel', 'Fe 500D'],
    ]);
    expect(rows.rest).toEqual([
      ['Ties', '8 mm @ 150 c/c, 100 c/c near joints'],
      ['Clear cover', '40 mm'],
      ['Top level', '+3.450 m'],
      ['Grid', 'C2'],
    ]);
    const bare: BuildingElement = { ...element('COL-S0-C2'), props: { Span: '3.6 m', Ties: '', Thickness: 150 } };
    expect(panelRows(bare)).toEqual({
      first: [
        ['Span', '3.6 m'],
        ['Thickness', '150'],
        ['Grid', 'C2'],
      ],
      rest: [],
    });
  });
});

describe('the floors', () => {
  it('floors', () => {
    expect(floorsOf(project.elements)).toEqual([0, 1, 2]);
    expect(floorName(0)).toBe('G');
    expect(floorName(2)).toBe('2');
    expect(project.elements.filter(onFloor('all'))).toHaveLength(project.elements.length);
    const one = project.elements.filter(onFloor(1));
    expect(one.length).toBeGreaterThan(0);
    expect(one.every((e) => e.storey === 1)).toBe(true);
  });
});

describe('what the last check says', () => {
  const words = (r: CheckRun | undefined, id = 'COL-S0-C2') => lastCheckWords(lastCheckOf(r, undefined, id));

  it('says a pass as seen built and nothing more, with no number', () => {
    const pass = [WORDS.passSeen.en, WORDS.passSeen.hi];
    expect(words(run([finding('as_designed', 0.95)]))).toEqual(pass);
    expect(words(run([finding('as_designed', 0.55, 'COL-S0-C2', 1, 'agreed')]))).toEqual(pass);
    for (const side of pass) expect(side).not.toMatch(/\d/);
  });

  it('says the outcome and the second look, with no number', () => {
    expect(words(run([finding('missing', 0.96, 'COL-S0-C2', 1, 'agreed')]))).toEqual(['Not built. Two looks agree.', 'नहीं बना। दोनों जाँच सहमत।']);
    expect(words(run([finding('missing', 0.96, 'COL-S0-C2', 1, 'disagreed')]))).toEqual(['Not built. Two looks disagree.', 'नहीं बना। दोनों जाँच सहमत नहीं।']);
    expect(words(run([finding('missing', 0.96)]))).toEqual(['Not built. No second look.', 'नहीं बना। दूसरी जाँच नहीं हुई।']);
    expect(words(run([finding('not_assessed', 0)]))).toEqual(['Not assessed.', 'जाँचा नहीं गया।']);
  });

  it('gives no sentence a number, whatever the confidence or the second look', () => {
    for (const status of ['as_designed', 'missing', 'cannot_judge', 'not_assessed'] as const) {
      for (const look of ['none', 'agreed', 'disagreed', 'unsure', 'unfinished'] as const) {
        for (const side of words(run([finding(status, 0.95, 'COL-S0-C2', 1, look)])) ?? []) expect(side).not.toMatch(/\d/);
      }
    }
  });

  it('says why there is nothing to say', () => {
    expect(words(run([finding('missing', 0.9, 'COL-S0-C3')]))).toEqual(['Not in the last check.', 'पिछली जाँच में नहीं था।']);
    expect(words(undefined)).toEqual(['No check has been run on this model from this browser.', 'इस ब्राउज़र से इस मॉडल की कोई जाँच नहीं हुई है।']);
    expect(words(run([finding('missing', 0.9)], 'standin'))).toEqual([
      'No AI model is connected. Nothing looked at this picture.',
      'कोई AI मॉडल नहीं जुड़ा है। इस तस्वीर को किसी ने नहीं देखा।',
    ]);
  });

  it('leaves a failure to the screen', () => {
    const last = lastCheckOf(run([finding('missing', 0.9)]), new Error('down'), 'COL-S0-C2');
    expect(last.kind).toBe('failed');
    expect(lastCheckWords(last)).toBeUndefined();
  });

  it('the worst finding of an element speaks', () => {
    const last = lastCheckOf(run([finding('as_designed', 0.95, 'COL-S0-C2', 1), finding('missing', 0.96, 'COL-S0-C2', 2)]), undefined, 'COL-S0-C2');
    expect(last.kind === 'finding' && last.finding.status).toBe('missing');
  });
});

describe('the floor control', () => {
  const render = (lang: UiLanguage, floors: readonly number[]) =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(FloorControl, { floors, value: 'all', onChange: () => undefined }) }));

  it('has All and one button for each floor', () => {
    const markup = render('en', [0, 1, 2, 3]);
    expect(markup).toContain('<div class="sh-seg" role="group" aria-label="Floor">');
    const labels = [...markup.matchAll(/<button type="button" aria-pressed="(true|false)">([^<]*)<\/button>/g)].map((m) => [m[1], m[2]]);
    expect(labels).toEqual([
      ['true', 'All'],
      ['false', 'G'],
      ['false', '1'],
      ['false', '2'],
      ['false', '3'],
    ]);
  });

  it('reads सभी in Hindi', () => {
    expect(render('hi', [0, 1])).toContain('>सभी</button>');
  });

  it('is not shown for one floor', () => {
    expect(render('en', [0])).toBe('');
  });
});

describe('the rows of an entry', () => {
  it('two symbols, then every other value in the data order', () => {
    const col = entryRows(element('COL-S0-A1'));
    expect(col.symbols).toEqual([
      { key: 'Concrete', value: 'M25' },
      { key: 'Steel', value: 'Fe 500D' },
    ]);
    expect(col.rows.map(([k]) => k)).toEqual(['Main bars', 'Ties', 'Clear cover']);
    const scaffold = entryRows(element('SCF-A1-B1'));
    expect(scaffold.symbols).toEqual([]);
    expect(scaffold.rows.map(([k]) => k)).toEqual(['Type', 'Width', 'Lift height', 'Working platform', 'Tied to structure']);
  });

  it('leaves out a value that is empty', () => {
    const bare: BuildingElement = { ...element('COL-S0-A1'), props: { Concrete: ' ', Steel: 'Fe 500D', Ties: '', Span: '3.6 m' } };
    expect(entryRows(bare)).toEqual({ symbols: [{ key: 'Steel', value: 'Fe 500D' }], rows: [['Span', '3.6 m']] });
  });
});

describe('labels and values in Hindi', () => {
  it('labels as the design writes them', () => {
    expect(propLabel('Main bars', 'hi')).toBe('मुख्य सरिया');
    expect(propLabel('Clear cover', 'hi')).toBe('कवर');
    expect(propLabel('Ties', 'hi')).toBe('टाई');
    expect(propLabel('Lap', 'hi')).toBe('लैप');
    expect(propLabel('Length', 'hi')).toBe('लंबाई');
    expect(propLabel('Mortar', 'hi')).toBe('मसाला');
  });

  it('values in Hindi units, grades and figures untouched', () => {
    expect(valueHi('4 nos. 16 mm + 4 nos. 12 mm')).toBe('4 नग 16 mm + 4 नग 12 mm');
    expect(valueHi('2 nos. 16 mm top, 3 nos. 16 mm bottom')).toBe('ऊपर 2 नग 16 mm, नीचे 3 नग 16 mm');
    expect(valueHi('8 mm @ 150 c/c, 100 c/c near joints').endsWith('जोड़ के पास')).toBe(true);
    expect(valueHi('Fe 500D')).toBe('Fe 500D');
    expect(valueText('40 mm', 'en')).toBe('40 mm');
    expect(valueText('4 nos. 16 mm', 'hi')).toBe('4 नग 16 mm');
  });

  it('a long value wraps between its terms', () => {
    expect(terms('4 nos. 16 mm + 4 nos. 12 mm')).toEqual(['4 nos. 16 mm +', '4 nos. 12 mm']);
    expect(terms('40 mm')).toEqual(['40 mm']);
  });
});

describe('the last check as a plate', () => {
  const mark = (status: FindingStatus, n = 19) => lastMark(lastCheckOf(run([finding(status, 0.9, 'COL-S2-B3', n)]), undefined, 'COL-S2-B3'));

  it('a finding is a plate and a word', () => {
    expect(mark('missing')).toEqual({ n: 19, kind: 'nb', word: ['Not built', 'नहीं बना'], eye: false });
    expect(mark('shifted')?.kind).toBe('nb');
    expect(mark('different')?.kind).toBe('nb');
    expect(mark('cannot_judge')).toEqual({ n: 19, kind: 'cj', word: ['Cannot judge', 'तय नहीं हो सका'], eye: false });
    expect(mark('as_designed')).toEqual({ n: 19, kind: 'ok', word: ['Seen built', 'बना दिखा'], eye: true });
  });

  it('claims nothing otherwise', () => {
    expect(mark('not_assessed')).toBeUndefined();
    expect(lastMark({ kind: 'none' })).toBeUndefined();
    expect(lastMark({ kind: 'noModel' })).toBeUndefined();
    expect(lastMark({ kind: 'notIn' })).toBeUndefined();
    expect(lastMark({ kind: 'failed', failure: new Error('down') })).toBeUndefined();
  });

  it('no word holds a digit', () => {
    for (const status of ['missing', 'shifted', 'different', 'cannot_judge', 'as_designed'] as const) for (const side of mark(status)?.word ?? []) expect(side).not.toMatch(/\d/);
  });
});

describe('the name of a part and the signature of its entry', () => {
  it('names a part, with the mark when there is one', () => {
    const col = element('COL-S2-B3');
    expect(partName(col, 'en')).toBe('Column B3, second floor');
    expect(partName(col, 'hi')).toBe('कॉलम B3, दूसरी मंज़िल');
    const m = lastMark(lastCheckOf(run([finding('missing', 0.9, 'COL-S2-B3', 19)]), undefined, 'COL-S2-B3'));
    expect(partName(col, 'en', m)).toBe('Column B3, second floor, 19 Not built');
    expect(partName(col, 'hi', m)).toBe('कॉलम B3, दूसरी मंज़िल, 19 नहीं बना');
  });

  it('parts with the same ruling share a signature', () => {
    const grounds = project.elements.filter((e) => e.kind === 'column' && e.storey === 0).slice(0, 2);
    expect(grounds).toHaveLength(2);
    expect(entrySig(grounds[0]!, undefined)).toBe(entrySig(grounds[1]!, undefined));
    const beam = project.elements.find((e) => e.kind === 'beam')!;
    expect(entrySig(beam, undefined)).not.toBe(entrySig(grounds[0]!, undefined));
    const m = lastMark(lastCheckOf(run([finding('missing', 0.9, grounds[0]!.id, 3)]), undefined, grounds[0]!.id));
    expect(entrySig(grounds[0]!, m)).not.toBe(entrySig(grounds[0]!, undefined));
  });
});
