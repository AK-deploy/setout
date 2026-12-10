/**
 * The scoreboard (`/scoreboard`, 1280 x 720): the same sealed cases on each build, with a plain dash where nothing was measured.
 * Written by reading the finished code (`web/src/ui/Scoreboard.tsx`, `eval/core/board.ts`, `cells.ts`, `words.ts`) and not run.
 *
 * The page is built from the result files in `eval/results/*.json` and from `eval/seal.json`, which the page reads when it is built.
 * The test reads the same files from the disk and holds the page to them: a cell that holds a figure belongs to a build that has a
 * result file with cases in it, a build with none shows "not measured yet" and no figure (never 0), the sealed date and the hash are
 * those of the seal file (and absent when there is none), and the model named under the table is one the files hold. Nothing here
 * is typed that a file can give.
 *
 * The page is a drawing sheet (`expectShell`): its one heading is the visible `h1.sb-lead`, "Same sealed cases, three builds.", with the
 * line under it that says what the pictures are; the small date under a build's name is `.sb-q`; the hash is shown whole. All are pinned as the code has them.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { FRAME } from './env';
import { chooseLang, expectShell, type Lang } from './helpers';
import { S, W } from './pins/unit';
import { sidewaysOverflow } from './probes';
import { SEL } from './selectors';
import { like, said, type Pin } from './words';

test.use({ viewport: FRAME });

const LANGS: readonly Lang[] = ['en', 'hi'];
const DEVANAGARI_DIGIT = /[०-९]/;

/** What a result file holds that the page shows: which build it is, when that build was committed, and its cases. */
interface ResultOnDisk {
  name: string;
  build: { id: string; committedAt?: string };
  cases: unknown[];
}

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The result files of `eval/results`, and all their text. A folder with no `.json` file is a board with nothing measured. */
async function resultFiles(): Promise<{ files: ResultOnDisk[]; text: string }> {
  const dir = path.resolve('eval/results');
  const names = (await readdir(dir)).filter((n) => n.endsWith('.json')).sort();
  const files: ResultOnDisk[] = [];
  let text = '';
  for (const name of names) {
    const raw = await readFile(path.join(dir, name), 'utf8');
    const parsed = JSON.parse(raw) as { build?: { id?: unknown; committedAt?: unknown }; cases?: unknown };
    if (typeof parsed.build?.id !== 'string' || !Array.isArray(parsed.cases)) throw new Error(`eval/results/${name} is not a result file: it names no build or holds no list of cases.`);
    files.push({ name, build: { id: parsed.build.id, ...(typeof parsed.build.committedAt === 'string' ? { committedAt: parsed.build.committedAt } : {}) }, cases: parsed.cases });
    text += raw;
  }
  return { files, text };
}

