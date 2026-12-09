import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { chooseLang, openCheck, type Lang } from './helpers';
import { S } from './pins/focus';
import { S as R, W as RW } from './pins/result';
import { seedPhotoCheck, tally } from './seed';
import { HARD } from './fixtures/hard';
import { SEL } from './selectors';
import { OUTCOME, said } from './words';

/**
 * Nothing is said by colour alone. Written by reading the finished code (`web/src/ui/kit/Plate.tsx`, `web/src/styles/system.css`,
 * `web/src/ui/result/`) and not run.
 *
 * An outcome is a word, with no glyph and no status colour, so there is no glyph to compare. What colour could still carry is the
 * number plate: the red plate of a number that needs a person, the dashed white "Cannot judge" plate, and the plain ink numeral
 * of a number that needs no one. With colour taken away from the page they must still be three different shapes, and the six
 * outcome words must still be six different words, each on the screen of the hard case where its outcome is.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
/** Two plates differ when at least this share of their pixels is ink in one and ground in the other. */
const MIN_DIFFERENT = 0.12;
/** Both plates are scaled to this box (a plate is 36 x 30 pixels at least, drawn at two device pixels to the pixel). */
const BOX = { width: 72, height: 60 } as const;
/** The same numeral on every plate, so that the numeral cannot be what tells them apart. */
const NUMERAL = '8';

test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true });

/** The hard case's result, opened in `lang`. */
async function openHard(page: Page, lang: Lang) {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, HARD);
  await openCheck(page, seeded.run.id);
  await expect(page.locator(SEL.answer)).toBeVisible();
  return seeded.run;
}

/**
 * A greyscale bitmap of the box reduced to ink and ground. The ink is the dark side: the plates' own polarity is what tells the
 * red plate (white numeral on a dark fill) from the plain numeral (dark numeral on white), so the two sides are not swapped.
 */
async function inkMask(png: Buffer) {
  const { data, info } = await sharp(png).greyscale().resize({ ...BOX, fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let lo = 255;
  let hi = 0;
  for (const v of data) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const mid = (lo + hi) / 2;
  return { bits: Array.from(data, (v) => v < mid), w: info.width, h: info.height, range: hi - lo };
}

/** A plate looked at as it stands on the page: scrolled to, in view, shown with the shared numeral. */
async function plateShot(plate: Locator): Promise<Buffer> {
  await plate.scrollIntoViewIfNeeded();
  await expect(plate).toBeVisible();
  return plate.screenshot();
}

for (const lang of LANGS) {
  test(`the three plates differ without colour (${lang})`, async ({ page }) => {
    await openHard(page, lang);
    const red = page.locator(S.redRowPlate).first();
    const cannot = page.locator(S.cannotRowPlate).first();
    await expect(red, 'the hard case has a red plate in its list').toBeVisible();
    await expect(cannot, 'the hard case has a dashed "Cannot judge" plate in its list').toBeVisible();

    // The plain numeral is drawn by no production page of the hard case (see e2e/pins/focus.ts): the page gets one with the product's
    // own class, so that the product's own CSS draws it, in the list of the page, on paper.
    await page.locator(SEL.group).first().evaluate((heading, klass) => {
      const plain = document.createElement('span');
      plain.className = klass;
      plain.style.margin = '12px';
      heading.parentElement?.insertBefore(plain, heading);
    }, S.plainClass);
    const plain = page.locator(SEL.platePlain).first();
    await expect(plain, 'a plain numeral is on the page').toBeVisible();

    // The same numeral on all three, then colour taken away.
    for (const plate of [red, cannot, plain]) await plate.evaluate((el, text) => (el.textContent = text), NUMERAL);
    await page.addStyleTag({ content: 'html { filter: grayscale(1) !important; }' });

    const masks = {
      red: await inkMask(await plateShot(red)),
      cannot: await inkMask(await plateShot(cannot)),
      plain: await inkMask(await plateShot(plain)),
    };
    for (const [kind, mask] of Object.entries(masks)) expect(mask.range, `the ${kind} plate has ink that differs from its ground`).toBeGreaterThan(60);

    const kinds = ['red', 'cannot', 'plain'] as const;
    const worst: string[] = [];
    for (let i = 0; i < kinds.length; i++) {
      for (let j = i + 1; j < kinds.length; j++) {
        const a = masks[kinds[i]!];
        const b = masks[kinds[j]!];
        expect([a.w, a.h]).toEqual([b.w, b.h]);
        let diff = 0;
        for (let p = 0; p < a.bits.length; p++) if (a.bits[p] !== b.bits[p]) diff++;
        const share = diff / a.bits.length;
        worst.push(`${kinds[i]} vs ${kinds[j]}: ${(share * 100).toFixed(1)}%`);
        expect(share, `the ${kinds[i]} and ${kinds[j]} plates look alike in greyscale (${worst.at(-1)})`).toBeGreaterThanOrEqual(MIN_DIFFERENT);
      }
    }
    test.info().annotations.push({ type: 'plate difference', description: worst.join('; ') });
    await page.screenshot({ path: test.info().outputPath(`greyscale-${lang}.png`), fullPage: false });
  });

  test(`each outcome is its own word (${lang})`, async ({ page }) => {
    // The six words are six different strings, in this language and as a set.
    const words = Object.values(OUTCOME).map((pin) => said(pin, lang));
    expect(words).toHaveLength(6);
    expect(new Set(words).size, 'six different outcome words').toBe(6);

    // The hard case holds five of them as outcomes. Four are the headings of the groups of the list; the fifth is said by the
    // line that counts what was not assessed, with its own plural in Hindi (`{n} जाँचे नहीं गए।`), so that line is the one asserted.
    const run = await openHard(page, lang);
    const headings = page.locator(SEL.group);
    for (const status of ['missing', 'shifted', 'different', 'cannot_judge'] as const) {
      await expect(headings.filter({ hasText: said(OUTCOME[status], lang) }), `"${said(OUTCOME[status], lang)}" heads a group of the list`).toHaveCount(1);
    }
    const { notAssessed } = tally(run);
    expect(notAssessed, 'the hard case leaves some elements not assessed').toBeGreaterThan(0);
    await expect(page.locator(R.lineText)).toHaveText(said(RW.notAssessedStop, lang, { n: notAssessed }));
    if (lang === 'en') await expect(page.locator(R.lineText)).toContainText(said(OUTCOME.not_assessed, lang).toLowerCase());

    // Each outcome of the list is on its rows as its word too.
    const rows = page.locator(SEL.row);
    const numbers = await rows.evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
    expect(numbers.length, 'the list has a row for each that needs a person').toBeGreaterThan(0);
    for (const [i, n] of numbers.entries()) {
      const finding = run.findings.find((f) => f.n === n)!;
      await expect(rows.nth(i).locator(SEL.rowOut)).toContainText(said(OUTCOME[finding.status], lang));
    }
  });
}
