import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { CHECK_BUTTON, type Lang, STATUS_WORDS } from './helpers';

/**
 * docs/DESIGN.md 4.4 and K41. The six statuses with saturation removed are pairwise different, and each carries its
 * word. The four status hues sit within 0.02 of each other in luminance, so in greyscale the word and the silhouette
 * are the whole signal. The page is rendered at 360 px with a greyscale filter on the root, each glyph is cut out as
 * a bitmap, reduced to ink and ground, and every pair is compared.
 */

const KINDS = ['as_designed', 'missing', 'shifted', 'different', 'cannot_judge', 'not_assessed'] as const;
/** Two glyphs differ when at least this share of their pixels is ink in one and ground in the other. */
const MIN_DIFFERENT = 0.12;

test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

/** The stand-in answers with a few statuses. Rewrite the first six findings so that all six kinds are drawn once. */
async function showAllSix(page: import('@playwright/test').Page, lang: Lang) {
  await page.route('**/api/checks', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch();
    const run = await response.json();
    run.findings.slice(0, KINDS.length).forEach((f: { status: string; severity: string }, i: number) => {
      f.status = KINDS[i] as string;
      if (KINDS[i] === 'as_designed' || KINDS[i] === 'not_assessed' || KINDS[i] === 'cannot_judge') f.severity = 'none';
    });
    await route.fulfill({ response, json: run });
  });
  await page.goto('/site');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: CHECK_BUTTON[lang] }).click();
  await expect(page.locator('.finding').first()).toBeVisible({ timeout: 45_000 });
  // Matches are listed behind a toggle; open it so that the sixth kind is on the screen.
  const toggle = page.getByRole('button', { name: /Show \d+ that match|मेल खाने वाले \d+ दिखाएँ/ });
  if (await toggle.count()) await toggle.click();
  await page.waitForLoadState('networkidle');
}

async function inkMask(png: Buffer) {
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  let lo = 255;
  let hi = 0;
  for (const v of data) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const mid = (lo + hi) / 2;
  // The ground is the more common side; the ink is the other one.
  let dark = 0;
  for (const v of data) if (v < mid) dark++;
  const inkIsDark = dark <= data.length / 2;
  return { bits: Array.from(data, (v) => (inkIsDark ? v < mid : v >= mid)), w: info.width, h: info.height, range: hi - lo };
}

for (const lang of ['en', 'hi'] as const) {
  test(`the six statuses in greyscale are pairwise different and each has its word (${lang})`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem('pramaan.lang', JSON.stringify(l)), lang);
    await showAllSix(page, lang);
    await page.addStyleTag({ content: 'html { filter: grayscale(1) !important; }' });

    const masks: Record<string, Awaited<ReturnType<typeof inkMask>>> = {};
    for (const kind of KINDS) {
      const stamp = page.locator(`.finding.status-${kind} .status.status-${kind}`).first();
      await stamp.scrollIntoViewIfNeeded();
      await expect(stamp, `${kind} is drawn`).toBeVisible();
      // The word is the first thing the stamp says, and it is the status word of this language.
      await expect(stamp.locator('.status-word')).toHaveText(STATUS_WORDS[kind]![lang]);
      const glyph = stamp.locator('svg.glyph');
      await expect(glyph).toBeVisible();
      masks[kind] = await inkMask(await glyph.screenshot());
      expect(masks[kind]!.range, `${kind} glyph has ink that differs from its ground`).toBeGreaterThan(60);
    }

    const worst: string[] = [];
    for (let i = 0; i < KINDS.length; i++) {
      for (let j = i + 1; j < KINDS.length; j++) {
        const a = masks[KINDS[i]!]!;
        const b = masks[KINDS[j]!]!;
        expect([a.w, a.h]).toEqual([b.w, b.h]);
        let diff = 0;
        for (let p = 0; p < a.bits.length; p++) if (a.bits[p] !== b.bits[p]) diff++;
        const share = diff / a.bits.length;
        worst.push(`${KINDS[i]} vs ${KINDS[j]}: ${(share * 100).toFixed(1)}%`);
        expect(share, `${KINDS[i]} and ${KINDS[j]} glyphs look alike in greyscale (${worst.at(-1)})`).toBeGreaterThanOrEqual(MIN_DIFFERENT);
      }
    }
    test.info().annotations.push({ type: 'glyph difference', description: worst.join('; ') });

    // Words never share a box: no two statuses carry the same word, so the word alone also tells them apart.
    const words = KINDS.map((k) => STATUS_WORDS[k]![lang]);
    expect(new Set(words).size).toBe(KINDS.length);
    await page.screenshot({ path: test.info().outputPath(`greyscale-${lang}.png`), fullPage: false });
  });
}
