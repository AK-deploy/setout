/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BOARD_ROWS } from '../../../eval/core/board';
import type { BuildId, ResultSet } from '../../../eval/core/builds';
import type { DefectRow } from '../../../eval/core/structure';
import type { CaseRow, PlacementRow, ResultFile, StructureRow } from '../../../eval/core/result';
import type { SealFile } from '../../../eval/core/seal';
import { BOARD_WORDS, REPAIR_WORDS } from '../../../eval/core/words';
import { LanguageProvider, type UiLanguage } from '../lib/i18n';
import { RepairView, ScoreboardView, readResultModules, readSealModules } from './Scoreboard';

const AT = '2026-12-14T09:00:00.000Z';
const HASH = 'ab12'.repeat(16);

function file(build: BuildId, set: ResultSet, cases: CaseRow[], extra: Partial<ResultFile> = {}): ResultFile {
  return {
    format: 1,
    origin: 'runner',
    build: { id: build, commit: `${build}-commit`, committedAt: '2026-12-01T00:00:00.000Z', dirty: false },
    set,
    half: 'sealed',
    casesSha256: 'a'.repeat(64),
    planned: cases.map((c) => c.id),
    excluded: [],
    canAsk: true,
    sessions: [],
    cases,
    ...extra,
  };
}

function place(id: string, count: PlacementRow['count'], distanceMm?: number): PlacementRow {
  return {
    kind: 'place',
    id,
    at: AT,
    seconds: 2,
    true_place: 'P-1',
    status: count === 'cannot_place' ? 'cannot_place' : 'placed',
    ...(distanceMm === undefined ? {} : { distanceMm }),
    count,
  };
}

/** Three right, one wrong, one cannot place: "1 of 4 answered (5% to 70%)". */
function stills(): CaseRow[] {
  return [place('S3-002', 'right', 2), place('S3-003', 'right', 4), place('S3-006', 'right', 9), place('S3-007', 'wrong'), place('S3-010', 'cannot_place')];
}

function defect(n: number, count: DefectRow['count'], confidence: number): DefectRow {
  return {
    defectId: `D0${n}`,
    elementId: `C${n}`,
    defect: 'shifted',
    n,
    status: 'shifted',
    confidence,
    secondLook: 'none',
    handoff: false,
    claim: 'everything',
    count,
  };
}

function structure(id: string, planted: DefectRow[]): StructureRow {
  return {
    kind: 'structure',
    id,
    at: AT,
    seconds: 40,
    view: 'P1',
    runId: `run-${id}`,
    model: 'model-one',
    calls: 2,
    costInr: 4,
    serverMs: 1000,
    elements: 10,
    sound: 7,
    planted,
    falseAlarms: [],
    plantedNotInCheck: [],
    warnings: 0,
  };
}

const SEAL: SealFile = {
  rule: 'Every second case is sealed.',
  sealedAt: '2026-12-11T05:00:00.000Z',
  manifestSha256: HASH,
  sealed: { S1: 2, S2: 4, S3: 6 },
  open: { S1: 2, S2: 4, S3: 6 },
};

function page(props: { files?: ResultFile[]; seal?: SealFile; unreadable?: string[] } = {}, lang: UiLanguage = 'en'): string {
  const { files = [], ...rest } = props;
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(ScoreboardView, { files, ...rest }) }));
}

/** The cells of one row of the markup, each as its inner markup. */
function cellsOf(markup: string, row: string, tag = 'td'): string[] {
  const tr = new RegExp(`<tr data-row="${row}">(.*?)</tr>`).exec(markup);
  if (!tr) throw new Error(`no row ${row}`);
  return [...tr[1]!.matchAll(new RegExp(`<${tag}[^>]*>(.*?)</${tag}>`, 'g'))].map((m) => m[1]!);
}

const text = (markup: string): string => markup.replace(/<[^>]+>/g, '');
const tds = (markup: string): string[] => [...markup.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1]!);

