import type { Anchor, Project } from '../../shared/types.js';
import { jobProject } from '../../shared/place/job.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import type { Pt } from '../../shared/unit/types.js';
import type { Provider } from '../ai/provider.js';
import { ScriptedProvider } from '../testing.js';
import { type BoxOnTable, boxOfUnit, tableCamera, tabletopPhoto } from '../photo/tabletop.js';
import { type Camera, projectPoint } from '../render/raster.js';

/** Test helpers. Not part of the running server. */

/** The arrangements of the story's table, each a picture of the sample floor sheet with at most one box on it. */
export const TABLE_PHOTOS = ['ch02-on-p1', 'ch01-on-p1', 'g01-on-p1', 'g01-on-p3', 'across-p1-p3', 'no-sheet', 'empty-p3'] as const;
export type TablePhotoName = (typeof TABLE_PHOTOS)[number];

export interface TablePhoto {
  jpeg: Buffer;
  /** The top centre of the box (the pad's centre on the floor when there is no box), as fractions of the picture. */
  aim: Pt;
  /** The camera the picture was drawn from, in model metres. */
  camera: Camera;
}

const SIZE = { width: 1600, height: 1200 };

const arrangement: Record<TablePhotoName, { unit?: string; pad: string; at?: [number, number]; noSheet?: boolean }> = {
  'ch02-on-p1': { unit: 'CH-02', pad: 'P-1' },
  'ch01-on-p1': { unit: 'CH-01', pad: 'P-1' },
  'g01-on-p1': { unit: 'G-01', pad: 'P-1' },
  'g01-on-p3': { unit: 'G-01', pad: 'P-3' },
  // Centred on the line z = 4.5 between P-3 and P-1, over the x they share.
  'across-p1-p3': { unit: 'CH-01', pad: 'P-1', at: [3.45, 4.5] },
  'no-sheet': { unit: 'CH-01', pad: 'P-1', noSheet: true },
  'empty-p3': { pad: 'P-3' },
};

const made = new Map<TablePhotoName, Promise<TablePhoto>>();

/** The floor sheet of the sample job with the arrangement on it, drawn once per test run. */
export function tablePhoto(what: TablePhotoName): Promise<TablePhoto> {
  const held = made.get(what);
  if (held) return held;
  const drawn = draw(what);
  made.set(what, drawn);
  return drawn;
}

async function draw(what: TablePhotoName): Promise<TablePhoto> {
  const project: Project = jobProject(SAMPLE_JOB);
  const anchor: Anchor | undefined = project.anchors.find((a) => a.id === 'F3');
  const equipment = project.equipment;
  if (!anchor || !equipment) throw new Error('the sample job has no floor sheet F3 or no equipment list');
  const spec = arrangement[what];
  const pad = equipment.pads.find((p) => p.id === spec.pad);
  if (!pad) throw new Error(`There is no pad ${spec.pad} in the sample job.`);

  const box: BoxOnTable | undefined = spec.unit ? boxOfUnit(equipment, spec.unit, spec.pad) : undefined;
  if (box && spec.at) {
    box.x = spec.at[0];
    box.z = spec.at[1];
  }
  const floorY = anchor.position[1];
  const height = box ? box.size[2] : 0;
  const at: [number, number] = box ? [box.x, box.z] : [pad.x, pad.z];
  // Aimed between the box and the printed code, so the code is in view; a close-up has no code to keep in view.
  const target: [number, number] = spec.noSheet ? at : [(at[0] + anchor.position[0]) / 2, (at[1] + anchor.position[2]) / 2];
  const camera = tableCamera(project, anchor, { target, onTableM: 0.55, elevationDeg: 55, azimuthDeg: 0, ...SIZE });
  const photo = await tabletopPhoto({ project, anchor, camera, boxes: box ? [box] : [], ...(spec.noSheet ? { noSheet: true } : {}) });
  const px = projectPoint(camera, [at[0], floorY + height, at[1]]);
  if (!px) throw new Error(`The aim of ${what} is behind the camera.`);
  return { jpeg: photo.jpeg, aim: [px[0] / camera.width, px[1] / camera.height], camera };
}

/** A provider whose plate read returns `reply`, as the model would have written it. The look and the text task are not scripted. */
export function plateProvider(reply: unknown): ScriptedProvider {
  return new ScriptedProvider({ look: () => new Error('no look scripted'), read: () => reply });
}

/** A provider that has no model behind it: its mode is 'standin' and every call throws. */
export const noModel: Provider = {
  mode: 'standin',
  model: 'none',
  async look() {
    throw new Error('A call was made with no model.');
  },
  async text() {
    throw new Error('A call was made with no model.');
  },
  async read() {
    throw new Error('A call was made with no model.');
  },
};
