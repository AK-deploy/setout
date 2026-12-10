import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { chooseLang, openCheck, type Lang } from './helpers';
import { S as FIND } from './pins/finding';
import { S } from './pins/focus';
import { S as R } from './pins/result';
import { HARD } from './fixtures/hard';
import { seedPhotoCheck, tally } from './seed';
import { SEL } from './selectors';
import { OUTCOME, said, W } from './words';

/**
 * Nothing is said by colour alone. Written by reading the finished code (`web/src/ui/kit/Plate.tsx`, `web/src/styles/system.css`,
 * `web/src/ui/result/`) and not run.
 *
 * An outcome is a word, with no glyph and no status colour, so there is no glyph to compare. What colour could still carry is the
 * number plate: the solid red plate of a number that is not built (`plate--nb`), the plate with a broken red edge of a number that
 * cannot be judged (`plate--cj`), and the ink-edged plate of a number that was seen built (`plate--ok`). With colour taken away from
 * the page they must still be three different shapes, and the six outcome words must still be six different words, each on the
 * sheet of the hard case where its outcome is.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
/** Both plates are scaled to this box (a plate is 38 x 38 pixels at least, drawn at two device pixels to the pixel). */
const BOX = { width: 72, height: 60 } as const;
/** The same numeral on every plate, so that the numeral cannot be what tells them apart. */
const NUMERAL = '8';
/** The line along which the border is read: this many pixels of the scaled bitmap in from the box's edge (the border is about four pixels thick there). */
const BORDER = 1;
/** The inside of the box starts this many pixels in from its edge. */
const INSET = 8;

test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true });

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The hard case's result, opened in `lang`. */
async function openHard(page: Page, lang: Lang) {
  await chooseLang(page, lang);
  // the last frame of every motion is the one that is looked at
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const seeded = await seedPhotoCheck(page, HARD);
  await openCheck(page, seeded.run.id);
  await expect(page.locator(SEL.count).first()).toBeVisible();
  return seeded.run;
}

/**
 * A greyscale bitmap of the box reduced to ink and ground. The ink is the dark side: the plates' own polarity is what tells the
 * solid plate (a light numeral on a dark fill) from the two that are light with a dark numeral, so the two sides are not swapped.
 * Read from the bitmap: the share of dark pixels along the border (and how often that line breaks between dark and light), and the
 * share of dark pixels inside it.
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
  const w = info.width;
  const h = info.height;
  const bits = Array.from(data, (v) => v < mid);
  const at = (x: number, y: number) => bits[y * w + x]!;
  // the border walked once round, one pixel in from the edge
  const line: boolean[] = [];
  for (let x = BORDER; x < w - BORDER; x++) line.push(at(x, BORDER));
  for (let y = BORDER + 1; y < h - BORDER; y++) line.push(at(w - 1 - BORDER, y));
  for (let x = w - 2 - BORDER; x >= BORDER; x--) line.push(at(x, h - 1 - BORDER));
  for (let y = h - 2 - BORDER; y > BORDER; y--) line.push(at(BORDER, y));
  let breaks = 0;
  for (let i = 0; i < line.length; i++) if (line[i] !== line[(i + 1) % line.length]) breaks++;
  const edge = line.filter(Boolean).length / line.length;
  let inner = 0;
  let innerDark = 0;
  for (let y = INSET; y < h - INSET; y++) {
    for (let x = INSET; x < w - INSET; x++) {
      inner++;
      if (at(x, y)) innerDark++;
    }
  }
  return { bits, w, h, range: hi - lo, edge, breaks, inside: innerDark / inner };
}

/** A plate looked at as it stands on the page: brought to the middle of the screen (clear of the title block), shown with the shared numeral, in grey. */
async function plateShot(page: Page, plate: Locator): Promise<Buffer> {
  await expect(plate, 'the plate is on the page').toHaveCount(1);
  await plate.evaluate((el, text) => {
    el.textContent = text;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }, NUMERAL);
  await expect(plate).toBeVisible();
  await page.addStyleTag({ content: 'html { filter: grayscale(1) !important; }' });
  return plate.screenshot();
}

