import { execFile } from 'node:child_process';
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Case } from '../core/case.js';
import type { ResultFile } from '../core/result.js';
import { casesSha256, missingPictures, picturePath, readCases, readSeenEarly, strayFiles } from './cases.js';
import { FREE_AFTER_FINAL, GitError, buildStamp, differsFrom, headState } from './git.js';
import { ResultError, loadAllResults, loadResult, saveRaw, saveResult } from './results.js';

const run = promisify(execFile);
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'eval-io-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const S3 = (id: string) => ({
  id,
  unit: 'CH-02',
  true_place: 'P-1',
  true_spot_mm: [69, 63],
  plate_text: ['WC-350-A', 'K24-07731'],
  plate_text_again: ['WC-350-A', 'K24-07731'],
  plate_kind: 'printed',
  true_record: 'PO 1045 line 3, CH-02',
});

const put = (name: string, content: unknown) =>
  writeFile(join(dir, name), typeof content === 'string' ? content : JSON.stringify(content));

describe('cases', () => {
  it('reads the cases of a folder in order of id', async () => {
    await put('S3-014.json', S3('S3-014'));
    await put('S3-002.json', S3('S3-002'));
    await put('S3-014.jpg', 'picture');
    await put('S1-P2.json', { id: 'S1-P2', view: 'P2' });
    const good = await readCases(dir);
    expect(good.problems).toEqual([]);
    expect(good.cases.map((c) => c.id)).toEqual(['S1-P2', 'S3-002', 'S3-014']);
    expect((await readCases(dir, 'S3')).cases.map((c) => c.id)).toEqual(['S3-002', 'S3-014']);

    await put('S3-020.json', '{ not json');
    await put('S3-021.json', S3('S3-099'));
    const bad = await readCases(dir);
    expect(bad.cases).toHaveLength(3);
    expect(bad.problems).toHaveLength(2);
    expect(bad.problems[0]).toContain('S3-020.json');
    expect(bad.problems[1]).toContain('S3-021.json');
  });

  it('says when the folder is not there', async () => {
    const missing = join(dir, 'eval/cases/open');
    const r = await readCases(missing);
    expect(r.cases).toEqual([]);
    expect(r.problems).toEqual([`There is no folder ${missing}.`]);
  });

  it('finds the pictures of a case', async () => {
    const s1 = { set: 'S1', id: 'S1-P2', view: 'P2' } as const satisfies Case;
    expect(picturePath('eval/cases/open', s1, 'still')).toBe('examples/photos/shanti-a-P2.jpg');
    const s3 = { set: 'S3', id: 'S3-014', unit: 'CH-02', true_place: 'P-1' } as const satisfies Case;
    expect(picturePath('D', s3, 'still')).toBe('D/S3-014.jpg');
    expect(picturePath('D', s3, 'plate')).toBe('D/S3-014-plate.jpg');
    const s3b = { ...s3, id: 'S3-015' } as const;
    await put('S3-014.jpg', 'x');
    await put('S3-014-plate.jpg', 'x');
    await put('S3-015.jpg', 'x');
    expect(await missingPictures(dir, [s3, s3b], 'still')).toEqual([]);
    expect(await missingPictures(dir, [s3, s3b], 'plate')).toEqual([join(dir, 'S3-015-plate.jpg').replace(/\\/g, '/')]);
    expect(await missingPictures(dir, [s3b], 'still')).toEqual([]);
  });

  it('sees a stray file', async () => {
    for (const n of ['notes.txt', 'IMG_0412.jpg', 'S3-014.json', 'S3-014.jpg', 'S3-014-plate.jpg']) await put(n, 'x');
    expect(await strayFiles(dir)).toEqual(['IMG_0412.jpg', 'notes.txt']);
    await expect(strayFiles(join(dir, 'nope'))).rejects.toThrow(/could not be read/);
  });

  it('the hash of the truth moves when a case file moves', async () => {
    await put('S3-002.json', S3('S3-002'));
    await put('S3-014.json', S3('S3-014'));
    await put('S3-002.jpg', 'a');
    const base = await casesSha256(dir, ['S3-002', 'S3-014']);
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(await casesSha256(dir, ['S3-002', 'S3-014'])).toBe(base);
    expect(await casesSha256(dir, ['S3-014', 'S3-002'])).not.toBe(base);
    await put('S3-002.jpg', 'changed picture');
    expect(await casesSha256(dir, ['S3-002', 'S3-014'])).toBe(base);
    await put('S3-014.json', JSON.stringify(S3('S3-014')) + ' ');
    expect(await casesSha256(dir, ['S3-002', 'S3-014'])).not.toBe(base);
  });

  it('reads the seen-early list, or none', async () => {
    const file = join(dir, 'seen-early.json');
    expect(await readSeenEarly(file)).toEqual([]);
    await writeFile(file, JSON.stringify([{ id: 'S3-002', reason: 'The photo was shown on the shooter screen.' }]));
    expect(await readSeenEarly(file)).toEqual([{ id: 'S3-002', reason: 'The photo was shown on the shooter screen.' }]);
    await writeFile(file, '{}');
    await expect(readSeenEarly(file)).rejects.toThrow(file);
    await writeFile(file, JSON.stringify([{ id: 'S3-002', reason: '' }]));
    await expect(readSeenEarly(file)).rejects.toThrow(file);
    await writeFile(file, '{ nope');
    await expect(readSeenEarly(file)).rejects.toThrow(file);
  });
});

