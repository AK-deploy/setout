import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

/**
 * A check from nothing but a photograph. The virtual site's view is saved with its QR sheet in
 * it and sent to the photo route, where the server must find the code, place the camera and
 * draw the design itself. The same view checked in the browser knows the camera exactly, so
 * its outlines are the truth the server's are held to.
 */
test('the server places a saved view from the code in it, and its outlines match the exact ones', async ({ page }) => {
  // One session for the photo route and the app, so the stored check opens in the app afterwards.
  const session = 'e2e-photo-session-0001';
  await page.addInitScript((id) => localStorage.setItem('pramaan.session', id), session);
  await page.goto('/site');
  await expect(page.locator('.vsite-view canvas')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save this view as a photo' }).click();
  const photo = await readFile(await (await download).path());

  const res = await page.request.post('/api/photo-checks', {
    headers: { 'x-session': session },
    multipart: { meta: JSON.stringify({ projectId: 'shanti-a' }), photo: { name: 'view.jpg', mimeType: 'image/jpeg', buffer: photo } },
  });
  expect(res.status()).toBe(201);
  const { run, pose } = await res.json();
  expect(pose).toMatchObject({ anchorId: 'P1', cornersRefined: true });
  // The sheet is 1.64 m from the eye.
  expect(pose.distanceM).toBeGreaterThan(1.6);
  expect(pose.distanceM).toBeLessThan(1.69);
  expect(run.source).toBe('upload');

  const truth = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Check as-built' }).click();
  const exact = await (await truth).json();
  const centre = (hull: [number, number][]) => [hull.reduce((a, p) => a + p[0], 0) / hull.length, hull.reduce((a, p) => a + p[1], 0) / hull.length] as const;
  const fromPhoto = new Map<string, readonly [number, number]>(run.marks.map((m: { elementId: string; hull: [number, number][] }) => [m.elementId, centre(m.hull)]));
  const offsets: number[] = [];
  for (const m of exact.marks as { elementId: string; hull: [number, number][] }[]) {
    const here = fromPhoto.get(m.elementId);
    if (!here) continue;
    const [x, y] = centre(m.hull);
    offsets.push(Math.hypot((here[0] - x) * 1600, (here[1] - y) * 1200));
  }
  offsets.sort((a, b) => a - b);
  const median = offsets[Math.floor(offsets.length / 2)] ?? Number.POSITIVE_INFINITY;
  const worst = offsets[offsets.length - 1] ?? Number.POSITIVE_INFINITY;
  console.log(`photo check outline error: median ${median.toFixed(1)} px, worst ${worst.toFixed(1)} px over ${offsets.length} elements (1600 × 1200 picture)`);
  // The two renderers must agree on what is in view, and on where it is to within a few pixels.
  expect(offsets.length).toBeGreaterThan(0.85 * exact.marks.length);
  expect(median).toBeLessThan(5);

  // The stored check opens in the app like any other.
  await page.goto(`/checks/${run.id}`);
  await expect(page.getByRole('heading', { name: 'Findings, most serious first' })).toBeVisible();
  await expect(page.getByText('Uploaded photo')).toBeVisible();

  // A picture with no code in it is refused with a reason, not guessed at.
  const blank = await page.request.post('/api/photo-checks', {
    headers: { 'x-session': session },
    multipart: { meta: JSON.stringify({ projectId: 'shanti-a' }), photo: { name: 'sheet.png', mimeType: 'image/png', buffer: await readFile('examples/column-layout-shanti-a.png') } },
  });
  expect(blank.status()).toBeGreaterThanOrEqual(400);
  expect((await blank.json()).message).toMatch(/No QR sheet was found/);
});
