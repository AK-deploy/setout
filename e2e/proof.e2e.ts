import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DEMO, PROOF_DIR } from './env';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, chooseLang, openCheck, titleBlock, type Lang } from './helpers';
import { S as PROOF, W as PR } from './pins/proof';
import { W as PJ } from './pins/project';
import { NOT_BUILT, NOT_REACHED, PRINTED, SCREENS, type Screen } from './screens';
import { numberOf, seedPhotoCheck, tally } from './seed';
import { SEL } from './selectors';
import { said, W } from './words';

/**
 * The proof screenshots, for a person to look at and not committed (`PROOF_DIR` is under `test-results/`, which git ignores).
 *
 *  - One screenshot of every entry of `SCREENS` without `needs`, in English and in Hindi, at the two sizes of the redesign's
 *    pictures: 360 x 800 (a phone: touch, a mobile viewport) and 1280 x 720 (a laptop window). One markup serves both, so the one
 *    list is walked twice; an entry with `wideToo: false` is a state that exists on a phone only and is shot once. The files are
 *    `<name>-<lang>-phone.png` and `<name>-<lang>-wide.png`, laid beside the redesign's pictures by the refs of the entry in the index.
 *    A shot is taken after the page's motion has ended: the sheet has its `go` class and `document.getAnimations()` holds no
 *    animation that is running and finite. The wait's string runs on real time (class `lf`) and is left out of that, so the wait
 *    is shot with its string under way. Axe is not run here: a11y.e2e.ts runs it on the same entries.
 *  - The printed QR sheets and the printed check as A4 PDFs, in the laptop project (`sheet-a4-<lang>.pdf`, `check-a4-<lang>.pdf`).
 *  - `index.json`: one line for every reference page of the three lists and the two printed pages, saying what was written, or
 *    why not, and what stands behind it, so a person looking at a screenshot knows how it was made.
 *
 * Nothing here is a model's result: every answer on a screen made from a seeded check is the composed answer of `e2e/fixtures`,
 * and the model line of that screen reads `e2e-fixture`. Written by reading the finished code and not run.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
const LANG_NAME: Record<Lang, string> = { en: 'English', hi: 'Hindi' };
/** The two sizes of the redesign's pictures. */
const SIZE = { phone: { width: 360, height: 800 }, wide: { width: 1280, height: 720 } } as const;
type Frame = keyof typeof SIZE;
const FRAMES: readonly Frame[] = ['phone', 'wide'];

/** The phone is emulated as a phone (touch, a mobile viewport); a laptop window is not. */
const frameOptions = (frame: Frame) => ({ viewport: SIZE[frame], isMobile: frame === 'phone', hasTouch: frame === 'phone' });

/** A page taller than a screenshot may be (Chromium stops near 16,000 px and fails the capture) is written in parts of this many pixels. */
const PART = 6000;
/** The entries whose state is a request still on its way: the network is never quiet there. */
const HELD = new Set(['wait']);

