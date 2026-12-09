import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { FOOTAGE, FRAME, SAVED_VIEW } from './env';
import { act } from './helpers';
import { S as FLOW, W as F } from './pins/flow';
import { W as L } from './pins/live';

/**
 * Makes the camera footage for the live-view tests: the virtual site as seen from P1, with its QR sheet in view, saved from the
 * app itself and repeated as a short motion-JPEG file that the browser plays as its camera. The saved picture is the picture alone:
 * the design is not burned into it, so the footage is used as a camera.
 */

test('save the virtual site view from P1 as camera footage', async ({ page }) => {
  await page.goto('/site');
  await expect(page.getByRole('application', { name: F.siteAria.en }).locator(FLOW.siteCanvas)).toBeVisible();
  const download = page.waitForEvent('download');
  await act(page, L.saveView, 'en').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(SAVED_VIEW);
  const saved = await readFile(await file.path());
  expect(saved.length).toBeGreaterThan(50_000);
  // A camera gives 16:9 frames. The 4:3 view is set in the middle of one, unscaled in shape, so
  // it is still a true pinhole picture: centre in the centre, one focal length both ways.
  const jpeg = await sharp(saved).resize(FRAME.width, FRAME.height, { fit: 'contain', background: '#000000' }).jpeg({ quality: 92 }).toBuffer();
  await mkdir(path.dirname(FOOTAGE), { recursive: true });
  await writeFile(FOOTAGE, Buffer.concat(Array.from({ length: 12 }, () => jpeg)));
});