const RESULT: ResultFile = {
  format: 1,
  origin: 'runner',
  build: { id: 'final', commit: 'abc123', committedAt: '2026-12-11T10:00:00+05:30', dirty: false },
  set: 'S3',
  half: 'sealed',
  casesSha256: 'f'.repeat(64),
  planned: ['S3-002'],
  excluded: [],
  canAsk: true,
  sessions: [],
  cases: [],
};

describe('result files', () => {
  it('a result file is written whole', async () => {
    const path = await saveResult(dir, RESULT);
    expect(path).toBe(`${dir}/final.S3.sealed.json`);
    expect(await readdir(dir)).toEqual(['final.S3.sealed.json']);
    expect(await loadResult(path)).toEqual(RESULT);
    expect((await readFile(path, 'utf8')).endsWith('}\n')).toBe(true);
    await saveResult(dir, { ...RESULT, planned: ['S3-002', 'S3-003'] });
    expect(await readdir(dir)).toEqual(['final.S3.sealed.json']);
    expect((await loadResult(path))?.planned).toHaveLength(2);
    expect(await loadResult(join(dir, 'missing.json'))).toBeUndefined();
    await writeFile(join(dir, 'broken.json'), '{');
    await expect(loadResult(join(dir, 'broken.json'))).rejects.toBeInstanceOf(ResultError);
    await writeFile(join(dir, 'odd.json'), '{"format":2}');
    await expect(loadResult(join(dir, 'odd.json'))).rejects.toThrow(/odd\.json/);
    await rm(join(dir, 'broken.json'));
    await rm(join(dir, 'odd.json'));
    expect(await loadAllResults(dir)).toEqual([{ ...RESULT, planned: ['S3-002', 'S3-003'] }]);
    await expect(loadAllResults(join(dir, 'none'))).rejects.toBeInstanceOf(ResultError);
  });

  it("keeps the build's whole answer beside the result", async () => {
    await saveRaw(dir, RESULT, 'S3-002', { findings: [] });
    const path = join(dir, 'raw/final.S3.sealed/S3-002.json');
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ findings: [] });
    await expect(saveRaw(dir, RESULT, '../x', {})).rejects.toBeInstanceOf(ResultError);
    await access(path);
  });
});

async function git(cwd: string, ...args: string[]): Promise<string> {
  return (await run('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd })).stdout;
}
async function write(cwd: string, name: string, text: string) {
  await mkdir(join(cwd, name, '..'), { recursive: true });
  await writeFile(join(cwd, name), text);
}

describe('git', () => {
  it('names a commit', async () => {
    await git(dir, 'init', '-q');
    await git(dir, 'config', 'user.email', 'a@example.test');
    await git(dir, 'config', 'user.name', 'A');
    await write(dir, 'a.txt', 'one');
    await write(dir, 'eval/results/x.json', '{}');
    await git(dir, 'add', '-A');
    await git(dir, 'commit', '-q', '-m', 'first');
    await git(dir, 'tag', 'round1');
    const commit = (await git(dir, 'rev-parse', 'HEAD')).trim();

    const stamp = await buildStamp('round1', dir);
    expect(stamp).toMatchObject({ id: 'round1', commit, dirty: false });
    expect(Number.isNaN(Date.parse(stamp.committedAt))).toBe(false);
    await expect(buildStamp('final', dir)).rejects.toBeInstanceOf(GitError);
    await expect(buildStamp('final', dir)).rejects.toThrow('There is no tag "final" in this repository.');
    expect(await headState(dir)).toMatchObject({ commit, dirty: false });
    expect(await differsFrom('round1', dir)).toEqual([]);

    // only free paths change
    await write(dir, 'eval/results/x.json', '{"a":1}');
    await write(dir, 'eval/results/new.json', '{}');
    await write(dir, 'eval/GATE.md', 'g');
    await write(dir, 'eval/seen-early.json', '[]');
    await write(dir, 'e2e/a.spec.ts', 'e');
    await write(dir, 'playwright.config.ts', 'p');
    expect((await headState(dir)).dirty).toBe(true);
    expect(await buildStamp('working', dir)).toMatchObject({ id: 'working', commit, dirty: true });
    expect(await differsFrom('round1', dir)).toEqual([]);

    // a changed file and a new file, uncommitted
    await write(dir, 'a.txt', 'two');
    await write(dir, 'b.txt', 'new');
    expect(await differsFrom('round1', dir)).toEqual(['a.txt', 'b.txt']);

    // committed after the tag
    await git(dir, 'add', '-A');
    await git(dir, 'commit', '-q', '-m', 'second');
    expect(await differsFrom('round1', dir)).toEqual(['a.txt', 'b.txt']);
    expect(await buildStamp('round1', dir)).toMatchObject({ commit, dirty: false });
    await expect(differsFrom('nope', dir)).rejects.toBeInstanceOf(GitError);
    expect(FREE_AFTER_FINAL).toContain('e2e/');
  });
});
