import { expect, test, type Browser, type Page } from '@playwright/test';
import { type Lang, expectFootOrder } from './helpers';
import { S } from './pins/layout';
import { sidewaysOverflow, smallTargets, textUnderFloor, tightHindi, underFoot } from './probes';
import { SCREENS, type Screen } from './screens';
import { SEL } from './selectors';

/**
 * Layout on the sizes the product is used at, in English and Hindi, over every entry of `e2e/screens.ts` that needs no camera.
 * A phone entry at 360 x 800 and 390 x 844, a wide entry at 1280 x 720 and 1366 x 900. Per entry: nothing off the side of the
 * screen, no text under the floor (17 px, 18 px for Devanagari, 16 px in the wide frame), in Hindi the line heights, and on a
 * phone every target 48 px (the main button 64 px) and nothing under the foot band. A foot band is at the bottom of the screen
 * wherever the page is scrolled (it is `position: sticky`), its main button is 64 px high, and where it holds two controls the
 * main one is at the thumb. A wide screen the design draws in one frame does not scroll at 1280 x 720 and has no foot band.
 * A screen with no wide design stays one centred column on a laptop. Written by reading the finished code and not run.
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
  ],
  wide: [
    { width: 1280, height: 720 },
    { width: 1366, height: 900 },
  ],
} as const;

type Size = { width: number; height: number };

/** The phone is emulated as a phone (touch, a mobile viewport); a laptop window is not. */
function frameOptions(frame: 'phone' | 'wide', size: Size) {
  return { viewport: size, isMobile: frame === 'phone', hasTouch: frame === 'phone' };
}

const firstLine = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split('\n')[0] ?? '';

const entry = (name: string): Screen => {
  const found = SCREENS.find((s) => s.name === name);
  if (!found) throw new Error(`e2e/screens.ts has no entry named "${name}".`);
  return found;
};

/** Opens one entry in a context of its own, runs `run` on its page, and closes the context whatever happens. */
async function inFreshPage<T>(browser: Browser, baseURL: string | undefined, frame: 'phone' | 'wide', size: Size, run: (page: Page) => Promise<T>): Promise<T> {
  const context = await browser.newContext({ ...(baseURL ? { baseURL } : {}), ...frameOptions(frame, size) });
  try {
    return await run(await context.newPage());
  } finally {
    await context.close();
  }
}

/**
 * The foot band of a phone page, if there is one: sticky, its bottom edge at the bottom of the screen with the page scrolled to its
 * top, to its middle and to its end, and every main button of it 64 px high. The page is left scrolled to the top.
 */
async function footBand(page: Page): Promise<string[]> {
  return page.evaluate(
    async ([bandSel, mainSel]) => {
      const out: string[] = [];
      const band = document.querySelector<HTMLElement>(bandSel as string);
      if (!band) return out;
      const root = document.documentElement;
      if (getComputedStyle(band).position !== 'sticky') out.push(`the foot band is ${getComputedStyle(band).position}, not sticky`);
      const frames = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const last = Math.max(0, root.scrollHeight - root.clientHeight);
      for (const [where, y] of [['top', 0], ['middle', Math.round(last / 2)], ['end', last]] as const) {
        window.scrollTo(0, y);
        await frames();
        const gap = root.clientHeight - band.getBoundingClientRect().bottom;
        if (Math.abs(gap) > 1) out.push(`the foot band ends ${Math.round(gap)}px from the bottom of the screen with the page scrolled to its ${where}`);
      }
      window.scrollTo(0, 0);
      for (const el of document.querySelectorAll<HTMLElement>(mainSel as string)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.height < 63.5) out.push(`the main button "${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 26)}" is ${Math.round(r.height)}px high, not 64`);
      }
      return out;
    },
    [SEL.foot, S.footMain] as const,
  );
}

/** Two stacked controls: the main one is on top (settled point 4, the stacked form). */
async function expectStackOrder(page: Page): Promise<void> {
  const stack = page.locator(SEL.footStack);
  const controls = stack.getByRole('link').or(stack.getByRole('button'));
  await expect(controls, 'two controls in the stacked foot band').toHaveCount(2);
  await expect(controls.nth(0), 'the first control is the main one').not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
  await expect(controls.nth(1), 'the second control is the outlined one').toHaveClass(/(^|\s)btn--alt(\s|$)/);
  const first = await controls.nth(0).boundingBox();
  const second = await controls.nth(1).boundingBox();
  expect(first, 'the first control has a box').not.toBeNull();
  expect(second, 'the second control has a box').not.toBeNull();
  expect(first!.y, 'the main control is above the outlined one').toBeLessThan(second!.y);
}

