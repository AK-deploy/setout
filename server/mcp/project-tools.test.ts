import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { DEMO_SPEC } from '../../shared/demo.js';
import type { Provider } from '../ai/provider.js';
import { STORED, indiaDay } from '../limits.js';
import { ScriptedProvider } from '../testing.js';
import { type Rig, SESSION, call, rig } from './testing.js';

/** No model is connected: every call fails, so a test that reaches the model shows it. */
const noModel: Provider = {
  mode: 'standin',
  model: 'none',
  look: async () => {
    throw new Error('no model');
  },
  text: async () => {
    throw new Error('no model');
  },
  read: async () => {
    throw new Error('no model');
  },
};

/** The tools that start a project: read a 2D drawing, then make the project from its numbers. */

const v = (value: unknown, read_as: string, confidence = 0.95) => ({ value, read_as, confidence });
const SHEET = {
  title: 'Sai Heights, Wing B',
  units: 'mm',
  bays_along_numbers: [v(3600, '3600'), v(4200, '4200'), v(3600, '3600')],
  bays_along_letters: [v(4000, '4000'), v(4500, '4500')],
  overall_along_numbers: v(11400, '11400'),
  overall_along_letters: v(8500, '8500'),
  storeys: v(4, 'G+3'),
  storey_height: v(3000, '3000'),
  column_width: v(230, '230'),
  column_depth: v(450, '450'),
  concrete_grade: v('M25', 'M25'),
  could_not_read: ['slab thickness'],
};
const reader = (answer: unknown = SHEET) => new ScriptedProvider({ look: () => ({}), read: () => answer });
const png = async () => (await sharp({ create: { width: 600, height: 400, channels: 3, background: '#ffffff' } }).png().toBuffer()).toString('base64');

let open: Rig | undefined;
afterEach(async () => {
  await open?.close();
  open = undefined;
});

describe('read_drawing', () => {
  it('returns each value with the text it was read from, and sets confidence by what code could check', async () => {
    open = await rig({ provider: reader() });
    const { isError, data, summary } = await call(open.client, 'read_drawing', { file_base64: await png() });
    expect(isError).toBe(false);
    const field = (key: string) => data.fields.find((f: { key: string }) => f.key === key);
    expect(field('bays_along_numbers_mm')).toMatchObject({ value: '3600, 4200, 3600', read_as: '3600 · 4200 · 3600', trust: 'checked' });
    expect(field('storeys')).toMatchObject({ value: '4', read_as: 'G+3', trust: 'read' });
    expect(data.missing.map((m: { key: string }) => m.key)).toContain('slab_mm');
    expect(data).toMatchObject({ needs_review: false, confidence: 0.9, confidence_band: 'high', handoff: null, title: 'Sai Heights, Wing B' });
    expect(data.confidence_basis).toMatch(/add up to the overall dimensions/);
    expect(data.sources).toEqual([{ type: 'drawing_file', sha256: expect.stringMatching(/^[0-9a-f]{64}$/), kind: 'picture', bytes: expect.any(Number) }]);
    expect(summary).toMatch(/“Sai Heights, Wing B”\. \d+ values read, 0 to check/);
  });

  it('hands off to a person when a value does not match its own quote or the bays do not add up', async () => {
    open = await rig({ provider: reader({ ...SHEET, bays_along_numbers: [v(3600, '3600'), v(4200, '4200')], concrete_grade: v('M40', 'M25') }) });
    const { data } = await call(open.client, 'read_drawing', { file_base64: await png() });
    expect(data).toMatchObject({ needs_review: true, confidence: 0.4, confidence_band: 'low' });
    expect(data.handoff.ask).toMatch(/Compare the values marked unsure/);
    expect(data.fields.find((f: { key: string }) => f.key === 'concrete_grade')).toMatchObject({ value: 'M25', trust: 'unsure' });
  });

  it('gives lower confidence when the sheet has no overall dimension to check against', async () => {
    open = await rig({ provider: reader({ ...SHEET, overall_along_numbers: null, overall_along_letters: null }) });
    const { data } = await call(open.client, 'read_drawing', { file_base64: await png() });
    expect(data).toMatchObject({ needs_review: false, confidence: 0.7, confidence_band: 'medium' });
  });

  it('refuses a file that is not a drawing, a missing file, and both forms at once', async () => {
    open = await rig({ provider: reader() });
    const notADrawing = await call(open.client, 'read_drawing', { file_base64: Buffer.from('hello').toString('base64') });
    expect(notADrawing).toMatchObject({ isError: true, data: { error: { code: 'bad_request' } } });
    expect((await call(open.client, 'read_drawing', {})).data.error.message).toMatch(/Send the file/);
    expect((await call(open.client, 'read_drawing', { file_base64: 'aGk=', file_path: '/tmp/x' })).data.error.message).toMatch(/not both/);
    // Nothing above reached the model or the daily cap.
    expect((open.provider as ScriptedProvider).documents).toHaveLength(0);
  });

  it('reads a file by path only when the server is local to the caller', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'pramaan-'));
    const file = path.join(dir, 'sheet.pdf');
    await writeFile(file, '%PDF-1.7 pretend');
    open = await rig({ provider: reader() });
    const remote = await call(open.client, 'read_drawing', { file_path: file });
    expect(remote.data.error.message).toMatch(/base64 only/);
    await open.close();
    open = await rig({ provider: reader(), deps: { localFiles: true } });
    const local = await call(open.client, 'read_drawing', { file_path: file });
    expect(local.isError).toBe(false);
    expect(local.data.sources[0]).toMatchObject({ kind: 'pdf' });
    expect((await call(open.client, 'read_drawing', { file_path: path.join(dir, 'nope.pdf') })).data.error.code).toBe('bad_request');
  });

  it('says so when no model is connected, and when the daily cap is used up', async () => {
    open = await rig({ provider: noModel });
    expect((await call(open.client, 'read_drawing', { file_base64: await png() })).data.error).toEqual({ code: 'no_model', message: 'No AI model is connected. Set MODEL_PROVIDER and its key, or type the values in to create_project.' });
    await open.close();
    open = await rig({ provider: reader(), env: { TEXT_PER_DAY: '1' } });
    expect((await call(open.client, 'read_drawing', { file_base64: await png() })).isError).toBe(false);
    expect((await call(open.client, 'read_drawing', { file_base64: await png() })).data.error.code).toBe('daily_cap');
  });
});