describe('the scoreboard page', () => {
  it('with no result file every cell says not measured yet, and none holds a number', () => {
    const cells = tds(page());
    expect(cells).toHaveLength(33);
    const notRun = BOARD_ROWS.filter((r) => r.id.startsWith('structure_')).length;
    expect(notRun).toBe(4);
    let notRunSeen = 0;
    for (const row of BOARD_ROWS) {
      const rowCells = cellsOf(page(), row.id);
      rowCells.forEach((cell, i) => {
        if (row.id.startsWith('structure_') && i === 1) {
          notRunSeen += 1;
          expect(text(cell)).toBe('Not run');
          expect(cell).not.toContain('—');
        } else {
          expect(cell).toContain('—');
          expect(text(cell)).toContain('not measured yet');
        }
      });
    }
    expect(notRunSeen).toBe(4);
    for (const cell of cells) expect(text(cell)).not.toMatch(/\d/);
  });

  it('three builds as columns, in order', () => {
    const markup = page();
    const head = /<thead><tr>(.*?)<\/tr><\/thead>/.exec(markup)![1]!;
    const names = [...head.matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) => text(m[1]!));
    expect(names).toEqual(['Measure', 'round1', 'r2-start', 'final']);
  });

  it('the head of a dated column holds the tag and a span.sb-q with the date; an open run gives no date', () => {
    const sealed = file('final', 'S3', stills(), { build: { id: 'final', commit: 'c', committedAt: '2026-12-09T00:00:00.000Z', dirty: false } });
    const open = file('round1', 'S1', [], { half: 'open', build: { id: 'round1', commit: 'c', committedAt: '2026-12-02T00:00:00.000Z', dirty: false } });
    const markup = page({ files: [sealed, open] });
    const head = /<thead><tr>(.*?)<\/tr><\/thead>/.exec(markup)![1]!;
    expect(head).toContain('>final<span class="sb-q">9 Dec</span></th>');
    const round1 = /<th[^>]*data-build="round1"[^>]*>(.*?)<\/th>/.exec(head)![1]!;
    expect(round1).toBe('round1');
    expect(round1).not.toContain('class="sb-q"');
  });

  it('eleven measures as rows, in the order of the plan', () => {
    const markup = page();
    const ids = [...markup.matchAll(/<tr data-row="([a-z_]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(BOARD_ROWS.map((r) => r.id));
    expect(ids).toHaveLength(11);
    const names = ids.map((id) => text(cellsOf(markup, id!, 'th')[0]!));
    expect(names[1]).toContain('Cannot place');
    expect(names[4]).toContain('Cannot place');
  });

  it('a sealed run fills its cell from its rows', () => {
    const markup = page({ files: [file('final', 'S3', stills())] });
    const [round1, r2, final] = cellsOf(markup, 'stills_wrong');
    expect(text(final!)).toBe('1 of 4 answered (5% to 70%)');
    expect(text(round1!)).toContain('not measured yet');
    expect(text(r2!)).toContain('not measured yet');
  });

  it('an open run changes nothing on the page', () => {
    const open = page({ files: [file('final', 'S3', stills(), { half: 'open' })] });
    expect(open).toBe(page());
  });

  it('could not be asked is said in words', () => {
    const markup = page({ files: [file('round1', 'S3', [], { canAsk: false, cannotAskWhy: 'It has no such question.' })] });
    for (const id of ['stills_wrong', 'stills_cannot', 'stills_distance']) {
      const cell = cellsOf(markup, id)[0]!;
      expect(text(cell)).toBe('Could not be asked');
      expect(cell).not.toContain('—');
    }
  });

  it('the lines under the table come from the files', () => {
    const bare = page();
    expect(bare).not.toContain('Round 1, view');
    expect(bare).not.toContain('Model:');
    expect(bare).not.toContain('Broke, seen early or not run');
    expect(bare).not.toContain('Cases sealed');
    expect(bare).not.toContain('SHA-256');
    expect(bare).toContain('The structure pictures were public before the seal.');
    expect(bare).toContain('A small set bounds the true rate only loosely.');

    const stored = file('round1', 'S1', [structure('S1-001', [defect(1, 'passed_wrongly', 0.9), defect(2, 'passed_wrongly', 0.9)])], { origin: 'stored_check', build: { id: 'round1', commit: 'c', committedAt: '2026-12-08T00:00:00.000Z', dirty: false } });
    const sealedS1 = file('final', 'S1', [structure('S1-002', [defect(1, 'caught', 0.8)])]);
    const full = page({ files: [stored, sealedS1], seal: SEAL });
    expect(text(full)).toContain('Round 1, view P1, 14 Dec: 2 of 2 planted defects passed wrongly, each at 0.90.');
    expect(text(full)).toContain('Model: model-one. Each model-scored case was run once.');
    expect(text(full)).toContain('Broke, seen early or not run:');
    expect(text(full)).toContain('Cases sealed 11 Dec');
    expect(full).toContain(`SHA-256 ${HASH}`);
    expect(HASH).toHaveLength(64);
  });

  it('says so when a result file cannot be read', () => {
    const markup = page({ unreadable: ['final.S3.sealed.json'] });
    expect(markup).toContain('role="alert"');
    expect(text(markup)).toContain('A result file cannot be read: final.S3.sealed.json.');
  });

  it('the scoreboard stands on the sheet', () => {
    const markup = page();
    expect(markup).toContain('class="page sb sb-board');
    expect(markup.match(/<main/g)).toHaveLength(1);
    expect(markup.match(/<footer class="tb/g)).toHaveLength(1);
    expect(markup).toContain('<h1 class="sb-lead">Same sealed cases, three builds.</h1>');
    for (const gone of ['class="wide', 'class="hdr', 'class="lang"', 'class="answer"', 'class="tbl']) expect(markup).not.toContain(gone);
  });

  it('the page in Hindi', () => {
    const markup = page({ files: [file('final', 'S3', stills())], seal: SEAL }, 'hi');
    expect(markup).toContain('<h1 class="sb-lead">वही सील किए केस, तीन बिल्ड।</h1>');
    expect(text(cellsOf(markup, 'stills_wrong')[0]!)).toContain('अभी मापा नहीं गया');
    const head = /<thead><tr>(.*?)<\/tr><\/thead>/.exec(markup)![1]!;
    const tags = [...head.matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) => text(m[1]!).replace(/\d+ [^\s]+$/, '').trim());
    expect(tags.slice(1)).toEqual(['round1', 'r2-start', 'final']);
    expect(text(markup)).not.toMatch(/[०-९]/);
    expect(text(markup)).toContain('तस्वीरें 1:50 के टेबल मॉडल और वर्चुअल साइट की हैं। असली साइट की कोई नहीं।');
    expect(text(markup)).not.toContain('कोड से बनी');
    expect(text(cellsOf(markup, 'stills_wrong')[2]!)).toBe('जवाब वाले 4 में से 1 (5% से 70%)');
  });

  it('reads the result modules', () => {
    const good = file('final', 'S3', stills());
    const read = readResultModules({ '../../../eval/results/a.json': good, '../../../eval/results/b.json': {} });
    expect(read.files).toHaveLength(1);
    expect(read.unreadable).toEqual(['b.json']);
    expect(readSealModules({ '../../../eval/seal.json': SEAL })).toEqual({ seal: SEAL, unreadable: [] });
    expect(readSealModules({ '../../../eval/seal.json': { rule: 'x' } })).toEqual({ unreadable: ['seal.json'] });
    expect(readSealModules({})).toEqual({ unreadable: [] });
  });

  it('types no sentence of its own', () => {
    const source = readFileSync(new URL('./Scoreboard.tsx', import.meta.url), 'utf8');
    expect(source).not.toMatch(/\bt\(/);
    expect(source).not.toMatch(/[ऀ-ॿ]/);
    expect(Object.keys(BOARD_WORDS).length).toBeGreaterThan(30);
  });
});

/** One planted position or size defect as a build said of it. */
function said(id: string, elementId: string, over: Partial<DefectRow> = {}): DefectRow {
  return { ...defect(1, 'passed_wrongly', 0.95), defectId: id, elementId, status: 'as_designed', ...over };
}

const REPAIRED: [string, string][] = [['D02', 'COL-S0-C2'], ['D10', 'COL-S1-A4'], ['D03', 'BM-S1-C2-C3']];
const before = (): ResultFile => file('round1', 'S1', [structure('S1-P1', REPAIRED.map(([d, e]) => said(d, e)))], { half: 'open' });
const after = (): ResultFile =>
  file('final', 'S1', [structure('S1-P1', REPAIRED.map(([d, e]) => said(d, e, { claim: 'presence', count: 'not_checked' })))], { half: 'open' });

function repair(files: ResultFile[], lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(RepairView, { files, view: 'P1' }) }));
}