for (const lang of LANGS) {
  test(`the three plates differ without colour (${lang})`, async ({ page }) => {
    await openHard(page, lang);
    // the three real plates of the list: not built (solid), cannot judge (broken edge), seen built at low confidence (ink edge)
    const solid = page.locator(S.redRowPlate).first();
    const broken = page.locator(S.cannotRowPlate).first();
    const edged = page.locator(S.plainRowPlate).first();
    await expect(solid, 'the hard case has a solid plate in its list').toBeVisible();
    await expect(broken, 'the hard case has a plate with a broken edge in its list').toBeVisible();
    await expect(edged, 'the hard case has an ink-edged plate in its list').toBeVisible();
    for (const [name, plate] of [['solid', solid], ['broken', broken], ['ink-edged', edged]] as const) {
      await expect(plate.first(), `the ${name} plate has a number`).toHaveText(/\d/);
    }

    const masks = {
      solid: await inkMask(await plateShot(page, solid)),
      broken: await inkMask(await plateShot(page, broken)),
      edged: await inkMask(await plateShot(page, edged)),
    };
    for (const [kind, mask] of Object.entries(masks)) expect(mask.range, `the ${kind} plate has ink that differs from its ground`).toBeGreaterThan(60);

    // the solid one is dark with a light numeral; its edge is the fill, so it never breaks
    expect(masks.solid.inside, 'the solid plate is dark inside').toBeGreaterThan(0.5);
    expect(masks.solid.inside, 'the solid plate has a light numeral in it').toBeLessThan(0.97);
    expect(masks.solid.edge, 'the solid plate is dark to its edge').toBeGreaterThan(0.9);
    // the broken one is light with an edge that alternates between dark and light
    expect(masks.broken.inside, 'the broken plate is light inside').toBeLessThan(0.4);
    expect(masks.broken.breaks, 'the broken plate\'s edge alternates').toBeGreaterThanOrEqual(8);
    expect(masks.broken.edge, 'the broken plate\'s edge is part dark, part light').toBeGreaterThan(0.25);
    expect(masks.broken.edge, 'the broken plate\'s edge is part dark, part light').toBeLessThan(0.9);
    // the ink-edged one is light with an unbroken dark edge
    expect(masks.edged.inside, 'the ink-edged plate is light inside').toBeLessThan(0.4);
    expect(masks.edged.edge, 'the ink-edged plate has a dark edge all round').toBeGreaterThan(0.9);
    expect(masks.edged.breaks, 'the ink-edged plate\'s edge does not break').toBeLessThanOrEqual(2);

    // and the three differ from each other: the inside, the share of the edge that is dark, or how often the edge breaks
    const kinds = ['solid', 'broken', 'edged'] as const;
    const worst: string[] = [];
    for (let i = 0; i < kinds.length; i++) {
      for (let j = i + 1; j < kinds.length; j++) {
        const a = masks[kinds[i]!];
        const b = masks[kinds[j]!];
        expect([a.w, a.h]).toEqual([b.w, b.h]);
        let diff = 0;
        for (let p = 0; p < a.bits.length; p++) if (a.bits[p] !== b.bits[p]) diff++;
        worst.push(`${kinds[i]} vs ${kinds[j]}: ${((diff / a.bits.length) * 100).toFixed(1)}% of the pixels, inside ${a.inside.toFixed(2)} / ${b.inside.toFixed(2)}, edge ${a.edge.toFixed(2)} / ${b.edge.toFixed(2)}, breaks ${a.breaks} / ${b.breaks}`);
        const apart = Math.abs(a.inside - b.inside) >= 0.3 || Math.abs(a.edge - b.edge) >= 0.15 || Math.abs(a.breaks - b.breaks) >= 6;
        expect(apart, `the ${kinds[i]} and ${kinds[j]} plates look alike in greyscale (${worst.at(-1)})`).toBe(true);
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

    // The hard case holds five of them as heads of the list (the pass at low confidence is listed with the rest that need a person); the
    // sixth, not assessed, is the row of its own with its count.
    const run = await openHard(page, lang);
    const heads = page.locator(SEL.groupHead);
    for (const status of ['missing', 'shifted', 'different', 'cannot_judge', 'as_designed'] as const) {
      await expect(heads.filter({ hasText: said(OUTCOME[status], lang) }), `"${said(OUTCOME[status], lang)}" heads a group of the list`).toHaveCount(1);
    }
    const { notAssessed } = tally(run);
    expect(notAssessed, 'the hard case leaves some elements not assessed').toBeGreaterThan(0);
    await expect(page.locator(R.naRow)).toContainText(said(W.notAssessed, lang, { n: notAssessed }));

    // Each row of the list says its outcome as a word in its name.
    const rows = page.locator(SEL.findingRow);
    const numbers = await rows.evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
    expect(numbers.length, 'the list has a row for each that needs a person').toBeGreaterThan(0);
    for (const [i, n] of numbers.entries()) {
      const finding = run.findings.find((f) => f.n === n)!;
      await expect(rows.nth(i)).toHaveAttribute('aria-label', new RegExp(escapeRe(said(OUTCOME[finding.status], lang)), 'i'));
    }

    // And a finding's answer line is its outcome word, for every one of the six.
    for (const status of Object.keys(OUTCOME) as (keyof typeof OUTCOME)[]) {
      const finding = run.findings.find((f) => f.status === status);
      expect(finding, `the hard case has a finding that is ${status}`).toBeDefined();
      await openCheck(page, run.id, `?n=${finding!.n}`);
      await expect(page.locator(FIND.answer), `the answer line of a finding that is ${status}`).toHaveText(said(OUTCOME[status], lang));
    }
  });
}
