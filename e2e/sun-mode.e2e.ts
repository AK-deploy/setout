import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Sun mode (K33), the motion contract (K32) and the development-only design preview (K39), against the built app.
 * The page set matches e2e/a11y.e2e.ts; axe runs here with Sun mode on, in English and Hindi.
 */

const PAGES = ['/', '/site', '/model/shanti-a', '/checks', '/new', '/a/shanti-a/P1', '/privacy'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function sunOn(page: import('@playwright/test').Page, lang: 'en' | 'hi') {
  await page.addInitScript(
    ([l]) => {
      localStorage.setItem('pramaan.lang', JSON.stringify(l));
      localStorage.setItem('pramaan.contrast', JSON.stringify('high'));
    },
    [lang],
  );
}

for (const lang of ['en', 'hi'] as const) {
  for (const route of PAGES) {
    test(`${route} has no accessibility violations in Sun mode (${lang})`, async ({ page }) => {
      await sunOn(page, lang);
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    });
  }
}

test('Sun mode is off until the person switches it on, and the choice is kept', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-contrast', /.*/);
  const sun = page.getByRole('button', { name: 'Sun mode' });
  await expect(sun).toHaveAttribute('aria-pressed', 'false');
  expect((await sun.boundingBox())?.height).toBeGreaterThanOrEqual(48);
  await sun.click();
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  await expect(sun).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  await page.getByRole('button', { name: 'Sun mode' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-contrast', /.*/);
});

test('Sun mode collapses rule and edge to ink and makes the grounds white', async ({ page }) => {
  await sunOn(page, 'en');
  await page.goto('/');
  const values = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    return ['--paper', '--card', '--rule', '--edge', '--ink-3', '--ink'].map((n) => s.getPropertyValue(n).trim());
  });
  const [paper, card, rule, edge, ink3, ink] = values;
  // The built CSS is minified, so a colour may be written #fff.
  expect(paper).toMatch(/^#(fff|ffffff)$/i);
  expect(card).toMatch(/^#(fff|ffffff)$/i);
  expect(rule).toBe(ink);
  expect(edge).toBe(ink);
  expect(ink3).toBe(ink);
});

test('a device that asks for more contrast gets a suggestion and no change', async ({ browser }) => {
  const context = await browser.newContext({ contrast: 'more' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByText('Your device asks for more contrast.')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-contrast', /.*/);
  await page.getByRole('button', { name: 'Turn on Sun mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  await expect(page.getByText('Your device asks for more contrast.')).toHaveCount(0);
  await context.close();
});

test('the top bar holds the Sun switch and the language toggle at 360 px without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
  for (const name of ['Sun mode', 'EN', 'हिं']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box?.height, name).toBeGreaterThanOrEqual(48);
    expect(box?.width, name).toBeGreaterThanOrEqual(48);
  }
});

test('reduced motion sets both durations to zero', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const d = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    return [s.getPropertyValue('--dur-1').trim(), s.getPropertyValue('--dur-2').trim()];
  });
  // The minifier writes 0ms as 0s.
  expect(d.map((v) => parseFloat(v))).toEqual([0, 0]);
});

test('the design preview does not exist in the production build', async ({ page }) => {
  await page.goto('/design');
  await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
  const dir = path.resolve('dist/web/assets');
  expect(existsSync(dir)).toBe(true);
  const files = readdirSync(dir).filter((f) => /\.js$/.test(f));
  const text = files.map((f) => readFileSync(path.join(dir, f), 'utf8')).join('\n');
  expect(text).not.toContain('Design preview');
  expect(text).not.toContain('dz-specimen');
});
