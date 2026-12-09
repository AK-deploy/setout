import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DEMO, PROOF_DIR } from './env';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, chooseLang, openCheck, type Lang } from './helpers';
import { S as PROOF, W as PR } from './pins/proof';
import { W as PJ } from './pins/project';
import { NOT_BUILT, NOT_REACHED, PRINTED, SCREENS, type Screen } from './screens';
import { numberOf, seedPhotoCheck, tally } from './seed';
import { SEL } from './selectors';
import { said, W } from './words';

/**
 * The proof screenshots, for a person to look at and not committed (`PROOF_DIR` is under `test-results/`, which git ignores).
 *
 *  - One screenshot per entry of `SCREENS` without `needs`, in English and in Hindi, at the size of its reference (360 x 800 for a
 *    phone screen, 1280 x 720 for a wide one), named after its first reference page so that the file can be laid beside
 *    `W/final/ui/shots/<ref>.png`: `<ref>-<lang>.png`. An entry with several references is written once, under its first. Where
 *    two entries share a first reference (the four states of `states-phone`, the two of `settings-phone`) the first keeps the
 *    plain name and the later ones are written as `<ref>-<entry>-<lang>.png`, so no state overwrites another. Axe is not run
 *    here: a11y.e2e.ts runs it on the same entries.
 *  - The printed sheet and the printed check as A4 PDFs, in the laptop project (`sheet-a4-<lang>.pdf`, `check-a4-<lang>.pdf`).
 *  - `index.json`: one line for every reference page of the three lists and the two printed pages, saying what was written, or
 *    why not, and what stands behind it, so a person looking at a screenshot knows how it was made.
 *
 * Nothing here is a model's result: every answer on a screen made from a seeded check is the composed answer of `e2e/fixtures`,
 * and the model line of that screen reads `e2e-fixture`. Written by reading the finished code and not run.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
const LANG_NAME: Record<Lang, string> = { en: 'English', hi: 'Hindi' };
/** The size of the reference page: `W/final/ui/shots/<ref>.png`. */
const SIZE = { phone: { width: 360, height: 800 }, wide: { width: 1280, height: 720 } } as const;

/** A page taller than a screenshot may be (Chromium stops near 16,000 px and fails the capture) is written in parts of this many pixels. */
const PART = 6000;
/** The entries whose state is a request still on its way: the network is never quiet there. */
const HELD = new Set(['wait']);

type Made = 'seeded answers (e2e-fixture)' | 'no model' | 'reading served by the test' | 'records of the sample job';
interface IndexLine {
  ref: string;
  state: 'shot' | 'pdf' | 'not built' | 'not reached';
  /** The English file, and the Hindi one. */
  file?: string;
  fileHi?: string;
  reason?: string;
  made?: Made;
}

// What stands behind each entry. An entry not named here was made with no model connected and no answer of any kind.
const SEEDED: readonly string[] = [
  'settings-confirm',
  'result-site',
  'result',
  'result-hard',
  'result-none',
  'finding',
  'finding-cannot',
  'finding-decided',
  'finding-pass',
  'issue',
  'issue-hindi',
  'sent',
  'report',
  'checks',
  'unit-right',
  'unit-elsewhere',
  'unit-no-order',
  'unit-cannot-read',
  'result-wide',
  'result-site-wide',
  'record-wide',
  'checks-wide',
  'unit-room',
];
const READ: readonly string[] = ['reader', 'reader-clean'];
const RECORDS: readonly string[] = ['unit-start', 'records'];
function madeOf(name: string): Made {
  if (SEEDED.includes(name)) return 'seeded answers (e2e-fixture)';
  if (READ.includes(name)) return 'reading served by the test';
  if (RECORDS.includes(name)) return 'records of the sample job';
  return 'no model';
}

/** The base of an entry's file names: its first reference, or its own name; a first reference held by an earlier entry is joined with the entry's name. */
const BASE = new Map<string, string>();
{
  const taken = new Set<string>();
  for (const screen of SCREENS) {
    const first = screen.refs[0];
    const base = first === undefined ? screen.name : taken.has(first) ? `${first}-${screen.name}` : first;
    if (first !== undefined) taken.add(first);
    BASE.set(screen.name, base);
  }
}
const baseOf = (screen: Screen): string => BASE.get(screen.name) ?? screen.name;
const pngName = (screen: Screen, lang: Lang): string => `${baseOf(screen)}-${lang}.png`;

