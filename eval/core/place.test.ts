import { describe, expect, it } from 'vitest';
import type { CannotPlace, Placed } from '../../shared/place/place.js';
import { CANNOT_PLACE_REASONS } from '../../shared/place/place.js';
import {
  codeMmFromOutlineMm,
  countPlacement,
  distanceMm,
  outlineMmFromModel,
  readPlaceAnswer,
} from './place.js';

const print = {
  outline: { x: 28.5, y: 15, width: 240, height: 180 },
  code: { x: 198.5, y: 120, width: 60, height: 60 },
};

function placed(padId?: string): Placed {
  return {
    status: 'placed',
    basis: 'placed_by_geometry',
    sheet: 'Level 3',
    level: 3,
    ...(padId ? { pad: { id: padId, level: 3 } } : {}),
    aimAt: 'pad',
  };
}

function refused(reason: CannotPlace['reason']): CannotPlace {
  return { status: 'cannot_place', reason };
}

describe('placement count', () => {
  it('a named pad is right only when it is the true one', () => {
    expect(countPlacement('P-1', placed('P-1'))).toBe('right');
    for (const truth of ['P-3', 'none', 'line', 'no_sheet']) expect(countPlacement(truth, placed('P-1'))).toBe('wrong');
  });

  it('on no pad is a stated place', () => {
    expect(countPlacement('none', placed())).toBe('right');
    expect(countPlacement('P-1', placed())).toBe('wrong');
    expect(countPlacement('line', placed())).toBe('wrong');
  });

  it('a refusal is never right or wrong', () => {
    for (const reason of CANNOT_PLACE_REASONS) {
      for (const truth of ['P-1', 'line', 'no_sheet']) expect(countPlacement(truth, refused(reason))).toBe('cannot_place');
    }
  });
});

describe('the two frames', () => {
  it("brings the ruler's frame to the code's frame", () => {
    expect(codeMmFromOutlineMm(print, [69, 63])).toEqual([-101, 12]);
    expect(codeMmFromOutlineMm(print, [200, 45])).toEqual([30, 30]);
  });

  it("writes a model point in the ruler's frame", () => {
    expect(outlineMmFromModel({ outline: print.outline, scale: 50 }, 3.45, 5.85)).toEqual([69, 63]);
    expect(outlineMmFromModel({ outline: print.outline, scale: 50 }, 0, 9)).toEqual([0, 0]);
  });

  it('measures the distance on the table', () => {
    expect(distanceMm(print, [69, 63], [-98, 16])).toBe(5);
  });
});

describe('reading a body', () => {
  it('will not read what is not a place answer', () => {
    expect(readPlaceAnswer({})).toBeUndefined();
    expect(readPlaceAnswer({ place: { status: 'ok' } })).toBeUndefined();
    expect(readPlaceAnswer(null)).toBeUndefined();
    expect(readPlaceAnswer('placed')).toBeUndefined();
  });

  it('reads a placed answer and a refusal', () => {
    const body = { place: { status: 'cannot_place', reason: 'no_code' } };
    expect(readPlaceAnswer(body)).toBe(body);
    const ok = { place: placed('P-1') };
    expect(readPlaceAnswer(ok)).toBe(ok);
  });
});
