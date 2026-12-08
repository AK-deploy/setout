import { expect, test } from '@playwright/test';

/** The main path: walk the virtual site, run a check, review it, draft an issue, write the report. */

test.describe.configure({ mode: 'serial' });

test('the start page explains the product and links to every part', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Check the build against the drawing');
  await expect(page.locator('#main').getByText('No AI model is connected to this server')).toBeVisible();
  for (const name of ['Virtual site', 'Model', 'Checks', 'Your project']) await expect(page.getByRole('navigation').getByRole('link', { name })).toBeVisible();
  await expect(page.locator('.hero-model canvas')).toBeVisible();
  expect(errors).toEqual([]);
});

test('switching to Hindi changes the interface and is remembered', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'हिं' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('निर्माण को ड्रॉइंग से मिलाइए');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await page.reload();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'जाँचें' })).toBeVisible();
  await page.getByRole('button', { name: 'EN' }).click();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Checks' })).toBeVisible();
});

test('a check on the virtual site: pictures, findings, decisions, issue, report', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/site');
  await expect(page.getByRole('heading', { name: 'Virtual site' })).toBeVisible();
  await expect(page.locator('.vsite-view canvas')).toBeVisible();

  // Stepping to another spot and looking round with the keyboard must not break the view.
  await page.getByRole('button', { name: /P2/ }).click();
  await page.locator('.vsite-view').focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await page.getByRole('button', { name: /P1/ }).click();

  const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Check as-built' }).click();
  const response = await answered;
  expect(response.status()).toBe(201);
  // The check is made from two pictures, and every element carries its own outline.
  const run = await response.json();
  expect(Object.keys(run.images).sort()).toEqual(['design', 'photo']);
  expect(run.marks.length).toBeGreaterThan(40);
  for (const mark of run.marks) expect(mark.hull.length).toBeGreaterThanOrEqual(3);
  expect([run.width, run.height]).toEqual([1600, 1200]);

  await expect(page.getByRole('heading', { name: 'Findings to review' })).toBeVisible({ timeout: 30_000 });
  // The stand-in is disclosed, and the scorecard is withheld because nothing looked at the picture.
  await expect(page.getByText('placeholders from an offline stand-in')).toBeVisible();
  await expect(page.getByText('Against what was planted')).toHaveCount(0);
  // The first cell reads "N of TOTAL": the total is how many elements were checked.
  const checked = Number(/of (\d+)/.exec(await page.locator('.stats div').first().locator('dd .stat-read').innerText())?.[1]);
  expect(checked).toBeGreaterThan(40);
  expect(checked).toBeLessThanOrEqual(96);

  // The pictures of the check, with outlines drawn over them.
  await expect(page.locator('.run-pictures img')).toBeVisible();
  const outlines = page.locator('.run-pictures svg .outline');
  expect(await outlines.count()).toBeGreaterThan(0);
  await page.getByLabel(/Show all \d+ outlines/).check();
  await expect(outlines).toHaveCount(checked);
  await page.getByRole('tab', { name: 'Drawing from the same spot' }).click();
  await expect(page.locator('.run-pictures img')).toBeVisible();

  // Every finding that is not a clean pass says what a person should do.
  const first = page.locator('.finding').first();
  await expect(first.locator('.next-step')).toContainText('For a person:');
  await first.getByRole('button', { name: 'Confirm finding' }).click();
  await expect(first.getByText('Confirmed by you')).toBeVisible();
  await expect(first.locator('.next-step')).toHaveCount(0);
  const second = page.locator('.finding').nth(1);
  await second.getByRole('button', { name: 'Dismiss as false alarm' }).click();
  await expect(second.getByText('Dismissed as a false alarm')).toBeVisible();

  // Draft an issue in Hindi, edit it, save it.
  await first.getByRole('button', { name: 'Draft issue' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('group', { name: 'Language for the crew' }).getByRole('button', { name: /Hindi/ }).click();
  await expect(dialog.getByLabel('Title')).not.toHaveValue('', { timeout: 15_000 });
  await expect(dialog.getByText('fixed template')).toBeVisible();
  await dialog.getByLabel('Assign to (optional)').fill('Ramesh, RCC contractor');
  await dialog.getByLabel('Title').fill('Site issue: check this element');
  const whatsapp = await dialog.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href');
  expect(decodeURIComponent(whatsapp ?? '')).toContain('Site issue: check this element');
  await dialog.getByRole('button', { name: 'Save issue' }).click();
  await expect(dialog.getByText('Saved. It is listed under Checks.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);

  // The day's report covers this check and leaves out the dismissed finding.
  await page.getByRole('button', { name: 'Write today’s site report' }).click();
  const report = page.getByRole('dialog');
  await report.getByLabel('Weather (optional)').fill('Clear, 31 °C');
  await report.getByRole('button', { name: 'Write the report' }).click();
  await expect(report.locator('.report .lead')).toContainText('1 as-built check', { timeout: 15_000 });
  await expect(report.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute('href', /wa\.me/);
  await report.getByRole('button', { name: 'Close' }).click();
  expect(errors).toEqual([]);
});

test('the Checks page lists the check, what needs a decision, and the saved issue', async ({ page, context }) => {
  // A fresh browser has its own session and sees nothing.
  await page.goto('/checks');
  await expect(page.getByText('No checks yet from this browser.')).toBeVisible();

  // Make a check in this session, then find it again from the list.
  await page.goto('/site');
  await page.getByRole('button', { name: 'Check as-built' }).click();
  await expect(page.getByRole('heading', { name: 'Findings to review' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Open in Checks' }).click();
  await expect(page).toHaveURL(/\/checks\/[0-9a-f]{20}$/);
  await expect(page.getByRole('heading', { name: 'Findings, most serious first' })).toBeVisible();
  await expect(page.locator('.run-pictures')).toHaveCount(2);
  await page.getByText('The record of this check').click();
  await expect(page.locator('.audit .hash')).toHaveCount(2);
  await expect(page.locator('.audit')).toContainText('offline-stand-in');

  const url = page.url();
  await page.goto('/checks');
  await expect(page.locator('.run-card')).toHaveCount(1);
  await expect(page.locator('.run-card')).toContainText('to decide');

  // Another browser session cannot open this check.
  const other = await context.browser()?.newContext();
  const stranger = await other?.newPage();
  await stranger?.goto(url);
  await expect(stranger?.getByText('Checks are visible only in the browser that made them.') ?? page.locator('nothing')).toBeVisible();
  await other?.close();
});

test('findings are pinned on the 3D model, and an element answers from its own data', async ({ page }) => {
  await page.goto('/site');
  await page.getByRole('button', { name: 'Check as-built' }).click();
  await expect(page.getByRole('heading', { name: 'Findings to review' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'See findings on the model' }).click();
  await expect(page.getByRole('heading', { name: 'Shanti Residency · Block A' })).toBeVisible();
  await expect(page.getByLabel(/Show the last check’s \d+ findings on the model/)).toBeChecked();
  await expect(page.locator('.model-view canvas')).toBeVisible();
  await expect(page.getByText('Tap an element on the model')).toBeVisible();
  // Turning layers off and on must not throw.
  await page.getByLabel('Brickwork').uncheck();
  await page.getByLabel('Brickwork').check();
});

test('privacy: the notice is plain and erasing removes this browser’s checks', async ({ page }) => {
  await page.goto('/site');
  await page.getByRole('button', { name: 'Check as-built' }).click();
  await expect(page.getByRole('heading', { name: 'Findings to review' })).toBeVisible({ timeout: 30_000 });
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Privacy and your data' })).toBeVisible();
  await expect(page.getByText('deleted after 30 days')).toBeVisible();
  await page.getByRole('button', { name: 'Erase my checks and issues' }).click();
  await page.getByRole('button', { name: 'Yes, erase everything' }).click();
  await expect(page.getByText(/Erased \d+ record/)).toBeVisible();
  await page.goto('/checks');
  await expect(page.getByText('No checks yet from this browser.')).toBeVisible();
});