const bodyRows = (markup: string): string[] => [...(/<tbody>(.*?)<\/tbody>/.exec(markup)?.[1] ?? '').matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map((m) => m[1]!);

describe('the repair page', () => {
  it('the repair page is a state of the scoreboard', () => {
    const markup = repair([before(), after()]);
    const rows = bodyRows(markup);
    expect(rows).toHaveLength(3);
    const first = rows[0]!;
    const head = /<th scope="row">(.*?)<\/th>/.exec(first)![1]!;
    expect(text(head)).toContain('A column 400 mm off its grid');
    expect(text(head)).toContain('Column C2, ground floor');
    expect(head).toContain('class="kp kp-mini keyplan');
    const [second, third] = [...first.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1]!);
    expect(second).toContain('<q>Matches the drawing</q>');
    expect(text(second!)).toContain('confidence 0.95');
    expect(text(third!)).toBe('Seen built. Position and size not checked from this photo.');
    const lead = /<h1 class="sb-lead">(.*?)<\/h1>/.exec(markup)![1]!;
    expect(text(lead)).toBe(`The first build passed these 3. ${REPAIR_WORDS.leadRest.en}`);
  });

  it('the repair page stands on the sheet', () => {
    const markup = repair([before(), after()]);
    expect(markup).toContain('class="page sb sb-repair-page');
    expect(markup).toContain('href="/scoreboard"');
    expect(markup).not.toContain('style="width');
  });

  it('says nothing it has no file for', () => {
    const markup = repair([]);
    expect(text(/<h1 class="sb-lead">(.*?)<\/h1>/.exec(markup)![1]!)).toBe('The repair');
    const cells = tds(markup);
    expect(cells).toHaveLength(6);
    for (const cell of cells) {
      expect(cell).toContain('—');
      expect(text(cell)).toContain('not measured yet');
      expect(text(cell)).not.toMatch(/\d/);
    }
    expect(text(markup)).toContain(REPAIR_WORDS.foot.en);
  });

  it('does not say the repair finds them unless the final rows bear it out', () => {
    const claiming = file('final', 'S1', [structure('S1-P1', REPAIRED.map(([d, e]) => said(d, e)))], { half: 'open' });
    expect(text(repair([before(), claiming]))).not.toContain(REPAIR_WORDS.leadRest.en);
  });

  it('the repair page in Hindi', () => {
    const markup = repair([before(), after()], 'hi');
    const head = /<thead><tr>(.*?)<\/tr><\/thead>/.exec(markup)![1]!;
    expect([...head.matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) => text(m[1]!))).toEqual(['जानबूझकर रखी गई गड़बड़ी', 'राउंड 1 का बिल्ड', 'सुधार के बाद']);
    expect(markup).toContain('<q>ड्रॉइंग के अनुसार</q>');
  });
});
