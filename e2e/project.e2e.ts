import { expect, test } from '@playwright/test';

/** Making a project from a grid, its printable sheets, the live page, and bad links. */

test('a project made from a grid gets a model, A4 sheets with real codes, and a live page', async ({ page }) => {
  await page.goto('/new');
  await expect(page.getByRole('heading', { name: 'Your project' })).toBeVisible();
  await expect(page.locator('.model-view canvas')).toBeVisible();

  // Saving without a name is refused in words.
  await page.getByRole('button', { name: 'Save and get the QR sheets' }).click();
  await expect(page.getByText('Give the project a name.')).toBeVisible();

  // A bay that cannot be a bay is explained, and the preview gives way to the reason.
  await page.getByLabel(/Bay widths, grid 1/).fill('3600, 400');
  await expect(page.getByText('Bay width must be between 1.5 and 12 m').first()).toBeVisible();
  await page.getByLabel(/Bay widths, grid 1/).fill('3000, 3600, 3000');
  await expect(page.getByText(/\d+ elements\. Numbered grids run left to right/)).toBeVisible();

  await page.getByLabel('Project name').fill('Sai Heights, Wing B');
  await page.getByLabel('Place', { exact: true }).fill('Wakad, Pune');
  await page.getByLabel('Access scaffold').selectOption('rear');
  await page.getByRole('button', { name: 'Add a sheet' }).click();
  await page.locator('.anchor-row').nth(1).getByLabel('Column').selectOption('B2');
  await page.locator('.anchor-row').nth(1).getByLabel('Face').selectOption('east');
  await page.getByRole('button', { name: 'Save and get the QR sheets' }).click();

  await expect(page).toHaveURL(/\/sheets\/[a-z0-9]{8}$/);
  const id = page.url().split('/').pop() as string;
  await expect(page.getByRole('heading', { name: 'QR sheets' })).toBeVisible();
  // Two upright sheets and the desk sheet, each with a code drawn as vector squares.
  await expect(page.locator('.sheet')).toHaveCount(3);
  await expect(page.locator('.sheet-code svg')).toHaveCount(3);
  await expect(page.locator('.sheet').first()).toContainText('On column A1');
  await expect(page.locator('.sheet').nth(1)).toContainText('On column B2');
  await expect(page.locator('.sheet footer').first()).toContainText(`/a/${id}/P1`);
  // The page warns that a code printed for this computer's own address is no use to a phone.
  await expect(page.getByText('a phone cannot reach')).toBeVisible();
  // The printed code is exactly 160 mm wide.
  const widthMm = await page.locator('.sheet-code').first().evaluate((el) => (el as HTMLElement).style.width);
  expect(widthMm).toBe('160mm');

  // The project opens on another browser from its link alone.
  await page.goto(`/model/${id}`);
  await expect(page.getByRole('heading', { name: 'Sai Heights, Wing B' })).toBeVisible();
  await page.goto(`/a/${id}/P2`);
  await expect(page.getByRole('heading', { name: /P2 · column B2/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start camera' })).toBeVisible();
  await expect(page.locator('.handoff-code')).toBeVisible();
});

test('the drawing reader says plainly when no model is connected, and a sample drawing can be made', async ({ page }) => {
  await page.goto('/new');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Get a sample drawing to try' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('column-layout-sample.png');
  const path = await file.path();
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByText('Reading a drawing needs an AI model')).toBeVisible({ timeout: 15_000 });
});

test('bad links end somewhere sensible', async ({ page }) => {
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
  await page.goto('/model/notaproject');
  await expect(page.getByText('No project with this id')).toBeVisible();
  await page.goto('/a/shanti-a/P9');
  await expect(page.getByText('This project has no sheet called P9.')).toBeVisible();
  await page.goto('/checks/0123456789abcdef0123');
  await expect(page.getByText('Checks are visible only in the browser that made them.')).toBeVisible();
  const res = await page.request.get('/api/nope');
  expect(res.status()).toBe(404);
  expect((await res.json()).error).toBe('not_found');
});

test('the server sends its security headers on pages and on the API', async ({ page }) => {
  const res = await page.goto('/');
  const headers = res?.headers() ?? {};
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  // Nothing on any page may be blocked by that policy.
  const blocked: string[] = [];
  page.on('console', (m) => /Content Security Policy/i.test(m.text()) && blocked.push(m.text()));
  for (const path of ['/', '/site', '/model/shanti-a', '/new', '/sheets/shanti-a', '/a/shanti-a/P1', '/privacy', '/checks']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  expect(blocked).toEqual([]);
});
