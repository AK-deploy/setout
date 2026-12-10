import path from 'node:path';

/** Port of the test server. 8799, 8080 and 5218 belong to someone else on this machine; 8912 to 8915 belong to this copy. */
export const PORT = Number(process.env.E2E_PORT ?? 8915);
export const DATA_DIR = '.e2e-data';
/** The camera footage the setup project saves from the app and the live project plays back. */
export const FOOTAGE = path.resolve(DATA_DIR, 'camera-P1.mjpeg');
export const FRAME = { width: 1280, height: 720 };
/** Where the proof screenshots go. The folder is in .gitignore. */
export const PROOF_DIR = process.env.PROOF_DIR ?? path.resolve('test-results/proof');

export const STORAGE = { lang: 'setout.lang', session: 'setout.session', focal: 'setout.focal', jobs: 'setout.jobs' } as const;
// the keys of the product before it was renamed; used only by the test that an old value is carried over
export const OLD_STORAGE = { lang: 'pramaan.lang', session: 'pramaan.session' } as const;

export const DEMO = { project: 'shanti-a', sheets: ['P1', 'P2', 'P3', 'P4', 'D1'] } as const;
export const PLANT = { project: 'plant-sample', sheet: 'F3' } as const;
export const FIXTURE_MODEL = 'e2e-fixture';
/** The name of the picture saved from the virtual site (BRAND.slug, project id, spot). */
export const SAVED_VIEW = 'setout-shanti-a-P1.jpg';
