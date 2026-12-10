import { expect, test, type Browser, type Page } from '@playwright/test';
import type { Lang } from './helpers';
import { clippedText, overlappingText, sidewaysOverflow, TEXT_SPACING_CSS } from './probes';
import { SCREENS } from './screens';

/**
 * K41, docs/DESIGN.md section 6 rules 4 and 6. At 320 px (a 200% zoom of a phone) and 360 px the sheet reflows without
 * sideways scroll or lost content, and with the WCAG 1.4.12 text-spacing override on (line 1.5, paragraphs 2x, letters
 * 0.12em, words 0.16em) no text is clipped or drawn over other text. English and Hindi, over every entry of `e2e/screens.ts`
 * that needs no camera: one markup serves every width, so there is one list. The strip of plates (`nav.strip`) scrolls sideways
 * by design and the probes let it. Written by reading the finished code and not run.
 *
 * Each entry is opened in a context of its own at each width, because an entry may hold a route, a held request or a session
 * that must not reach the next one; every entry seeds the stored data it needs when it is opened.
 */

const WIDTHS = [320, 360] as const;
const HEIGHT = 800;

const PLACES = SCREENS.filter((s) => s.needs === undefined);

const firstLine = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split('\n')[0] ?? '';

/**
 * The words in #main, one line to a block, with what changes from load to load taken out: how long the check took ("12 s")
 * and a clock time ("3:42 pm"), so that a decided line does not differ between two loads. Empty lines are dropped, so the
 * lines of two widths can be put side by side.
 */
const mainText = (page: Page) =>
  page.evaluate(() =>
    (document.querySelector('#main') as HTMLElement).innerText
      .split('\n')
      .map((line) =>
        line
          .replace(/\s+/g, ' ')
          .replace(/\d+(\.\d+)? s\b/g, 'N s')
          .replace(/\b\d{1,2}:\d{2} ?[ap]m\b/gi, 'T')
          .trim(),
      )
      .filter((line) => line !== '')
      .join('\n'),
  );

/** The first line that differs between the two widths, so that the next run names the cause (the issue page differed once and the cause is not known). */
function firstDifference(a: string, b: string): string {
  const x = a.split('\n');
  const y = b.split('\n');
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) {
    if (x[i] !== y[i]) return `line ${i + 1} of ${x.length} at ${WIDTHS[0]} px is ${JSON.stringify(x[i] ?? '(no line)')} and line ${i + 1} of ${y.length} at ${WIDTHS[1]} px is ${JSON.stringify(y[i] ?? '(no line)')}`;
  }
  return 'the lines are the same';
}

async function inFreshPage<T>(browser: Browser, baseURL: string | undefined, width: number, run: (page: Page) => Promise<T>): Promise<T> {
  const context = await browser.newContext({ ...(baseURL ? { baseURL } : {}), viewport: { width, height: HEIGHT }, isMobile: true, hasTouch: true });
  try {
    return await run(await context.newPage());
  } finally {
    await context.close();
  }
}

for (const lang of ['en', 'hi'] as const satisfies readonly Lang[]) {
  test(`reflow at 320 and 360 px, and under the text-spacing override (${lang})`, async ({ browser, baseURL }) => {
    test.setTimeout(1_800_000);
    const problems: string[] = [];
    for (const place of PLACES) {
      const texts: string[] = [];
      for (const width of WIDTHS) {
        const at = `${place.name} at ${width}px (${lang})`;
        try {
          await inFreshPage(browser, baseURL, width, async (page) => {
            await place.open(page, lang);
            for (const p of await sidewaysOverflow(page)) problems.push(`${at}: ${p}`);
            texts.push(await mainText(page));

            // The text-spacing override. Overflow is looked at again: spacing must not push a box off the screen either.
            const style = await page.addStyleTag({ content: TEXT_SPACING_CSS });
            await page.waitForTimeout(150);
            for (const p of await sidewaysOverflow(page)) problems.push(`${at} with text spacing: ${p}`);
            for (const p of await clippedText(page)) problems.push(`${at} with text spacing: ${p}`);
            for (const p of await overlappingText(page)) problems.push(`${at} with text spacing: ${p}`);
            await style.evaluate((el) => (el as Element).remove());
          });
        } catch (e) {
          problems.push(`${at}: could not be opened and measured: ${firstLine(e)}`);
        }
      }
      // Nothing was dropped to make 320 fit: the words on the page are the words at 360. The first line that differs is named.
      if (texts.length === WIDTHS.length && texts[0] !== texts[1]) problems.push(`${place.name} (${lang}): the text at 320 px differs from the text at 360 px: ${firstDifference(texts[0]!, texts[1]!)}`);
    }
    expect([...new Set(problems)]).toEqual([]);
  });
}
