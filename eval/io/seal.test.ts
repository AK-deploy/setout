import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEAL_RULE } from '../core/case.js';
import { SealFileSchema } from '../core/seal.js';
import { MANIFEST, SEAL_FILE, manifestText, seal, sha256, splitPlan, verifySealed } from './seal.js';

let root: string;
const all = () => join(root, 'eval/cases/all');
const NOW = new Date('2026-12-11T09:00:00.000Z');

const RENDER = {
  seed: 1,
  group: 'planned',
  box: { label: 'CH-02', size: [1, 1, 1], x: 0, z: 0, alongZ: false },
  view: { onTableM: 1, elevationDeg: 40, azimuthDeg: 0, rollDeg: 0, width: 800, height: 600, focal35: 26 },
};
const S2 = (id: string) => ({ id, unit: 'CH-02', true_place: 'P-1', true_spot_mm: [69, 63], render: RENDER });
const S3 = (id: string) => ({
  id,
  unit: 'CH-02',
  true_place: 'P-1',
  true_spot_mm: [69, 63],
  plate_text: ['WC-350-A', 'K24-07731'],
  plate_text_again: ['WC-350-A', 'K24-07731'],
  plate_kind: 'printed',
  true_record: 'PO 1045 line 3, CH-02',
});

const put = (name: string, content: unknown) =>
  writeFile(join(all(), name), typeof content === 'string' ? content : JSON.stringify(content));

async function fill(): Promise<void> {
  for (let n = 1; n <= 4; n++) {
    await put(`S1-P${n}.json`, { id: `S1-P${n}`, view: `P${n}` });
    const two = `S2-00${n}`;
    const three = `S3-00${n}`;
    await put(`${two}.json`, S2(two));
    await put(`${two}.jpg`, `picture ${two}`);
    await put(`${three}.json`, S3(three));
    await put(`${three}.jpg`, `picture ${three}`);
    await put(`${three}-plate.jpg`, `plate ${three}`);
  }
}

