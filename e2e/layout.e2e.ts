import { expect, type Page, test } from '@playwright/test';
import { CHECK_BUTTON, type Lang, openFirstCheck } from './helpers';
import { sidewaysOverflow, smallTargets, textUnder14, tightHindi } from './probes';

/** Nothing may spill off the side of the screen, and every control must be big enough to tap. */

const PAGES = ['/', '/site', '/model/shanti-a', '/checks', '/new', '/sheets/shanti-a', '/a/shanti-a/P1', '/privacy'];

for (const path of PAGES) {
  test(`${path} fits the screen and its controls are tappable`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#main')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    // The printable sheets are A4 wide by design; everything else must fit.
    if (!path.startsWith('/sheets')) expect(overflow, 'sideways scroll').toBeLessThanOrEqual(1);
    const small = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('button, a.btn, select, input:not([type=checkbox]):not([type=file]), .topbar nav a')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (el.closest('.sheet') || el.classList.contains('link')) continue;
        if (r.height < 36 || r.width < 36) out.push(`${el.tagName} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return out;
    });
    expect(small, 'controls smaller than 36 px').toEqual([]);
  });
}

/**
 * K34 and docs/DESIGN.md section 6, in English and Hindi, on the sizes the product is used at: a small phone (360), a
 * common phone (390) and a laptop (1366). No sideways scroll or box off the screen, no rendered text under 14 px, on a
 * phone every target at least 48 px (56 for a primary button), and Hindi running text with a line height of at least 1.6.
 * The page is looked at as a person meets it: the start page, the virtual site before and after a check, the checks
 * list and one check, the new-project page, the model, the live view and privacy.
 */

const SIZES = [
  { width: 360, height: 740, phone: true },
  { width: 390, height: 844, phone: true },
  { width: 1366, height: 900, phone: false },
] as const;

const PLACES: { name: string; open: (page: Page, lang: Lang) => Promise<void> }[] = [
  ...[
    ['home', '/'],
    ['site', '/site'],
    ['checks', '/checks'],
    ['new project', '/new'],
    ['model', '/model/shanti-a'],
    ['live, no camera yet', '/a/shanti-a/P1'],
    ['privacy', '/privacy'],
  ].map(([name, path]) => ({
    name: name as string,
    open: async (page: Page) => {
      await page.goto(path as string);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('#main')).toBeVisible();
    },
  })),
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
  { name: 'check detail', open: async (page) => openFirstCheck(page) },
];

for (const size of SIZES) {
  test.describe(`proof at ${size.width} px`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, isMobile: size.phone, hasTouch: size.phone });
    // The Pixel 7 project already runs this file; the sizes are set here, so one project is enough.
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name === 'phone', 'sizes are set by the test');
    });

    for (const lang of ['en', 'hi'] as const) {
      test(`${lang === 'en' ? 'English' : 'Hindi'}: fits, text is 14 px or more${size.phone ? ', targets are 48 px or more' : ''}${lang === 'hi' ? ', running text is spaced 1.6 or more' : ''}`, async ({ page }) => {
        test.setTimeout(180_000);
        await page.addInitScript((l) => {
          if (!localStorage.getItem('pramaan.lang')) localStorage.setItem('pramaan.lang', JSON.stringify(l));
        }, lang);
        // A check is made first, so that the list and the check page have one to show; the result is looked at last.
        const [result, ...rest] = [PLACES[7]!, ...PLACES.filter((p) => p.name !== 'site with a result')];
        await result.open(page, lang);
        const order = [...rest, result];
        const problems: string[] = [];
        for (const place of order) {
          await place.open(page, lang);
          const at = `${place.name} (${lang}, ${size.width})`;
          {
            for (const p of await sidewaysOverflow(page)) problems.push(`${at}: ${p}`);
            for (const p of await textUnder14(page)) problems.push(`${at}: text under 14 px: ${p}`);
            if (size.phone) for (const p of await smallTargets(page)) problems.push(`${at}: small target: ${p}`);
            if (lang === 'hi') for (const p of await tightHindi(page)) problems.push(`${at}: tight Hindi: ${p}`);
          }
        }
        expect([...new Set(problems)]).toEqual([]);
      });
    }
  });
}