/** The seal file, or undefined when the cases have not been sealed (no such file is an answer, not an error). */
async function sealFile(): Promise<{ sealedAt: string; manifestSha256: string } | undefined> {
  let raw: string;
  try {
    raw = await readFile(path.resolve('eval/seal.json'), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const parsed = JSON.parse(raw) as { sealedAt?: unknown; manifestSha256?: unknown };
  if (typeof parsed.sealedAt !== 'string' || typeof parsed.manifestSha256 !== 'string') throw new Error('eval/seal.json holds no sealing time or no hash.');
  return { sealedAt: parsed.sealedAt, manifestSha256: parsed.manifestSha256 };
}

/** The words of a pin as a pattern with one capture for `{name}`, the rest escaped. */
function capture(pin: Pin, lang: Lang, name: string): RegExp {
  const [before = '', after = ''] = pin[lang].split(`{${name}}`);
  return new RegExp(`^${escapeRe(before)}(.+?)${escapeRe(after)}$`);
}

for (const lang of LANGS) {
  test(`the scoreboard shows what was measured and a plain dash where nothing was (${lang})`, async ({ page }) => {
    const { files, text: fileText } = await resultFiles();
    const seal = await sealFile();

    await chooseLang(page, lang);
    await page.goto('/scoreboard');
    await expect(page.locator(S.boardLead)).toBeVisible();
    await expectShell(page, lang);

    // The title, and under it what the pictures are.
    await expect(page.locator(S.boardLead)).toHaveText(said(W.boardTitle, lang));
    await expect(page, 'the tab is named after the page').toHaveTitle(new RegExp(`^${escapeRe(said(W.boardTitle, lang).replace(/[.।]$/, ''))}, `));
    await expect(page.locator(S.boardRest)).toHaveText(like(W.boardRest, lang));

    // The table: one column for the measure, one for each build, one row for each measure.
    await expect(page.locator(S.boardTable)).toBeVisible();
    await expect(page.getByRole('columnheader', { name: said(W.measure, lang), exact: true })).toBeVisible();
    const builds = await page.locator(S.boardBuild).evaluateAll((els) => els.map((el) => el.getAttribute('data-build') ?? ''));
    expect(builds.length, 'one column for each build').toBe(3);
    expect(new Set(builds).size, 'three different builds').toBe(3);
    expect(builds.every((b) => b !== ''), 'every build column names its build').toBe(true);
    // The table of measurement.md section 4: eleven rows.
    await expect(page.locator(S.boardRow)).toHaveCount(11);
    await expect(page.locator(S.boardCell)).toHaveCount(11 * builds.length);
    await expect(page.getByRole('rowheader', { name: said(W.rowStillsCannot, lang, { cannot: said(W.cannotPlace, lang) }), exact: true })).toBeVisible();

    // Every cell is one of the kinds the board has, and a cell with a figure belongs to a build that has a result file with cases in it.
    const withCases = new Set(files.filter((f) => f.cases.length > 0).map((f) => f.build.id));
    const cells = await page.locator(S.boardCell).evaluateAll((els, dash) =>
      els.map((el) => ({ build: el.getAttribute('data-build') ?? '', kind: el.getAttribute('data-cell') ?? '', text: (el.textContent ?? '').trim(), dash: el.querySelector(dash) !== null })),
      S.boardDash,
    );
    const KINDS = ['not_measured', 'could_not_be_asked', 'not_planned', 'count', 'distance', 'others', 'time', 'plates'];
    for (const cell of cells) {
      expect(KINDS, `the kind of a cell of ${cell.build}`).toContain(cell.kind);
      expect(builds, 'a cell sits in one of the build columns').toContain(cell.build);
      if (cell.kind === 'not_measured') {
        // A plain dash and the words: never a figure, never 0.
        expect(cell.dash, `${cell.build}: the dash`).toBe(true);
        expect(cell.text.replace(/^—\s*/, ''), `${cell.build}: the words`).toBe(said(W.notMeasured, lang));
        expect(cell.text, `${cell.build}: no figure in a cell that was not measured`).not.toMatch(/\d/);
      } else if (cell.kind === 'could_not_be_asked') {
        expect(cell.text).toBe(said(W.couldNotBeAsked, lang));
        expect(cell.text).not.toMatch(/\d/);
      } else if (cell.kind === 'not_planned') {
        expect(cell.text).toBe(said(W.notRun, lang));
        expect(cell.text).not.toMatch(/\d/);
      } else {
        expect(withCases.has(cell.build), `${cell.build} shows a figure (${cell.kind}) but no result file of that build holds cases`).toBe(true);
        expect(cell.text, `${cell.build}: a figure cell says something`).not.toBe('');
      }
    }

    // A build is dated only when a result file of it says when it was committed.
    for (const build of builds) {
      const stamped = files.some((f) => f.build.id === build && f.build.committedAt !== undefined);
      await expect(page.locator(S.boardBuild).filter({ hasText: build }).locator(S.small), `the date under ${build}`).toHaveCount(stamped ? 1 : 0);
    }

    // The sealed date and the hash stand under the table: the seal file's, and nothing when there is no seal file.
    if (seal) {
      await expect(page.locator(S.seal)).toBeVisible();
      await expect(page.locator(S.sealPart)).toHaveCount(2);
      await expect(page.locator(S.sealPart).nth(0)).toHaveText(like(W.sealed, lang));
      await expect(page.locator(S.sealPart).nth(1)).toHaveText(said(W.hash, lang, { hash: seal.manifestSha256 }));
    } else {
      await expect(page.locator(S.seal), 'no seal file, no sealed date and no hash').toHaveCount(0);
      await expect(page.locator(SEL.main)).not.toContainText('SHA-256');
    }

    // The model named under the table is whatever the result files hold; with no files none is named.
    const lines = await page.locator(S.underLine).allInnerTexts();
    const modelLines = lines.map((l) => capture(W.boardModel, lang, 'model').exec(l.trim())).filter((m): m is RegExpExecArray => m !== null);
    if (fileText === '') {
      expect(modelLines, 'no result file, so no model is named').toHaveLength(0);
    }
    for (const found of modelLines) {
      for (const model of (found[1] as string).split(', ')) expect(fileText, `the model ${model} is in a result file`).toContain(model);
    }

    // What always stands under the table.
    await expect(page.getByText(said(W.structurePublic, lang), { exact: true })).toBeVisible();
    await expect(page.getByText(said(W.loose, lang), { exact: true })).toBeVisible();

    // Latin digits only, and the page fits the frame.
    expect(await page.locator(SEL.main).innerText()).not.toMatch(DEVANAGARI_DIGIT);
    expect(await sidewaysOverflow(page), 'nothing runs past the side of the frame').toEqual([]);
    const size = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
    expect(size.w, 'no sideways scroll').toBeLessThanOrEqual(FRAME.width);
    expect(size.h, 'the page fits the frame').toBeLessThanOrEqual(FRAME.height);
  });
}
