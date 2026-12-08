import { randomBytes } from 'node:crypto';
import { placeAnchors } from '../shared/anchors.js';
import type { ProjectCreate } from '../shared/api.js';
import { DEMO_PROJECT_ID, buildProject, demoProject } from '../shared/demo.js';
import { generateFrame } from '../shared/frame.js';
import { jobProject } from '../shared/place/job.js';
import { PLANT_PROJECT_ID, SAMPLE_JOB } from '../shared/place/sample.js';
import type { BuyerRecords } from '../shared/records.js';
import type { Project } from '../shared/types.js';
import type { Store, StoredProject } from './store.js';

export { PLANT_PROJECT_ID };

/** Where the sample job's records live in the repository. Named for the person; never read at run time. */
export const SAMPLE_JOB_SOURCE = 'examples/plant-building/job.json';

let demo: Project | undefined;
let plant: Project | undefined;

export function toProject(stored: StoredProject): Project {
  const storeys = stored.spec.storeyHeights.length;
  const summary = `G+${storeys - 1} RCC frame, ${stored.spec.baysX.length} × ${stored.spec.baysZ.length} bays. Frame cast to ${stored.spec.stage.castStoreys} storey${stored.spec.stage.castStoreys === 1 ? '' : 's'}.`;
  return buildProject(stored.id, stored.name, stored.place, summary, stored.spec, placeAnchors(stored.spec, stored.anchors));
}

export async function loadProject(store: Store, id: string): Promise<Project | undefined> {
  if (id === DEMO_PROJECT_ID) {
    demo ??= demoProject();
    return demo;
  }
  if (id === PLANT_PROJECT_ID) {
    plant ??= jobProject(SAMPLE_JOB);
    return plant;
  }
  const stored = await store.getProject(id);
  return stored ? toProject(stored) : undefined;
}

/** The records a project carries: the sample job's own. A stored project carries none; records travel with the question. */
export function jobRecords(projectId: string): BuyerRecords | undefined {
  return projectId === PLANT_PROJECT_ID ? SAMPLE_JOB.records : undefined;
}

/** Validate a new project by building it, then store it under a random id. */
export async function createProject(store: Store, input: ProjectCreate, now = new Date()): Promise<Project> {
  // Both throw a plain-language error when the numbers cannot make a building.
  generateFrame(input.spec);
  placeAnchors(input.spec, input.anchors);
  // Lower-case letters and digits without look-alikes: the id is printed in a QR link.
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const id = [...randomBytes(8)].map((b) => alphabet[b % alphabet.length]).join('');
  const stored: StoredProject = { ...input, id, createdAt: now.toISOString() };
  await store.saveProject(stored);
  return toProject(stored);
}