describe('create_project', () => {
  const grid = { name: 'Sai Heights, Wing B', place: 'Wakad, Pune', bays_along_numbers_mm: [3600, 4200, 3600], bays_along_letters_mm: [4000, 4500], storeys: 4, cast_storeys: 2, columns_above: true, brickwork_storeys: 1, sheets: [{ column: 'b2', face: 'east', height_mm: 1200 }] };

  it('builds the frame from the grid and returns it as get_project does', async () => {
    open = await rig();
    const { isError, data, summary } = await call(open.client, 'create_project', grid);
    expect(isError).toBe(false);
    expect(data.project_id).toMatch(/^[a-z0-9]{8}$/);
    expect(data).toMatchObject({ name: 'Sai Heights, Wing B', place: 'Wakad, Pune', origin: 'stored', sheets: `/sheets/${data.project_id}` });
    expect(data.grid.numbered.map((g: { offset_m: number }) => g.offset_m)).toEqual([0, 3.6, 7.8, 11.4]);
    expect(data.anchors.map((a: { anchor_id: string }) => a.anchor_id)).toEqual(['P1', 'D1']);
    expect(data.anchors[0].where).toMatch(/On column B2, side face towards the last numbered grid/);
    expect(data.element_counts.column).toBe(36);
    expect(summary).toMatch(/Created Sai Heights, Wing B/);
    // It is a real project: the other tools and the web app can open it.
    const again = await call(open.client, 'get_project', { project_id: data.project_id });
    expect(again.data.elements_total).toBe(data.elements_total);
    expect((await open.app.inject({ url: `/api/projects/${data.project_id}` })).statusCode).toBe(200);
  });

  it('counts each new project against the day’s shared cap for records stored without a model, and a refused one not at all', async () => {
    open = await rig({ env: { STORED_PER_DAY: '1' } });
    const day = indiaDay(new Date());
    expect((await call(open.client, 'create_project', { ...grid, bays_along_numbers_mm: [400] })).isError).toBe(true);
    expect(await open.store.used(STORED, day)).toBe(0);
    expect((await call(open.client, 'create_project', grid)).isError).toBe(false);
    expect(await open.store.used(STORED, day)).toBe(1);
    const second = await call(open.client, 'create_project', grid);
    expect(second.isError).toBe(true);
    expect(second.data.error).toEqual({ code: 'daily_cap', message: 'Today’s shared limit for saved checks and projects is used up. It resets at midnight IST.' });
    expect(await open.store.listProjects()).toHaveLength(1);
    // The same cap as the HTTP API's: a project made there is refused too.
    const viaHttp = await open.app.inject({ method: 'POST', url: '/api/projects', headers: { 'x-session': SESSION }, payload: { name: 'Test block', place: 'Indore', spec: DEMO_SPEC, anchors: [{ node: 'B2', face: 'south', height: 1.2 }] } });
    expect(viaHttp.statusCode).toBe(429);
    expect(viaHttp.json().error).toBe('daily_cap');
  });

  it('refuses numbers that cannot make a building, in plain words', async () => {
    open = await rig();
    expect((await call(open.client, 'create_project', { ...grid, bays_along_numbers_mm: [400] })).data.error).toMatchObject({ code: 'bad_request', message: expect.stringMatching(/Bay width must be between/) });
    expect((await call(open.client, 'create_project', { ...grid, cast_storeys: 9 })).data.error.message).toMatch(/Cast storeys/);
    expect((await call(open.client, 'create_project', { ...grid, sheets: [{ column: 'Z9' }] })).data.error.message).toMatch(/no column Z9/);
    expect(await open.store.listProjects()).toHaveLength(0);
  });
});
