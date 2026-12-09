import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PURGE_MARKER, purgeIfDue } from './retention.js';

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true })));
});

async function rig(days = 30) {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'retention-'));
  dirs.push(dataDir);
  const cuts: string[] = [];
  let clock = new Date('2026-12-09T06:00:00.000Z');
  const store = {
    purge: async (cut: Date) => {
      cuts.push(cut.toISOString());
      return 7;
    },
  };
  const deps = { store, dataDir, retentionDays: days, now: () => clock };
  return { deps, cuts, dataDir, at: (iso: string) => (clock = new Date(iso)) };
}

describe('the purge, at most once a day', () => {
  it('runs the first time, with the cut the retention gives, and writes when it began', async () => {
    const { deps, cuts, dataDir } = await rig(30);
    expect(await purgeIfDue(deps)).toEqual({ ran: true, purged: 7 });
    expect(cuts).toEqual(['2026-11-09T06:00:00.000Z']);
    expect(JSON.parse(await readFile(path.join(dataDir, PURGE_MARKER), 'utf8'))).toEqual({ at: '2026-12-09T06:00:00.000Z' });
  });

  it('does not run again within a day, however often it is asked, and runs again after a day', async () => {
    const { deps, cuts, at } = await rig();
    await purgeIfDue(deps);
    at('2026-12-09T06:00:05.000Z');
    expect(await purgeIfDue(deps)).toEqual({ ran: false, lastAt: '2026-12-09T06:00:00.000Z' });
    at('2026-12-10T05:59:59.000Z');
    expect(await purgeIfDue(deps)).toEqual({ ran: false, lastAt: '2026-12-09T06:00:00.000Z' });
    expect(cuts).toHaveLength(1);
    at('2026-12-10T06:00:00.000Z');
    expect(await purgeIfDue(deps)).toEqual({ ran: true, purged: 7 });
    expect(cuts).toHaveLength(2);
  });

  it('a second server on the same data folder does not walk it again', async () => {
    const first = await rig();
    await purgeIfDue(first.deps);
    const walked: Date[] = [];
    const second = { ...first.deps, store: { purge: async (cut: Date) => walked.push(cut) } };
    expect((await purgeIfDue(second)).ran).toBe(false);
    expect(walked).toEqual([]);
  });

  it('writes the marker before the walk, so a walk that fails is not started again by every start', async () => {
    const { deps, dataDir } = await rig();
    let markerAtWalk: string | undefined;
    const failing = {
      ...deps,
      store: {
        purge: async () => {
          markerAtWalk = await readFile(path.join(dataDir, PURGE_MARKER), 'utf8');
          throw new Error('the walk failed');
        },
      },
    };
    await expect(purgeIfDue(failing)).rejects.toThrow('the walk failed');
    expect(markerAtWalk).toBe('{"at":"2026-12-09T06:00:00.000Z"}');
    expect((await purgeIfDue(deps)).ran).toBe(false);
  });

  it('runs when the marker holds no time, or a time that has not come yet', async () => {
    const { deps, dataDir, cuts } = await rig();
    await writeFile(path.join(dataDir, PURGE_MARKER), 'not json');
    expect((await purgeIfDue(deps)).ran).toBe(true);
    await writeFile(path.join(dataDir, PURGE_MARKER), JSON.stringify({ at: '2027-01-01T00:00:00.000Z' }));
    expect((await purgeIfDue(deps)).ran).toBe(true);
    await writeFile(path.join(dataDir, PURGE_MARKER), JSON.stringify({ at: 5 }));
    expect((await purgeIfDue(deps)).ran).toBe(true);
    expect(cuts).toHaveLength(3);
  });
});