type Made = 'seeded answers (e2e-fixture)' | 'no model' | 'reading served by the test' | 'records of the sample job';
interface IndexLine {
  ref: string;
  state: 'shot' | 'pdf' | 'not built' | 'not reached';
  /** The files written for the page: both languages, and for a screenshot both sizes where the entry has both. */
  files?: string[];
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

/** The frames an entry is shot at: a phone-only state once, every other twice. */
const framesOf = (screen: Screen): readonly Frame[] => (screen.wideToo === false ? ['phone'] : FRAMES);
const pngName = (screen: Screen, lang: Lang, frame: Frame): string => `${screen.name}-${lang}-${frame}.png`;

/**
 * The page's motion has ended: the sheet has taken its `go` class (it does not under the first-landing block, which holds every
 * motion back), and no animation that is running has an end. The wait's string, which runs on real time, is left out.
 */
async function motionEnded(page: Page): Promise<void> {
  if ((await page.locator(SEL.langBlock).count()) === 0) await expect(page.locator(PROOF.go), 'the sheet has started its motion').toHaveCount(1, { timeout: 10_000 });
  await page.waitForFunction(
    (lf) =>
      !document.getAnimations().some((a) => {
        if (a.playState !== 'running') return false;
        const end = a.effect?.getComputedTiming().endTime;
        if (typeof end !== 'number' || !Number.isFinite(end)) return false;
        const target = a.effect instanceof KeyframeEffect ? a.effect.target : null;
        return !(target !== null && target.closest(lf as string) !== null);
      }),
    PROOF.lf,
    { timeout: 15_000 },
  );
}

/**
 * The whole page. A page taller than a screenshot may be is written in parts of 6,000 px, `-p1`, `-p2`, in reading order.
 * The 3D scenes finish a frame after the network is quiet, so there is a pause.
 */
async function shoot(page: Page, base: string, width: number, held: boolean): Promise<void> {
  // a held request keeps the network busy by design: the wait is on the screen because the answer has not come
  if (!held) await page.waitForLoadState('networkidle');
  await motionEnded(page);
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

for (const lang of LANGS) {
  test(`proof screenshots at 360 by 800 and at 1280 by 720, ${LANG_NAME[lang]}`, async ({ browser, baseURL }) => {
    // some entries seed a check, make a request and wait for the page that follows; there are dozens of them, at two sizes
    test.setTimeout(2_400_000);
    await mkdir(PROOF_DIR, { recursive: true });
    const failed: string[] = [];
    for (const frame of FRAMES) {
      for (const screen of SCREENS.filter((s) => s.needs === undefined && framesOf(s).includes(frame))) {
        // a context of its own for each state: the storage, the routes and the session of one state must not reach the next
        const context = await browser.newContext({ ...(baseURL ? { baseURL } : {}), ...frameOptions(frame) });
        try {
          const page = await context.newPage();
          await screen.open(page, lang);
          // the file is named for the entry, the language and the size: `<name>-<lang>-<phone|wide>.png`
          await shoot(page, pngName(screen, lang, frame).replace(/\.png$/, ''), SIZE[frame].width, HELD.has(screen.name));
        } catch (err) {
          failed.push(`${screen.name} (${frame}): ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
        } finally {
          await context.close();
        }
      }
    }
    expect(failed, `the screens that could not be opened (${lang})`).toEqual([]);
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
    // a press on a print key only asks the browser to print; the PDF below is made by the test
    await page.addInitScript(() => {
      window.print = () => undefined;
    });
    await chooseLang(page, lang);

    // The printed sheets: the QR sheets page, its one key "Print", then the printer's view of the page, which gets every sheet and nothing of the screen
    await page.goto(`/sheets/${PROJECT}`);
    await expect(act(titleBlock(page), PJ.print, lang)).toBeVisible();
    await act(titleBlock(page), PJ.print, lang).click();
    await page.emulateMedia({ media: 'print' });
    const sheets = await page.locator(PROOF.sheets).evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== 'none').map((el) => (el as HTMLElement).dataset.sheet));
    expect(sheets, 'the printer gets every sheet of the project, in order').toEqual([...DEMO.sheets]);
    // the bar that proves the print's size is lettered with its length
    await expect(page.locator(PROOF.sheetBarFigure).first()).toHaveText(said(PJ.barLetter, lang, { n: 100 }));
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

    // the count, and the line under it
    await expect(record.locator(PROOF.count)).toHaveText(said(W.need, lang, { n: need.length, total }));
    await expect(record.locator(PROOF.rest).first()).toHaveText(said(PR.rest, lang, { n: same }));

    // how the outlines were placed stands as a row of the facts under the title, as an uploaded photograph says it: the stored check's own figures
    const view = run.view;
    if (view === undefined || typeof view.outlineErrorCm !== 'number') throw new Error(`The seeded check ${run.id} stores no outline error, so the record has no placement to hold.`);
    const terms = (await record.locator(PROOF.factTerms).allInnerTexts()).map((t) => t.trim());
    const values = (await record.locator(PROOF.factValues).allInnerTexts()).map((t) => t.trim());
    expect(terms, 'the facts name the placement').toContain(said(PR.placementHead, lang));
    expect(values, "the placement is the stored check's own error and distance").toContain(said(PR.placement, lang, { cm: Math.round(view.outlineErrorCm), m: Math.round(view.atM) }));

    // the picture, with a ring and a plate for every finding that needs a person
    const photo = record.locator(PROOF.photo).first();
    await expect.poll(() => photo.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
    const plates = await record.locator(PROOF.ringPlate).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))).sort((a, b) => a - b));
    expect(plates, 'a ringed plate for every finding that needs a person').toEqual([...need].sort((a, b) => a - b));

    // the findings as a table, with the decision column, and what a person decided in it
    await expect(record.locator(PROOF.table)).toBeVisible();
    await expect(record.locator(PROOF.headCells).last()).toHaveText(said(PR.decidedHead, lang));
    const rows = record.locator(PROOF.rows);
    await expect(rows).toHaveCount(need.length);
    for (const number of need) {
      const row = rows.filter({ has: page.locator(PROOF.plate, { hasText: new RegExp(`^\\s*${number}\\s*$`) }) });
      // the plate tells the two outcomes apart by its edge, solid red or broken red, and not by colour alone
      const cannot = run.findings.find((f) => f.n === number)?.status === 'cannot_judge';
      await expect(row.locator(cannot ? PROOF.plateCj : PROOF.plateNb), `the plate of finding ${number}`).toHaveCount(1);
      const decided = row.locator(PROOF.decidedCell);
      if (number === n) await expect(decided, 'column B3 is confirmed, with the time').toHaveText(new RegExp(`^${said(PR.confirmed, lang)}, \\d{2}:\\d{2}$`));
      else await expect(decided, `finding ${number} is not decided`).toHaveText(said(PR.undecided, lang));
    }

    // the two hashes, each shortened to its first and last twelve characters
    const hashTerms = record.locator(PROOF.hashTerms);
    const hashValues = record.locator(PROOF.hashValues);
    await expect(hashTerms).toHaveText([said(PR.hashPhoto, lang), said(PR.hashDesign, lang)]);
    const short = (hash: string): string => (hash.length <= 24 ? hash : `${hash.slice(0, 12)}…${hash.slice(-12)}`);
    await expect(hashValues).toHaveText([short(run.hashes.photo), short(run.hashes.design)]);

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

/** Whether a screenshot was written: whole, or in parts when the page was taller than a screenshot may be (`-p1` is the first). */
async function shotThere(file: string): Promise<boolean> {
  return (await there(file)) || (await there(file.replace(/\.png$/, '-p1.png')));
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
      const others = holders.slice(1).map((s) => s.name);
      const files = LANGS.flatMap((lang) => framesOf(screen).map((frame) => pngName(screen, lang, frame)));
      const notes: string[] = [];
      if (i > 0) notes.push(`the same state as ${screen.refs[0]}: one screenshot serves both`);
      if (others.length > 0) notes.push(`the page holds several states; the others are written as ${others.map((name) => `${name}-<lang>-<phone|wide>.png`).join(', ')}`);

      if (screen.needs === 'camera') {
        // the live project writes the camera's proof shots (live.e2e.ts, the only proof that needs the camera) under names of its own
        lines.push({ ref, state: 'not reached', reason: 'needs a camera: only the live project opens it (live.e2e.ts); run that project to write it' });
        continue;
      }
      const missing: string[] = [];
      for (const file of files) if (!(await shotThere(file))) missing.push(file);
      if (missing.length > 0) {
        lines.push({ ref, state: 'not reached', reason: `the screenshot was not written: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} missing from ${PROOF_DIR}; the test "proof screenshots at 360 by 800 and at 1280 by 720" says why` });
        continue;
      }
      lines.push({ ref, state: 'shot', files, ...(notes.length > 0 ? { reason: notes.join('; ') } : {}), made: madeOf(screen.name) });
    }
  }

  for (const [ref, reason] of Object.entries(NOT_BUILT)) lines.push({ ref, state: 'not built', reason });
  for (const [ref, reason] of Object.entries(NOT_REACHED)) lines.push({ ref, state: 'not reached', reason });

  // the two printed pages are PDFs of the test above
  const pdfs: Record<string, { made: Made }> = { 'sheet-a4': { made: 'no model' }, 'check-a4': { made: 'seeded answers (e2e-fixture)' } };
  for (const ref of PRINTED) {
    const made = pdfs[ref]?.made;
    if (made === undefined) throw new Error(`proof.e2e.ts does not know how the printed page ${ref} is made.`);
    const files = LANGS.map((lang) => `${ref}-${lang}.pdf`);
    const missing: string[] = [];
    for (const file of files) if (!(await there(file))) missing.push(file);
    lines.push(
      missing.length === 0
        ? { ref, state: 'pdf', files, made }
        : { ref, state: 'not reached', reason: `the PDF was not written: ${missing.join(', ')} missing from ${PROOF_DIR}; the test "the printed sheet and the printed check" says why` },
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
    for (const file of line.files ?? []) {
      expect(line.state === 'pdf' ? await there(file) : await shotThere(file), `${line.ref}: ${file} is in the proof folder`).toBe(true);
    }
  }
});
