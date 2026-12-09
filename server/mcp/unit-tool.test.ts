import { beforeAll, describe, expect, it } from 'vitest';
import type { BuyerRecords } from '../../shared/records.js';
import { REPLY_CH01, REPLY_CH02, REPLY_G01 } from '../../shared/unit/replies.js';
import { ModelCallError, type Provider } from '../ai/provider.js';
import { STORED, indiaDay } from '../limits.js';
import { PLANT_PROJECT_ID, jobRecords } from '../projects.js';
import { ScriptedProvider } from '../testing.js';
import { OUTPUTS } from './schemas.js';
import { unitSummary } from '../unit/view.js';
import { type TablePhoto, type TablePhotoName, noModel, plateProvider, tablePhoto } from '../unit/testing.js';
import { type Rig, SESSION, call, rig } from './testing.js';

/** check_unit_here: a unit check from one photograph, called the way an agent would. */

const photos = {} as Record<TablePhotoName, TablePhoto>;
beforeAll(async () => {
  for (const name of ['ch02-on-p1', 'empty-p3', 'no-sheet', 'g01-on-p1'] as const) photos[name] = await tablePhoto(name);
}, 120_000);

async function withRig<T>(options: Parameters<typeof rig>[0], run: (r: Rig) => Promise<T>): Promise<T> {
  const r = await rig(options);
  try {
    return await run(r);
  } finally {
    await r.close();
  }
}

const args = (name: TablePhotoName, more: Record<string, unknown> = {}) => ({
  session_id: SESSION,
  project_id: PLANT_PROJECT_ID,
  file_base64: photos[name].jpeg.toString('base64'),
  aim_point: photos[name].aim,
  ...more,
});

const OLDER = ['ask_element', 'check_site_photo', 'create_project', 'daily_report', 'draft_issue', 'find_elements', 'get_check', 'get_project', 'list_checks', 'list_projects', 'read_drawing', 'site_status'];

