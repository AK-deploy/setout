import { beforeAll, describe, expect, it } from 'vitest';
import { DEMO_DEFECTS, applyDefects, demoProject } from '../../shared/demo.js';
import { standCamera, syntheticPhoto } from '../render/synthetic.js';
import { jpeg } from '../testing.js';
import { type Rig, SESSION, OTHER, call, rig, scripted } from './testing.js';

/** check_site_photo: a check from one photograph, called the way an agent would. */

const project = demoProject();
let photo: string;
beforeAll(async () => {
  // The demo site as it was put up, seen from the gate with sheet P1 in view. Drawn by code.
  const anchor = project.anchors[0];
  if (!anchor) throw new Error('no anchor');
  const shot = await syntheticPhoto({ project, built: applyDefects(project.elements, DEMO_DEFECTS), camera: standCamera(anchor, 1600, 1200) });
  photo = shot.jpeg.toString('base64');
}, 60_000);

async function withRig<T>(options: Parameters<typeof rig>[0], run: (r: Rig) => Promise<T>): Promise<T> {
  const r = await rig(options);
  try {
    return await run(r);
  } finally {
    await r.close();
  }
}

describe('check_site_photo', () => {
  it('places the camera from the code, judges what is in view, and stores the check for the session', async () => {
    // The scripted model sees one planted defect on both looks and passes the rest.
    await withRig({ provider: scripted({ 'COL-S2-B3': { status: 'missing', confidence: 0.9, note: 'open space, no column' } }) }, async (r) => {
      const { isError, data, summary } = await call(r.client, 'check_site_photo', { session_id: SESSION, project_id: 'shanti-a', file_base64: photo });
      expect(isError).toBe(false);
      expect(data.pose).toMatchObject({ anchor_id: 'P1', corners_refined: true, focal_source: 'default' });
      expect(data.pose.distance_m).toBeCloseTo(1.643, 1);
      expect(data.pose.outline_error_cm).toBeGreaterThan(0);
      expect(data.pose.note.length).toBeGreaterThan(20);
      expect(data.counts.findings).toBeGreaterThan(40);
      // Only what needs attention is spelled out by default: the missing column, with its sources.
      const column = data.findings.find((f: { element_id: string }) => f.element_id === 'COL-S2-B3');
      expect(column).toMatchObject({ status: 'missing', severity: 'high', second_look: 'agreed' });
      expect(column.handoff.ask).toMatch(/Confirm Column B3/);
      expect(column.sources.map((s: { type: string }) => s.type).sort()).toEqual(['drawing_schedule', 'site_photo']);
      expect(summary).toMatch(/Camera placed from sheet P1, 1\.6\d m away/);
      // It is a stored check: the same session can read it back, another cannot.
      const again = await call(r.client, 'get_check', { session_id: SESSION, check_id: data.check_id });
      expect(again.data.counts).toEqual(data.counts);
      expect((await call(r.client, 'get_check', { session_id: OTHER, check_id: data.check_id })).data.error.code).toBe('not_found');
      expect((await call(r.client, 'site_status', { session_id: SESSION, project_id: 'shanti-a' })).isError).toBe(false);
    });
  }, 60_000);

  it('refuses a photo it cannot place, without spending quota, and says what to do', async () => {
    await withRig({ env: { CHECKS_PER_DAY: '1' } }, async (r) => {
      const blank = (await jpeg(1200, 900)).toString('base64');
      const none = await call(r.client, 'check_site_photo', { session_id: SESSION, project_id: 'shanti-a', file_base64: blank });
      expect(none).toMatchObject({ isError: true, data: { error: { code: 'photo_refused' } } });
      expect(none.data.error.message).toMatch(/^no_code: No QR sheet was found/);
      const wrongSheet = await call(r.client, 'check_site_photo', { session_id: SESSION, project_id: 'shanti-a', file_base64: photo, anchor_id: 'P3' });
      expect(wrongSheet.data.error.code).toBe('photo_refused');
      expect((await call(r.client, 'check_site_photo', { session_id: SESSION, project_id: 'nope', file_base64: photo })).data.error.code).toBe('not_found');
      expect((await call(r.client, 'check_site_photo', { session_id: 'short', project_id: 'shanti-a', file_base64: photo })).data.error.code).toBe('invalid_session');
      expect((await call(r.client, 'check_site_photo', { session_id: SESSION, project_id: 'shanti-a', file_base64: Buffer.from('not a picture').toString('base64') })).data.error.code).toBe('bad_request');
      // None of those counted: the one check the day allows is still there, and then it is used up.
      expect((await call(r.client, 'check_site_photo', { session_id: SESSION, project_id: 'shanti-a', file_base64: photo, scope: 'safety' })).isError).toBe(false);
      expect((await call(r.client, 'check_site_photo', { session_id: SESSION, project_id: 'shanti-a', file_base64: photo })).data.error.code).toBe('daily_cap');
    });
  }, 60_000);
});
