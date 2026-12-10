import { expect, test, type Browser, type Page } from '@playwright/test';
import { type Lang, expectKeyOrder } from './helpers';
import { S } from './pins/layout';
import { sidewaysOverflow, smallTargets, textUnderFloor, tightHindi, underFoot } from './probes';
import { SCREENS, type Screen } from './screens';
import { SEL } from './selectors';

/**
 * Layout on the sizes the product is used at, in English and Hindi, over every entry of `e2e/screens.ts` that needs no camera.
 * One markup serves every width, so there is one list of screens: it is walked at the phone sizes (360 x 800, 390 x 844 and
 * 360 x 660, the size the title block and the main key must stand at) and, unless `wideToo` is false, at the laptop sizes
 * (1280 x 720 and 1366 x 900). At every size: nothing off the side of the screen, no text under the one floor of 16 px as it is
 * rendered (a drawing's lettering is measured at the size it is drawn), every target 48 px, and in Hindi the line heights; at the
 * phone sizes nothing under the title block. The title block is sticky at the foot of a phone, its main key is inked, last of the
 * row and on the right, where the thumb is. The screens the design draws whole stand without scrolling at 1280 x 720. Settings
 * and the state page lie on the board as a sheet at 1366 px. Written by reading the finished code and not run.
 *
 * Each entry is opened in a context of its own, with the size of the test, because an entry may hold a route, a held request or a
 * session (the states, the wait) that must not reach the next one.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
const LANG_NAME: Record<Lang, string> = { en: 'English', hi: 'Hindi' };

const SIZES = {
  phone: [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 360, height: 660 },
  ],
  wide: [
    { width: 1280, height: 720 },
    { width: 1366, height: 900 },
  ],
} as const;

type Size = { width: number; height: number };
type Frame = 'phone' | 'wide';

/** The screens SPEC section 3 draws whole at 1280 x 720: the page does not scroll (a strip may). */
const STANDS_WHOLE = ['start', 'result', 'model', 'unit-start', 'settings', 'checks'] as const;

/** The phone is emulated as a phone (touch, a mobile viewport); a laptop window is not. */
function frameOptions(frame: Frame, size: Size) {
  return { viewport: size, isMobile: frame === 'phone', hasTouch: frame === 'phone' };
}

const firstLine = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split('\n')[0] ?? '';

const entry = (name: string): Screen => {
  const found = SCREENS.find((s) => s.name === name);
  if (!found) throw new Error(`e2e/screens.ts has no entry named "${name}".`);
  return found;
};

/** Opens one entry in a context of its own, runs `run` on its page, and closes the context whatever happens. */
async function inFreshPage<T>(browser: Browser, baseURL: string | undefined, frame: Frame, size: Size, run: (page: Page) => Promise<T>): Promise<T> {
  const context = await browser.newContext({ ...(baseURL ? { baseURL } : {}), ...frameOptions(frame, size) });
  try {
    return await run(await context.newPage());
  } finally {
    await context.close();
  }
}

/**
 * The title block of a phone page, if one shows: sticky, its bottom edge at the bottom of the screen with the page scrolled to
 * its top, to its middle and to its end, and every main key of it 64 px high. The page is left scrolled to the top.
 */
async function titleBlockAtFoot(page: Page): Promise<string[]> {
  return page.evaluate(
    async ([blockSel, mainSel]) => {
      const out: string[] = [];
      const block = Array.from(document.querySelectorAll<HTMLElement>(blockSel as string)).find((b) => !b.closest('.pr-print') && b.checkVisibility({ checkVisibilityCSS: true }));
      if (!block) return out;
      const root = document.documentElement;
      if (getComputedStyle(block).position !== 'sticky') out.push(`the title block is ${getComputedStyle(block).position}, not sticky`);
      const frames = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const last = Math.max(0, root.scrollHeight - root.clientHeight);
      for (const [where, y] of [['top', 0], ['middle', Math.round(last / 2)], ['end', last]] as const) {
        window.scrollTo(0, y);
        await frames();
        const gap = root.clientHeight - block.getBoundingClientRect().bottom;
        if (Math.abs(gap) > 1) out.push(`the title block ends ${Math.round(gap)}px from the bottom of the screen with the page scrolled to its ${where}`);
      }
      window.scrollTo(0, 0);
      for (const el of document.querySelectorAll<HTMLElement>(mainSel as string)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.height < 63.5) out.push(`the main key "${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 26)}" is ${Math.round(r.height)}px high, not 64`);
      }
      return out;
    },
    [SEL.titleBlock, S.mainKey] as const,
  );
}