/**
 * The whole page. A page taller than a screenshot may be is written in parts of 6,000 px, `-p1`, `-p2`, in reading order.
 * The 3D scenes finish a frame after the network is quiet, so there is a pause.
 */
async function shoot(page: Page, base: string, width: number, held: boolean): Promise<void> {
  // a held request keeps the network busy by design: the wait is on the screen because the answer has not come
  if (!held) await page.waitForLoadState('networkidle');
  await page.waitForTimeout(600);
  const total = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
  const file = path.join(PROOF_DIR, base);
  if (total <= PART + 1000) {
    await page.screenshot({ path: `${file}.png`, fullPage: true });
    return;
  }
  for (let y = 0, n = 1; y < total; y += PART, n++) {
    await page.screenshot({ path: `${file}-p${n}.png`, fullPage: true, clip: { x: 0, y, width, height: Math.min(PART, total - y) } });
  }
}

for (const frame of ['phone', 'wide'] as const) {
  test.describe(`${frame} proof screenshots`, () => {
    test.use({ viewport: SIZE[frame], hasTouch: frame === 'phone' });

    for (const lang of LANGS) {
      test(`proof screenshots, ${frame}, ${LANG_NAME[lang]}`, async ({ context }) => {
        // some entries seed a check, make a request and wait for the page that follows; there are dozens of them
        test.setTimeout(1_200_000);
        await mkdir(PROOF_DIR, { recursive: true });
        const failed: string[] = [];
        for (const screen of SCREENS.filter((s) => s.frame === frame && s.needs === undefined)) {
          // a page of its own for each state: the routes and the session of one state must not reach the next
          const page = await context.newPage();
          try {
            await screen.open(page, lang);
            // the shot is the reference's size and the file is named after its first reference: `<ref>-<lang>.png`
            await shoot(page, `${baseOf(screen)}-${lang}`, SIZE[frame].width, HELD.has(screen.name));
          } catch (err) {
            failed.push(`${screen.name}: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
          } finally {
            await page.close();
          }
        }
        expect(failed, `the screens that could not be opened (${frame}, ${lang})`).toEqual([]);
      });
    }
  });
}

// The two printed pages

const PROJECT = DEMO.project;
const B3 = REVIEW_ORDER[3];

/** The end of a decision's address: POST stores one, as a person's press on "Confirm" does. */
async function confirm(page: Page, session: string, runId: string, n: number): Promise<void> {
  const res = await page.request.post(`/api/checks/${runId}/findings/${n}/decision`, { headers: { 'x-session': session }, data: { verdict: 'confirmed' } });
  expect(res.status(), `the confirmation of finding ${n}`).toBe(200);
}

/** The PDF is written and holds something. */
async function written(file: string): Promise<void> {
  expect((await stat(file)).size, `${path.basename(file)} is not empty`).toBeGreaterThan(0);
}

for (const lang of LANGS) {
  test(`the printed sheet and the printed check (${lang})`, async ({ page }) => {
    test.setTimeout(120_000);
    await mkdir(PROOF_DIR, { recursive: true });
    // a press on a print button only marks which sheets the printer is to get; the PDF below is made by the test
    await page.addInitScript(() => {
      window.print = () => undefined;
    });
    await chooseLang(page, lang);

    // The printed sheet: sheet P1 chosen, "Print this one", then the printer's view of the page
    await page.goto(`/sheets/${PROJECT}?s=${DEMO.sheets[0]}`);
    await expect(act(page, PJ.printOne, lang)).toBeVisible();
    await act(page, PJ.printOne, lang).click();
    await page.emulateMedia({ media: 'print' });
    const sheets = await page.locator(PROOF.sheets).evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== 'none').map((el) => (el as HTMLElement).dataset.sheet));
    expect(sheets, 'the printer gets sheet P1 alone').toEqual([DEMO.sheets[0]]);
    const sheetFile = path.join(PROOF_DIR, `sheet-a4-${lang}.pdf`);
    await page.pdf({ path: sheetFile, format: 'A4', printBackground: true });
    await written(sheetFile);
    await page.emulateMedia({ media: 'screen' });

    // The printed check: the seeded check with column B3 confirmed
    const seeded = await seedPhotoCheck(page, MEASURED);
    const { run } = seeded;
    const n = numberOf(run, B3);
    await confirm(page, seeded.session, run.id, n);
    await page.emulateMedia({ media: 'print' });
    await openCheck(page, run.id);
    const { need, same, total } = tally(run);

    const record = page.locator(PROOF.record);
    await expect(page.locator(PROOF.printScreen), 'the printer gets nothing of the screen').toBeHidden();
    await expect(record).toBeVisible();

    // the sheet's own heading, and the name printed: the page's title ends with it
    await expect(record.locator(PROOF.heading)).toHaveText(said(PR.recordTitle, lang));
    await expect(page, 'the name printed with the page').toHaveTitle(new RegExp(said(W.name, lang)));

    // the count, as the repaired check says it
    await expect(record.locator(PROOF.count)).toHaveText(said(W.need, lang, { n: need.length, total }));
    await expect(record.locator(PROOF.rest).first()).toHaveText(said(W.restRepaired, lang, { n: same }));

    // the picture, with a ring and a plate for every finding that needs a person
    const picture = record.locator(PROOF.picture).getByRole('img').first();
    await expect.poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
    const plates = await record.locator(SEL.ringPlate).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))).sort((a, b) => a - b));
    expect(plates, 'a ringed plate for every finding that needs a person').toEqual([...need].sort((a, b) => a - b));

    // the limit lines under the picture
    const limits = await record.locator(SEL.limits).allInnerTexts();
    expect(limits, 'the visual-check limit is on the paper').toContain(said(W.limitVisual, lang));
    expect(limits, 'what the structure check looks at is on the paper').toContain(said(PR.limitRepaired, lang));

    // the findings as a table, with the decision column, and what a person decided in it
    await expect(record.locator(PROOF.table)).toBeVisible();
    await expect(record.locator(PROOF.headCells).last()).toHaveText(said(PR.decidedHead, lang));
    const rows = record.locator(PROOF.rows);
    await expect(rows).toHaveCount(need.length);
    for (const number of need) {
      const row = rows.filter({ has: page.locator(SEL.plate, { hasText: new RegExp(`^\\s*${number}\\s*$`) }) });
      const decided = row.locator(PROOF.decidedCell);
      if (number === n) await expect(decided, 'column B3 is confirmed, with the time').toHaveText(new RegExp(`^${said(PR.confirmed, lang)}, \\d{2}:\\d{2}$`));
      else await expect(decided, `finding ${number} is not decided`).toHaveText(said(PR.undecided, lang));
    }

    // the two hashes, each shortened to its first and last twelve characters
    const terms = record.locator(PROOF.hashTerms);
    const values = record.locator(PROOF.hashValues);
    await expect(terms).toHaveText([said(PR.hashPhoto, lang), said(PR.hashDesign, lang)]);
    const short = (hash: string): string => (hash.length <= 24 ? hash : `${hash.slice(0, 12)}…${hash.slice(-12)}`);
    await expect(values).toHaveText([short(run.hashes.photo), short(run.hashes.design)]);

    // the closing sentence: a record, not an approval
    await expect(record.locator(PROOF.closing)).toHaveText(said(PR.closing, lang));
    expect(await record.innerText(), 'the old name is not on the paper').not.toMatch(/Pramaan|प्रमाण/);

    const checkFile = path.join(PROOF_DIR, `check-a4-${lang}.pdf`);
    await page.pdf({ path: checkFile, format: 'A4', printBackground: true });
    await written(checkFile);
  });
}

// The index

/** Whether a file of the proof folder exists. */
async function there(file: string): Promise<boolean> {
  try {
    return (await stat(path.join(PROOF_DIR, file))).isFile();
  } catch {
    return false;
  }
}

test('the proof index names every reference screen', async () => {
  await mkdir(PROOF_DIR, { recursive: true });
  for (const name of [...SEEDED, ...READ, ...RECORDS]) {
    if (!SCREENS.some((s) => s.name === name)) throw new Error(`proof.e2e.ts says how "${name}" was made, but e2e/screens.ts has no such entry.`);
  }

  const lines: IndexLine[] = [];
  const seen = new Set<string>();
  for (const screen of SCREENS) {
    for (const [i, ref] of screen.refs.entries()) {
      // a page held by several entries is the line of the first; the others are named in its reason
      if (seen.has(ref)) continue;
      seen.add(ref);
      const holders = SCREENS.filter((s) => s.refs.includes(ref));
      const others = holders.slice(1).map((s) => baseOf(s));
      const file = pngName(screen, 'en');
      const fileHi = pngName(screen, 'hi');
      const notes: string[] = [];
      if (i > 0) notes.push(`the same state as ${screen.refs[0]}: one screenshot serves both`);
      if (others.length > 0) notes.push(`the page holds several states; the others are written as ${others.map((b) => `${b}-<lang>.png`).join(', ')}`);

      if (screen.needs === 'camera') {
        // the live project writes this one (live.e2e.ts, the only proof shot that needs the camera); this file only looks whether it is there
        const both = (await there(file)) && (await there(fileHi));
        lines.push(
          both
            ? { ref, state: 'shot', file, fileHi, reason: 'written by live.e2e.ts, which has the camera', made: madeOf(screen.name) }
            : { ref, state: 'not reached', reason: 'needs a camera: only the live project opens it (live.e2e.ts); run that project to write it' },
        );
        continue;
      }
      const both = (await there(file)) && (await there(fileHi));
      if (!both) {
        lines.push({ ref, state: 'not reached', reason: `the screenshot was not written: ${file} or ${fileHi} is missing from ${PROOF_DIR}; the test "proof screenshots, ${screen.frame}" says why` });
        continue;
      }
      lines.push({ ref, state: 'shot', file, fileHi, ...(notes.length > 0 ? { reason: notes.join('; ') } : {}), made: madeOf(screen.name) });
    }
  }

  for (const [ref, reason] of Object.entries(NOT_BUILT)) lines.push({ ref, state: 'not built', reason });
  for (const [ref, reason] of Object.entries(NOT_REACHED)) lines.push({ ref, state: 'not reached', reason });

  // the two printed pages are PDFs of the test above
  const pdfs: Record<string, { made: Made }> = { 'sheet-a4': { made: 'no model' }, 'check-a4': { made: 'seeded answers (e2e-fixture)' } };
  for (const ref of PRINTED) {
    const made = pdfs[ref]?.made;
    if (made === undefined) throw new Error(`proof.e2e.ts does not know how the printed page ${ref} is made.`);
    const file = `${ref}-en.pdf`;
    const fileHi = `${ref}-hi.pdf`;
    lines.push(
      (await there(file)) && (await there(fileHi))
        ? { ref, state: 'pdf', file, fileHi, made }
        : { ref, state: 'not reached', reason: `the PDF was not written: ${file} or ${fileHi} is missing from ${PROOF_DIR}; the test "the printed sheet and the printed check" says why` },
    );
  }

  await writeFile(path.join(PROOF_DIR, 'index.json'), `${JSON.stringify(lines, null, 2)}\n`);

  // one line for every reference page of the three lists and the two printed pages, and none twice
  const refs = lines.map((l) => l.ref);
  expect(new Set(refs).size, 'no page is named twice').toBe(refs.length);
  const wanted = new Set<string>([...SCREENS.flatMap((s) => [...s.refs]), ...Object.keys(NOT_BUILT), ...Object.keys(NOT_REACHED), ...PRINTED]);
  expect([...refs].sort(), 'the index names exactly the pages of the three lists and the two printed pages').toEqual([...wanted].sort());
  // and what it says was written is on disk
  const index = JSON.parse(await readFile(path.join(PROOF_DIR, 'index.json'), 'utf8')) as IndexLine[];
  for (const line of index) {
    if (line.state !== 'shot' && line.state !== 'pdf') continue;
    expect(line.file !== undefined && (await there(line.file)), `${line.ref}: ${line.file} is in the proof folder`).toBe(true);
    expect(line.fileHi !== undefined && (await there(line.fileHi)), `${line.ref}: ${line.fileHi} is in the proof folder`).toBe(true);
  }
});
