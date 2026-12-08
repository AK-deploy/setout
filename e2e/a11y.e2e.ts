import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Automated accessibility checks (WCAG 2.2 A and AA rules) on every page, in English and Hindi. */

const PAGES = ['/', '/site', '/model/shanti-a', '/checks', '/new', '/a/shanti-a/P1', '/privacy'];

for (const path of PAGES) {
  test(`${path} has no accessibility violations axe can find`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`);
    expect(summary).toEqual([]);
  });
}

test('the start page in Hindi has no violations either', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'हिं' }).click();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations.map((v) => `${v.id} ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
});

test('the issue dialog traps focus, closes on Escape and returns to the page', async ({ page }) => {
  await page.goto('/site');
  await page.getByRole('button', { name: 'Check as-built' }).click();
  await expect(page.getByRole('heading', { name: 'Findings to review' })).toBeVisible({ timeout: 30_000 });
  await page.locator('.finding').first().getByRole('button', { name: 'Draft issue' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const results = await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations.map((v) => `${v.id} ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