test.describe('layout', () => {
  // The Pixel 7 project already runs this file; the sizes are set here, so one project is enough.
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'sizes are set by the test');
  });

  for (const frame of ['phone', 'wide'] as const) {
    for (const size of SIZES[frame]) {
      // two sizes of one width (360 x 800 and 360 x 660) must not share a test name
      const shared = SIZES[frame].filter((s) => s.width === size.width).length > 1;
      const at = shared ? `${size.width} x ${size.height}` : `${size.width}`;
      for (const lang of LANGS) {
        const what = frame === 'phone' ? 'fits, text at or above 16 px, targets 48 px, nothing under the title block' : 'fits, text at or above 16 px, targets 48 px';
        test(`screens at ${at} px, ${LANG_NAME[lang]}: ${what}${lang === 'hi' ? ', running text spaced 1.6 or more' : ''}`, async ({ browser, baseURL }) => {
          // every entry seeds the stored data it needs (a check, a unit, a project) when it is opened
          test.setTimeout(1_200_000);
          const problems: string[] = [];
          // every entry with no camera is walked at a phone size; at a laptop size unless the state exists on a phone only
          const entries = SCREENS.filter((s) => s.needs === undefined && (frame === 'phone' || s.wideToo !== false));
          for (const screen of entries) {
            const where = `${screen.name} (${lang}, ${size.width} x ${size.height})`;
            try {
              await inFreshPage(browser, baseURL, frame, size, async (page) => {
                await screen.open(page, lang);
                for (const p of await sidewaysOverflow(page)) problems.push(`${where}: ${p}`);
                for (const p of await textUnderFloor(page)) problems.push(`${where}: text under the floor: ${p}`);
                for (const p of await smallTargets(page)) problems.push(`${where}: small target: ${p}`);
                if (frame === 'phone') for (const p of await underFoot(page)) problems.push(`${where}: under the title block: ${p}`);
                if (lang === 'hi') for (const p of await tightHindi(page)) problems.push(`${where}: tight Hindi: ${p}`);
              });
            } catch (e) {
              problems.push(`${where}: could not be opened and measured: ${firstLine(e)}`);
            }
          }
          expect([...new Set(problems)]).toEqual([]);
        });
      }
    }
  }

  // the title block and the main key at 360 x 800 and at 360 x 660 (SPEC names the second as a size they must stand at)
  for (const size of [SIZES.phone[0], SIZES.phone[2]]) {
    test.describe(`the main key is in the title block at the foot at ${size.width} x ${size.height}`, () => {
      test.use({ viewport: size, isMobile: true, hasTouch: true });
      test.describe.configure({ timeout: 120_000 });

      for (const name of ['finding', 'settings-erase', 'refused']) {
        for (const lang of LANGS) {
          test(`the main key is in the title block at the foot, inked and on the right, on ${name} (${lang})${size.height === 800 ? '' : ` at ${size.width} x ${size.height}`}`, async ({ page }) => {
            await entry(name).open(page, lang);
            const block = page.locator(SEL.titleBlock);
            await expect(block, 'one title block').toHaveCount(1);
            await expect(block).toBeVisible();
            expect(await titleBlockAtFoot(page), 'the block is sticky, its bottom edge is the bottom of the screen, and its main key is 64 px high').toEqual([]);

            const main = page.locator(S.mainKey).last();
            await expect(main, 'an inked main key in the action row').toBeVisible();
            // it is the last key of the action row, and the sheet's right edge is its right edge
            await expect(page.locator(SEL.tbAct).first().locator(SEL.key).last(), 'the last key of the row is the inked one').toHaveClass(/(^|\s)key--ink(\s|$)/);
            const keyBox = await main.boundingBox();
            const sheetBox = await page.locator(SEL.sheet).boundingBox();
            expect(keyBox, 'the main key has a box').not.toBeNull();
            expect(sheetBox, 'the sheet has a box').not.toBeNull();
            expect(Math.abs(keyBox!.x + keyBox!.width - (sheetBox!.x + sheetBox!.width)), 'the key reaches the sheet’s right edge').toBeLessThanOrEqual(1);
            if ((await page.locator(S.otherKey).count()) > 0) {
              await expect(page.locator(S.otherKey).first(), 'the key that is not inked').toBeVisible();
              const other = await page.locator(S.otherKey).first().boundingBox();
              expect(other!.x, 'the main key is on the right of the other').toBeLessThan(keyBox!.x);
            }
            await expectKeyOrder(page);
            expect(await underFoot(page), 'nothing ends under the title block').toEqual([]);
          });
        }
      }
    });
  }

  test.describe('wide screens the design draws in one frame', () => {
    for (const lang of LANGS) {
      test(`wide screens the design draws in one frame do not scroll at 1280 x 720 (${lang})`, async ({ browser, baseURL }) => {
        test.setTimeout(600_000);
        const problems: string[] = [];
        for (const name of STANDS_WHOLE) {
          const screen = entry(name);
          try {
            await inFreshPage(browser, baseURL, 'wide', SIZES.wide[0], async (page) => {
              await screen.open(page, lang);
              const tall = await page.evaluate(() => document.documentElement.scrollHeight);
              if (tall > 721) problems.push(`${screen.name} (${lang}): the page is ${tall}px high in a 720px window`);
            });
          } catch (e) {
            problems.push(`${screen.name} (${lang}): could not be opened and measured: ${firstLine(e)}`);
          }
        }
        expect(problems).toEqual([]);
      });
    }
  });

  test.describe('settings and a state page lie on the board as a sheet on a laptop', () => {
    test.use({ viewport: SIZES.wide[1], isMobile: false, hasTouch: false });
    test.describe.configure({ timeout: 120_000 });

    for (const lang of LANGS) {
      test(`settings at 1366 px lies on the board as a sheet (${lang})`, async ({ page }) => {
        await entry('settings').open(page, lang);
        await expect(page.locator(SEL.sheet), 'the sheet').toHaveCount(1);
        const rows = page.locator(S.settingsRows);
        await expect(rows, 'three rows').toHaveCount(3);
        const strip = await page.locator(SEL.panel).boundingBox();
        const block = await page.locator(SEL.titleBlock).boundingBox();
        const sheet = await page.locator(SEL.sheet).boundingBox();
        expect(strip, 'the strip has a box').not.toBeNull();
        expect(block, 'the title block has a box').not.toBeNull();
        expect(sheet, 'the sheet has a box').not.toBeNull();
        expect(Math.abs(strip!.width - 420), 'the strip is 420 px wide').toBeLessThanOrEqual(1);
        expect(sheet!.x, 'the sheet lies on the board, clear of the screen’s edge').toBeGreaterThan(8);
        for (let i = 0; i < 3; i++) {
          const row = await rows.nth(i).boundingBox();
          expect(row, `row ${i + 1} has a box`).not.toBeNull();
          expect(row!.x, `row ${i + 1} starts in the strip`).toBeGreaterThanOrEqual(strip!.x - 0.5);
          expect(row!.x + row!.width, `row ${i + 1} ends in the strip`).toBeLessThanOrEqual(strip!.x + strip!.width + 0.5);
        }
        const last = await rows.nth(2).boundingBox();
        expect(Math.abs(last!.y + last!.height - block!.y), 'the last row is seated on the title block').toBeLessThanOrEqual(1.5);
        expect(Math.abs(block!.x - strip!.x), 'the title block is the strip’s foot').toBeLessThanOrEqual(1);
        expect(await sidewaysOverflow(page), 'nothing off the side').toEqual([]);
      });

      test(`state-not-found at 1366 px lies on the board as a sheet (${lang})`, async ({ page }) => {
        // read from the finished page: StatePage draws a Sheet whose field holds the state and whose title block holds the way back; the key to the start stands in the state (web/src/ui/kit/State.tsx)
        await entry('state-not-found').open(page, lang);
        const sheet = page.locator(SEL.sheet);
        await expect(sheet, 'the sheet').toHaveCount(1);
        await expect(sheet.locator(SEL.state), 'the state stands inside the sheet’s frame').toHaveCount(1);
        await expect(sheet.locator(SEL.key), 'its key stands in the state').toHaveCount(1);
        await expect(sheet.locator(SEL.titleBlock), 'the title block is in the sheet').toHaveCount(1);
        const box = await sheet.boundingBox();
        const state = await page.locator(SEL.state).boundingBox();
        const block = await page.locator(SEL.titleBlock).boundingBox();
        expect(box, 'the sheet has a box').not.toBeNull();
        expect(state!.x, 'the state starts inside the sheet').toBeGreaterThanOrEqual(box!.x);
        expect(state!.x + state!.width, 'the state ends inside the sheet').toBeLessThanOrEqual(box!.x + box!.width + 0.5);
        expect(box!.x, 'the sheet lies on the board, clear of the screen’s edge').toBeGreaterThan(8);
        expect(block!.y + block!.height, 'the title block is at the sheet’s foot').toBeLessThanOrEqual(box!.y + box!.height + 0.5);
        expect(await sidewaysOverflow(page), 'nothing off the side').toEqual([]);
      });
    }
  });
});