const names = async (dir: string) => (await readdir(join(root, dir))).sort();
const SEALED_FILES = [
  'S1-P2.json',
  'S1-P3.json',
  'S2-002.jpg',
  'S2-002.json',
  'S2-003.jpg',
  'S2-003.json',
  'S3-002-plate.jpg',
  'S3-002.jpg',
  'S3-002.json',
  'S3-003-plate.jpg',
  'S3-003.jpg',
  'S3-003.json',
];

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'eval-seal-'));
  await mkdir(all(), { recursive: true });
  await fill();
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('seal', () => {
  it('splits by the rule', async () => {
    const done = await seal(root, NOW);
    expect(await names('eval/sealed')).toEqual([...SEALED_FILES].sort());
    expect(await names('eval/cases/open')).toEqual(
      [
        'S1-P1.json',
        'S1-P4.json',
        'S2-001.jpg',
        'S2-001.json',
        'S2-004.jpg',
        'S2-004.json',
        'S3-001-plate.jpg',
        'S3-001.jpg',
        'S3-001.json',
        'S3-004-plate.jpg',
        'S3-004.jpg',
        'S3-004.json',
      ].sort(),
    );
    expect(await names('eval/cases/all')).toEqual([]);
    expect(done.moved).toBe(24);
  });

  it('writes the manifest the shell commands write', async () => {
    await seal(root, NOW);
    const text = await readFile(join(root, MANIFEST), 'utf8');
    const lines = text.split('\n');
    expect(lines.pop()).toBe('');
    expect(lines).toHaveLength(SEALED_FILES.length);
    const paths = lines.map((line) => line.slice(66));
    expect(paths).toEqual([...paths].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))));
    for (const line of lines) expect(line).toMatch(/^[0-9a-f]{64} {2}eval\/sealed\/S/);
    const line = lines.find((l) => l.endsWith('eval/sealed/S3-002.jpg'))!;
    expect(line.slice(0, 64)).toBe(sha256(await readFile(join(root, 'eval/sealed/S3-002.jpg'))));
    expect(await manifestText(root)).toBe(text);
    const file = JSON.parse(await readFile(join(root, SEAL_FILE), 'utf8'));
    expect(file.manifestSha256).toBe(sha256(await readFile(join(root, MANIFEST))));
  });

  it('says the rule it used', async () => {
    await seal(root, NOW);
    const file = SealFileSchema.parse(JSON.parse(await readFile(join(root, SEAL_FILE), 'utf8')));
    expect(file.rule).toBe(SEAL_RULE);
    expect(file.sealedAt).toBe(NOW.toISOString());
    expect(file.sealed).toEqual({ S1: 2, S2: 2, S3: 2 });
    expect(file.open).toEqual({ S1: 2, S2: 2, S3: 2 });
  });

  it('will not seal twice', async () => {
    await seal(root, NOW);
    await put('S3-005.json', S3('S3-005'));
    await put('S3-005.jpg', 'x');
    await put('S3-005-plate.jpg', 'x');
    await expect(seal(root, NOW)).rejects.toThrow(/Already sealed/);
    expect(await names('eval/cases/all')).toEqual(['S3-005-plate.jpg', 'S3-005.jpg', 'S3-005.json']);
    expect(await names('eval/sealed')).toHaveLength(SEALED_FILES.length);
  });

  it('will not seal a set with a fault in it', async () => {
    const before = await names('eval/cases/all');
    await put('S3-002.json', { ...S3('S3-002'), plate_text_again: ['WC-350-A', 'K24-07732'] });
    await expect(seal(root, NOW)).rejects.toThrow(/S3-002/);
    await put('S3-002.json', S3('S3-002'));

    await rm(join(all(), 'S3-003-plate.jpg'));
    await expect(seal(root, NOW)).rejects.toThrow(/S3-003-plate\.jpg/);
    await put('S3-003-plate.jpg', 'plate');

    await put('notes.txt', 'a note');
    await expect(seal(root, NOW)).rejects.toThrow(/notes\.txt/);
    await rm(join(all(), 'notes.txt'));

    expect(await names('eval/cases/all')).toEqual(before);
    await expect(readdir(join(root, 'eval/sealed'))).rejects.toThrow();
    await expect(readFile(join(root, MANIFEST))).rejects.toThrow();
  });

  it('proves the sealed half later', async () => {
    await seal(root, NOW);
    expect(await verifySealed(root)).toEqual({ ok: true, problems: [] });

    const picture = join(root, 'eval/sealed/S3-002.jpg');
    const bytes = await readFile(picture);
    await writeFile(picture, `${bytes.toString()}!`);
    const changed = await verifySealed(root);
    expect(changed.ok).toBe(false);
    expect(changed.problems.join(' ')).toContain('eval/sealed/S3-002.jpg');
    await writeFile(picture, bytes);

    await writeFile(join(root, 'eval/sealed/S2-009.json'), '{}');
    const added = await verifySealed(root);
    expect(added.ok).toBe(false);
    expect(added.problems.join(' ')).toContain('eval/sealed/S2-009.json');
    await rm(join(root, 'eval/sealed/S2-009.json'));

    const file = JSON.parse(await readFile(join(root, SEAL_FILE), 'utf8'));
    await writeFile(join(root, SEAL_FILE), JSON.stringify({ ...file, manifestSha256: 'a'.repeat(64) }));
    const edited = await verifySealed(root);
    expect(edited.ok).toBe(false);
    expect(edited.problems.join(' ')).toContain('hash differs');
  });

  it('says when nothing was sealed', async () => {
    const r = await verifySealed(root);
    expect(r.ok).toBe(false);
    expect(r.problems.join(' ')).toContain(MANIFEST);
  });

  it('only looks, with --check', async () => {
    const before = await names('eval/cases/all');
    const plan = await splitPlan(root);
    expect(plan.problems).toEqual([]);
    expect(plan.sealed).toEqual(['S1-P2', 'S1-P3', 'S2-002', 'S2-003', 'S3-002', 'S3-003']);
    expect(plan.open).toEqual(['S1-P1', 'S1-P4', 'S2-001', 'S2-004', 'S3-001', 'S3-004']);
    expect(await names('eval/cases/all')).toEqual(before);
    await expect(readdir(join(root, 'eval/sealed'))).rejects.toThrow();
    await expect(readdir(join(root, 'eval/cases/open'))).rejects.toThrow();
  });
});
