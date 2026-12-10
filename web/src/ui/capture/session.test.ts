import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FUSION } from '../../pose/fusion';
import type { Corners, Pose } from '../../../../shared/pose/pose';
import { type Lock, STATION_MIN_DEG, STATION_SAMPLES, emptyTally, finderSize, holdLeft, scaleCorners, stationOf, stationsSeen, tallyReading } from './session';

describe('the camera and pose loop, pure pieces', () => {
  it('turns the time since the code was seen into the seconds the sensors can still hold', () => {
    expect(holdLeft(0.6)).toBeCloseTo(FUSION.holdSeconds - 0.6, 10);
    expect(holdLeft(FUSION.holdSeconds + 5)).toBe(0);
  });

  it('gives the finder the stream at 1280 px on its longer side, or its own size when that is no more', () => {
    expect(finderSize(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(finderSize(2160, 3840)).toEqual({ width: 720, height: 1280 });
    expect(finderSize(1280, 720)).toEqual({ width: 1280, height: 720 });
    expect(finderSize(640, 480)).toEqual({ width: 640, height: 480 });
  });

  it('scales the corners found in the finder back to the stream', () => {
    const found: Corners = [
      [100, 50],
      [200, 50],
      [200, 150],
      [100, 150],
    ];
    expect(scaleCorners(found, 3)).toEqual([
      [300, 150],
      [600, 150],
      [600, 450],
      [300, 450],
    ]);
  });
});

/** A camera standing at (x, y, z) in the code's frame, looking along the identity: t = -R·place. */
const camera = (x: number, y: number, z: number): Pose => ({ r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [-x, -y, -z] });

describe('the station a camera stands at', () => {
  it('is 0 on the left, 1 on the right, and none within 8 degrees of straight on or on the centre line', () => {
    expect(stationOf({ r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0.4, 0, -1] })).toBe(0);
    expect(stationOf({ r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [-0.4, 0, -1] })).toBe(1);
    expect(stationOf(camera(-0.4, 0, 1))).toBe(0);
    expect(stationOf(camera(0.4, 0, 1))).toBe(1);
    expect(stationOf(camera(0.05, 0, 1))).toBeUndefined();
    expect(stationOf(camera(0, 0.5, 1))).toBeUndefined();
  });
});

describe('seven from each side', () => {
  it('counts seven readings per station and keeps no more', () => {
    const tally = emptyTally();
    for (let i = 0; i < 6; i++) expect(tallyReading(tally, 0, 1000 + i)).toBe(false);
    expect(tallyReading(tally, 0, 1006)).toBe(true);
    expect(stationsSeen(tally)).toEqual([true, false]);
    expect(tallyReading(tally, 0, 1007)).toBe(false);
    expect(tally.focals).toHaveLength(7);
    tallyReading(tally, 1, undefined);
    tallyReading(tally, undefined, 1000);
    expect(tally.focals).toHaveLength(7);
    expect(tally.counts).toEqual([7, 0]);
    for (let i = 0; i < 7; i++) tallyReading(tally, 1, 1100 + i);
    expect(stationsSeen(tally)).toEqual([true, true]);
    expect(tally.focals).toHaveLength(14);
  });
});

describe('the names', () => {
  it('holds the numbers, the report and the one Lock type', () => {
    expect(STATION_SAMPLES).toBe(7);
    expect(STATION_MIN_DEG).toBe(8);
    const source = readFileSync(new URL('./session.ts', import.meta.url), 'utf8');
    expect(source).not.toContain('focals.length >= 14');
    expect(source).toContain('onStations?.(');
    const l: import('./LiveBand').Lock = 'held' satisfies Lock;
    expect(l).toBe('held');
  });
});
