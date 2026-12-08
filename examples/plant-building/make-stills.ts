/**
 * Draws the two table stills checked in beside this file. Run once by hand:
 *
 *   npx tsx examples/plant-building/make-stills.ts
 *
 * Both are pictures drawn by code from a camera whose pose is known exactly. They are not
 * photographs. The first shows floor sheet F3 on the table with the box of CH-01 on pad P-1;
 * the second is the same view with no sheet in it. The aim point is printed as fractions of the
 * picture (left to right, top to bottom): it is the top centre of the CH-01 box.
 */
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boxOfUnit, tableCamera, tabletopPhoto } from '../../server/photo/tabletop.js';
import { type Camera, projectPoint } from '../../server/render/raster.js';
import { jobProject } from '../../shared/place/job.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import type { Anchor } from '../../shared/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const job = jobProject(SAMPLE_JOB);
const f3 = job.anchors.find((a) => a.id === 'F3') as Anchor | undefined;
const equipment = job.equipment;
if (!f3 || !equipment) throw new Error('the sample job has no floor sheet F3 or no equipment list');

const box = boxOfUnit(equipment, 'CH-01', 'P-1');
/** 0.55 m from the target on the table, 55 degrees above it, from the side that puts the code in view (azimuth 0, the reader's side of the page). */
const camera: Camera = tableCamera(job, f3, {
  target: [f3.position[0] - 2, f3.position[2] - 1],
  onTableM: 0.55,
  elevationDeg: 55,
  azimuthDeg: 0,
  width: 1600,
  height: 1200,
});

const at = projectPoint(camera, [box.x, f3.position[1] + box.size[2], box.z]);
if (!at) throw new Error('the top of the CH-01 box is not in the picture');
const aim = [at[0] / camera.width, at[1] / camera.height];

const withBox = await tabletopPhoto({ project: job, anchor: f3, camera, boxes: [box], quality: 85 });
await writeFile(join(here, 'table-CH-01-on-P-1.jpg'), withBox.jpeg);
const noSheet = await tabletopPhoto({ project: job, anchor: f3, camera, boxes: [box], noSheet: true, quality: 85 });
await writeFile(join(here, 'table-no-sheet.jpg'), noSheet.jpeg);

console.log(`aim point: ${aim[0]?.toFixed(4)}, ${aim[1]?.toFixed(4)}`);
