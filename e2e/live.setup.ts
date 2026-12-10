import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { FOOTAGE, FRAME } from './env';

/**
 * Makes the camera footage for the live-view tests: the virtual site as seen from P1, with its QR sheet in view, repeated as a short
 * motion-JPEG file that the browser plays as its camera. The picture is the bundled sample photograph of view P1
 * (examples/photos/shanti-a-P1.jpg, saved once by `eval/examples.ts`): the page no longer has a control that saves its view, and the
 * photograph is that view, 1600 x 1200 with a focal length of 0.78 x 1600 px, so nothing here needs the browser to draw it. The design
 * is not burned into it, so the footage is used as a camera.
 */

const PHOTO = path.resolve('examples/photos/shanti-a-P1.jpg');

test('save the virtual site view from P1 as camera footage', async () => {
  const saved = await readFile(PHOTO);
  expect(saved.length).toBeGreaterThan(50_000);
  // A camera gives 16:9 frames. The 4:3 view is set in the middle of one, unscaled in shape, so
  // it is still a true pinhole picture: centre in the centre, one focal length both ways.
  const jpeg = await sharp(saved).resize(FRAME.width, FRAME.height, { fit: 'contain', background: '#000000' }).jpeg({ quality: 92 }).toBuffer();
  await mkdir(path.dirname(FOOTAGE), { recursive: true });
  await writeFile(FOOTAGE, Buffer.concat(Array.from({ length: 12 }, () => jpeg)));
});