test.describe('layout', () => {
  // The Pixel 7 project already runs this file; the sizes are set here, so one project is enough.
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'sizes are set by the test');
  });

  for (const frame of ['phone', 'wide'] as const) {
    const entries = SCREENS.filter((s) => s.frame === frame && s.needs === undefined);
    for (const size of SIZES[frame]) {
      for (const lang of LANGS) {
        const what = frame === 'phone' ? 'fits, text at or above the floor, targets 48 px, nothing under the foot band' : 'fits, text at or above the floor';
        test(`${frame} screens at ${size.width} px, ${LANG_NAME[lang]}: ${what}${lang === 'hi' ? ', running text spaced 1.6 or more' : ''}`, async ({ browser, baseURL }) => {
          // every entry seeds the stored data it needs (a check, a unit, a project) when it is opened
          test.setTimeout(1_200_000);
          const problems: string[] = [];
          for (const screen of entries) {
            const at = `${screen.name} (${lang}, ${size.width})`;
            try {
              await inFreshPage(browser, baseURL, frame, size, async (page) => {
                await screen.open(page, lang);
                for (const p of await sidewaysOverflow(page)) problems.push(`${at}: ${p}`);
                for (const p of await textUnderFloor(page)) problems.push(`${at}: text under the floor: ${p}`);
                if (frame === 'phone') {
                  for (const p of await smallTargets(page)) problems.push(`${at}: small target: ${p}`);
                  for (const p of await footBand(page)) problems.push(`${at}: ${p}`);
                  if ((await page.locator(SEL.footTwo).count()) > 0) {
                    try {
                      await expectFootOrder(page);
                    } catch (e) {
                      problems.push(`${at}: foot band order: ${firstLine(e)}`);
                    }
                  }
                  for (const p of await underFoot(page)) problems.push(`${at}: under the foot band: ${p}`);
                }
                if (lang === 'hi') for (const p of await tightHindi(page)) problems.push(`${at}: tight Hindi: ${p}`);
              });
            } catch (e) {
              problems.push(`${at}: could not be opened and measured: ${firstLine(e)}`);
            }
          }
          expect([...new Set(problems)]).toEqual([]);
        });
      }
    }
  }

  test.describe('the foot band is at the thumb', () => {
    test.use({ viewport: SIZES.phone[0], isMobile: true, hasTouch: true });
    test.describe.configure({ timeout: 120_000 });

    // where the main control stands: beside the outlined one, on its right, or above it when the band is stacked
    const AT: readonly { name: string; two: 'side' | 'stack' }[] = [
      { name: 'finding', two: 'side' },
      { name: 'settings-confirm', two: 'side' },
      { name: 'refused', two: 'stack' },
    ];

    for (const { name, two } of AT) {
      for (const lang of LANGS) {
        test(`the foot band is at the thumb on ${name} (${lang})`, async ({ page }) => {
          await entry(name).open(page, lang);
          const band = page.locator(SEL.foot);
          await expect(band, 'one foot band').toHaveCount(1);
          await expect(band).toBeVisible();
          expect(await footBand(page), 'the band is sticky at the bottom of the screen, and its main button is 64 px high').toEqual([]);
          await expect(page.locator(S.footMain).first(), 'a main button').toBeVisible();
          await expect(page.locator(S.footAlt).first(), 'an outlined button beside or under it').toBeVisible();
          if (two === 'side') await expectFootOrder(page);
          else await expectStackOrder(page);
          expect(await underFoot(page), 'nothing ends under the band').toEqual([]);
        });
      }
    }
  });

  test.describe('wide screens the design draws in one frame', () => {
    for (const lang of LANGS) {
      test(`wide screens the design draws in one frame do not scroll at 1280 x 720 (${lang})`, async ({ browser, baseURL }) => {
        test.setTimeout(600_000);
        const problems: string[] = [];
        const fits = SCREENS.filter((s) => s.frame === 'wide' && s.fits === true && s.needs === undefined);
        expect(fits.length, 'the list marks at least one wide screen as drawn in one frame').toBeGreaterThan(0);
        for (const screen of fits) {
          try {
            await inFreshPage(browser, baseURL, 'wide', SIZES.wide[0], async (page) => {
              await screen.open(page, lang);
              const tall = await page.evaluate(() => document.documentElement.scrollHeight);
              if (tall > 721) problems.push(`${screen.name} (${lang}): the page is ${tall}px high in a 720px window`);
              const bands = await page.locator(SEL.foot).count();
              if (bands > 0) problems.push(`${screen.name} (${lang}): the wide frame has a foot band`);
            });
          } catch (e) {
            problems.push(`${screen.name} (${lang}): could not be opened and measured: ${firstLine(e)}`);
          }
        }
        expect(problems).toEqual([]);
      });
    }
  });

  test.describe('a screen with no wide design is a centred column on a laptop', () => {
    test.use({ viewport: SIZES.wide[1], isMobile: false, hasTouch: false });
    test.describe.configure({ timeout: 120_000 });

    // read from the finished pages: Privacy.tsx and State.tsx draw `PhonePage` only, and there is no wide form of either
    for (const name of ['settings', 'state-not-found']) {
      for (const lang of LANGS) {
        test(`${name} at 1366 px is one phone column no wider than 560 px, in the middle (${lang})`, async ({ page }) => {
          await entry(name).open(page, lang);
          await expect(page.locator(SEL.phone), 'the phone frame').toHaveCount(1);
          await expect(page.locator(SEL.wide), 'no wide frame').toHaveCount(0);
          const box = await page.locator(SEL.phone).boundingBox();
          expect(box, 'the column has a box').not.toBeNull();
          const screen = await page.evaluate(() => document.documentElement.clientWidth);
          expect(box!.width, 'the column is no wider than 560 px').toBeLessThanOrEqual(560.5);
          expect(box!.width, 'the column is not narrower than a phone').toBeGreaterThanOrEqual(360);
          expect(Math.abs(box!.x - (screen - (box!.x + box!.width))), 'the same space on both sides').toBeLessThanOrEqual(1.5);
          expect(await sidewaysOverflow(page), 'nothing off the side').toEqual([]);
        });
      }
    }
  });
});
