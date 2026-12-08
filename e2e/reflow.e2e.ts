import { expect, type Page, test } from '@playwright/test';
import { CHECK_BUTTON, type Lang, openFirstCheck } from './helpers';
import { clippedText, overlappingText, sidewaysOverflow, TEXT_SPACING_CSS } from './probes';

/**
 * K41, docs/DESIGN.md section 6 rules 4 and 6. At 320 px (a 200% zoom of a phone) and 360 px the page reflows without
 * sideways scroll or lost content, and with the WCAG 1.4.12 text-spacing override on (line 1.5, paragraphs 2x, letters
 * 0.12em, words 0.16em) no text is clipped or drawn over other text. English and Hindi.
 */

const WIDTHS = [320, 360] as const;

test.use({ hasTouch: true, isMobile: true });

type Where = { name: string; open: (page: Page, lang: Lang) => Promise<void> };

const plain = (name: string, path: string): Where => ({
  name,
  open: async (page) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#main')).toBeVisible();
  },
});

const PLACES: Where[] = [
  plain('home', '/'),
  plain('site', '/site'),
  {
    name: 'site with a result',
    open: async (page, lang) => {
      await page.goto('/site');
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: CHECK_BUTTON[lang] }).click();
      await expect(page.locator('.finding').first()).toBeVisible({ timeout: 45_000 });
      await page.waitForLoadState('networkidle');
    },
  },
  plain('checks', '/checks'),
  { name: 'check detail', open: async (page) => openFirstCheck(page) },
  plain('new project', '/new'),
  plain('model', '/model/shanti-a'),
  plain('privacy', '/privacy'),
  plain('live, no camera yet', '/a/shanti-a/P1'),
];

/** The words in #main, with the one number that changes from run to run (how long the check took) taken out. */
const mainText = (page: Page) =>
  page.evaluate(() =>
    (document.querySelector('#main') as HTMLElement).innerText
      .replace(/\s+/g, ' ')
      .replace(/\d+(\.\d+)? s\b/g, 'N s')
      .trim(),
  );

for (const lang of ['en', 'hi'] as const) {
  test(`reflow at 320 and 360 px, and under the text-spacing override (${lang})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript((l) => {
      if (!localStorage.getItem('pramaan.lang')) localStorage.setItem('pramaan.lang', JSON.stringify(l));
    }, lang);
    // A check has to exist in this session for the pages that show one.
    await PLACES[2]!.open(page, lang);

    const problems: string[] = [];
    for (const place of PLACES) {
      const texts: string[] = [];
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 740 });
        await place.open(page, lang);
        const at = `${place.name} at ${width}px (${lang})`;
        for (const p of await sidewaysOverflow(page)) problems.push(`${at}: ${p}`);
        texts.push(await mainText(page));

        // The text-spacing override. Overflow is looked at again: spacing must not push a box off the screen either.
        const style = await page.addStyleTag({ content: TEXT_SPACING_CSS });
        await page.waitForTimeout(150);
        for (const p of await sidewaysOverflow(page)) problems.push(`${at} with text spacing: ${p}`);
        for (const p of await clippedText(page)) problems.push(`${at} with text spacing: ${p}`);
        for (const p of await overlappingText(page)) problems.push(`${at} with text spacing: ${p}`);
        await style.evaluate((el) => (el as Element).remove());
      }
      // Nothing was dropped to make 320 fit: the words on the page are the words at 360.
      if (texts[0] !== texts[1]) problems.push(`${place.name} (${lang}): the text at 320 px differs from the text at 360 px`);
    }
    expect(problems).toEqual([]);
  });
}