describe('check_unit_here', () => {
  it('is the thirteenth tool, listed as a spending tool, and the twelve older ones are still there', async () => {
    await withRig({ provider: plateProvider(REPLY_CH02) }, async (r) => {
      const { tools } = await r.client.listTools();
      expect(tools).toHaveLength(13);
      expect(tools.map((t) => t.name).sort()).toEqual([...OLDER, 'check_unit_here'].sort());
      const tool = tools.find((t) => t.name === 'check_unit_here');
      expect(tool?.title).toBe('Check a unit against the records, where it stands');
      expect(tool?.description).toBe('Check one photo of an equipment nameplate, taken with the printed floor sheet in view. Says which pad the phone is aimed at and whether this unit is planned there.');
      expect(tool?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true });
      const properties = Object.keys((tool?.inputSchema as { properties: Record<string, unknown> }).properties);
      expect(properties).toEqual(expect.arrayContaining(['session_id', 'project_id', 'file_base64', 'file_path', 'aim_point', 'aim_at', 'records', 'anchor_id', 'horizontal_fov_deg']));
      expect(properties.filter((p) => /room|pad_id|tag/.test(p))).toEqual([]);
    });
  });

  it('answers one photo with the view and the summary of the stored check', async () => {
    await withRig({ provider: plateProvider(REPLY_CH02) }, async (r) => {
      const { isError, data, summary } = await call(r.client, 'check_unit_here', args('ch02-on-p1'));
      expect(isError).toBe(false);
      expect(data.outcome).not.toBeNull();
      expect(data.plate.status).toBe('read');
      expect(data.place).toMatchObject({ status: 'placed', pad: 'P-1' });
      expect(summary).toBe(unitSummary(data as never));
      // The same record, read back over the web API, hands out the same view.
      const stored = await r.app.inject({ method: 'GET', url: `/api/unit-checks/${data.check_id}/tool-result`, headers: { 'x-session': SESSION } });
      expect(stored.statusCode).toBe(200);
      expect(stored.json()).toEqual(data);
    });
  }, 60_000);

  it('a repeat photo points at the first check, and its hand-off says the state read from that check', async () => {
    await withRig({ provider: plateProvider(REPLY_G01) }, async (r) => {
      const first = await call(r.client, 'check_unit_here', args('g01-on-p1'));
      const repeat = await call(r.client, 'check_unit_here', args('g01-on-p1'));
      expect(repeat.isError).toBe(false);
      expect(() => OUTPUTS.check_unit_here.result.parse(repeat.data)).not.toThrow();
      const drop = repeat.data.handoffs.find((h: { proposal: { kind: string } }) => h.proposal.kind === 'drop_off_not_free');
      expect(drop.proposal).toMatchObject({ same_as_check: first.data.check_id, approved: false, dismissed: false, withdrawn: false });
    });
  }, 60_000);

  it('asked about a pad: no plate is read, no model is called, and what is planned there is returned', async () => {
    const provider = plateProvider(REPLY_CH02);
    await withRig({ provider }, async (r) => {
      const { isError, data } = await call(r.client, 'check_unit_here', args('empty-p3', { aim_at: 'pad' }));
      expect(isError).toBe(false);
      expect(provider.documents).toHaveLength(0);
      expect(data.outcome).toBeNull();
      expect(data.plate.status).toBe('not_asked');
      expect(data.planned_here).not.toBeNull();
      expect(await r.store.used('checks', indiaDay(new Date()))).toBe(0);
      // It is stored without a model call, so it counts against the day's cap for such records.
      expect(await r.store.used(STORED, indiaDay(new Date()))).toBe(1);
    });
  }, 60_000);

  it('a check that asks no model is refused when the day’s cap for stored records is reached, and nothing is stored', async () => {
    await withRig({ provider: plateProvider(REPLY_CH02), env: { STORED_PER_DAY: '1' } }, async (r) => {
      expect((await call(r.client, 'check_unit_here', args('empty-p3', { aim_at: 'pad' }))).isError).toBe(false);
      const second = await call(r.client, 'check_unit_here', args('empty-p3', { aim_at: 'pad' }));
      expect(second.isError).toBe(true);
      expect(second.data.error).toEqual({ code: 'daily_cap', message: 'Today’s shared limit for saved checks and projects is used up. It resets at midnight IST.' });
      expect(await r.store.listUnitChecks(SESSION)).toHaveLength(1);
      // A check that asks the model has its own allowance.
      expect((await call(r.client, 'check_unit_here', args('ch02-on-p1'))).isError).toBe(false);
      expect(await r.store.used('checks', indiaDay(new Date()))).toBe(1);
      expect(await r.store.used(STORED, indiaDay(new Date()))).toBe(1);
    });
    // With no model connected every check is stored without one.
    await withRig({ provider: noModel, env: { STORED_PER_DAY: '1' } }, async (r) => {
      expect((await call(r.client, 'check_unit_here', args('ch02-on-p1'))).isError).toBe(false);
      expect((await call(r.client, 'check_unit_here', args('ch02-on-p1'))).data.error.code).toBe('daily_cap');
    });
  }, 60_000);

  it('a server with no model gives a part that is not assessed, not an error', async () => {
    await withRig({ provider: noModel }, async (r) => {
      const { isError, data } = await call(r.client, 'check_unit_here', args('ch02-on-p1'));
      expect(isError).toBe(false);
      expect(data.plate).toMatchObject({ status: 'not_assessed', reason: 'no_model' });
      expect(data.outcome).toBeNull();
      expect(await r.store.used('checks', indiaDay(new Date()))).toBe(0);
    });
  }, 60_000);

  it('a model that times out gives a part that is not assessed, not an error', async () => {
    const timeout = new ModelCallError('timeout', 'The model did not answer in time.', { seconds: 25 });
    const provider: Provider = new ScriptedProvider({ look: () => timeout, read: () => timeout });
    await withRig({ provider }, async (r) => {
      const { isError, data } = await call(r.client, 'check_unit_here', args('ch02-on-p1'));
      expect(isError).toBe(false);
      expect(data.plate).toMatchObject({ status: 'not_assessed', reason: 'timeout' });
      expect(data.place.status).toBe('placed');
    });
  }, 60_000);

  it('a picture with no sheet is an answer, cannot_place, not an error', async () => {
    await withRig({ provider: plateProvider(REPLY_CH01) }, async (r) => {
      const { isError, data } = await call(r.client, 'check_unit_here', args('no-sheet'));
      expect(isError).toBe(false);
      expect(data.outcome).toBe('cannot_place');
      expect(data.place.status).not.toBe('placed');
    });
  }, 60_000);

  it('with no model, the place half is still said, with its reason and no basis where no code gave a pose', async () => {
    await withRig({ provider: noModel }, async (r) => {
      const { isError, data, summary } = await call(r.client, 'check_unit_here', args('no-sheet'));
      expect(isError).toBe(false);
      expect(data.outcome).toBeNull();
      expect(data.plate.status).toBe('not_assessed');
      // Every key of the place is there, the new ones with it.
      expect(Object.keys(data.place).sort()).toEqual(
        ['basis', 'basis_text', 'carried_seconds', 'level', 'margin_m', 'margin_on_sheet_mm', 'model_calls', 'next_step', 'pad', 'pads', 'reason', 'reason_text', 'room', 'sheet', 'status'].sort(),
      );
      expect(data.place).toMatchObject({ status: 'cannot_place', reason: 'no_sheet_in_view', reason_text: 'No floor sheet is in this photo.', pads: [], basis_text: null });
      expect(data.sentence).toBe('Cannot place. No floor sheet is in this photo.');
      expect(summary).toMatch(/^Cannot place\. No floor sheet is in this photo\. Not assessed\. No AI model is connected\./);
      expect(summary).toBe(unitSummary(data as never));
      const stored = await r.app.inject({ method: 'GET', url: `/api/unit-checks/${data.check_id}/tool-result`, headers: { 'x-session': SESSION } });
      expect(stored.json()).toEqual(data);
    });
  }, 60_000);

  it('compares with records sent inline: a serial that is on no order is said so', async () => {
    const records = JSON.parse(JSON.stringify(jobRecords(PLANT_PROJECT_ID))) as BuyerRecords;
    const line = records.purchase_orders.flatMap((po) => po.lines).find((l) => l.serial === 'K24-07731');
    if (!line) throw new Error('the sample job has no line with serial K24-07731');
    line.serial = 'K24-O7731';
    await withRig({ provider: plateProvider(REPLY_CH02) }, async (r) => {
      const { isError, data } = await call(r.client, 'check_unit_here', args('ch02-on-p1', { records }));
      expect(isError).toBe(false);
      expect(data.outcome).toBe('on_no_order');
    });
  }, 60_000);

  it('refuses what is wrong, for free', async () => {
    await withRig({ provider: plateProvider(REPLY_CH02), env: { CHECKS_PER_DAY: '1' } }, async (r) => {
      const day = indiaDay(new Date());
      const unknown = await call(r.client, 'check_unit_here', args('ch02-on-p1', { project_id: 'nowhere-at-all' }));
      expect(unknown).toMatchObject({ isError: true, data: { error: { code: 'not_found' } } });
      const badSession = await call(r.client, 'check_unit_here', args('ch02-on-p1', { session_id: 'short' }));
      expect(badSession.data.error.code).toBe('invalid_session');
      const badRecords = await call(r.client, 'check_unit_here', args('ch02-on-p1', { records: { purchase_orders: 'x' } }));
      expect(badRecords).toMatchObject({ isError: true, data: { error: { code: 'bad_request' } } });
      expect(badRecords.data.error.message.length).toBeGreaterThan(5);
      const neither = await call(r.client, 'check_unit_here', { session_id: SESSION, project_id: PLANT_PROJECT_ID });
      expect(neither.data.error.code).toBe('bad_request');
      expect(await r.store.used('checks', day)).toBe(0);

      expect((await call(r.client, 'check_unit_here', args('ch02-on-p1'))).isError).toBe(false);
      expect(await r.store.used('checks', day)).toBe(1);
      const second = await call(r.client, 'check_unit_here', args('ch02-on-p1'));
      expect(second).toMatchObject({ isError: true, data: { error: { code: 'daily_cap' } } });
      // A question about a pad costs no check, even when the day's checks are used up.
      expect((await call(r.client, 'check_unit_here', args('empty-p3', { aim_at: 'pad' }))).isError).toBe(false);
    });
  }, 60_000);

  it('the server instructions say what the place and the model each do', async () => {
    await withRig({ provider: plateProvider(REPLY_CH02) }, async (r) => {
      expect(r.client.getInstructions()).toContain(
        'check_unit_here needs no room name. The place comes from the printed floor sheet in the photo, by geometry, with no model call. A model reads the plate characters and does nothing else. Code compares those characters with the records, character for character.',
      );
    });
  });
});
