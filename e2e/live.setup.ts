import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

/**
 * Makes the camera footage for the live-view tests: the virtual site as seen from P1, with
 * its QR sheet in view, saved from the app itself and repeated as a short motion-JPEG file
 * that the browser plays as its camera.
 */
export const FOOTAGE = path.resolve('.e2e-data/camera-P1.mjpeg');
export const FRAME = { width: 1280, height: 720 };

test('save the virtual site view from P1 as camera footage', async ({ page }) => {
  await page.goto('/site');
  await expect(page.locator('.vsite-view canvas')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save this view as a photo' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('pramaan-shanti-a-P1.jpg');
  const saved = await readFile(await file.path());
  expect(saved.length).toBeGreaterThan(50_000);
  // A camera gives 16:9 frames. The 4:3 view is set in the middle of one, unscaled in shape, so
  // it is still a true pinhole picture: centre in the centre, one focal length both ways.
  const jpeg = await sharp(saved).resize(FRAME.width, FRAME.height, { fit: 'contain', background: '#000000' }).jpeg({ quality: 92 }).toBuffer();
  await mkdir(path.dirname(FOOTAGE), { recursive: true });
  await writeFile(FOOTAGE, Buffer.concat(Array.from({ length: 12 }, () => jpeg)));
});
