import { describe, expect, it } from 'vitest';
import { clock, regionPx, shortHash, whenFull, whenShort } from './format';

const at = (h: number, m: number, day = 8) => new Date(2026, 11, day, h, m).toISOString();

describe('clock', () => {
  it('writes the 12-hour form', () => {
    expect(clock(at(15, 42))).toBe('3:42 pm');
    expect(clock(at(0, 5))).toBe('12:05 am');
    expect(clock(at(12, 0))).toBe('12:00 pm');
  });
});

describe('when', () => {
  const now = new Date(2026, 11, 8, 18, 0);
  it('says Today on the same day, in both languages', () => {
    expect(whenShort(at(16, 10), 'en', now)).toBe('Today 4:10 pm');
    expect(whenShort(at(16, 10), 'hi', now)).toBe('आज 4:10 pm');
  });
  it('gives the day and month on another day', () => {
    expect(whenShort(at(16, 10, 7), 'en', now)).not.toContain('Today');
    expect(whenShort(at(16, 10, 7), 'en', now)).toMatch(/^7 Dec 4:10 pm$/);
    expect(whenShort(at(16, 10, 7), 'hi', now)).not.toContain('आज');
  });
  it('holds the year and a comma before the time', () => {
    expect(whenFull(at(13, 51), 'en')).toBe('8 Dec 2026, 1:51 pm');
    expect(whenFull(at(13, 51), 'hi')).toContain('2026, 1:51 pm');
  });
});

describe('shortHash and regionPx', () => {
  it('shortens a 64-character hash to 8, an ellipsis and 8', () => {
    const h = 'a'.repeat(32) + 'b'.repeat(32);
    expect(shortHash(h)).toBe('aaaaaaaa…bbbbbbbb');
    expect(shortHash('abc')).toBe('abc');
  });
  it('rounds a box to whole pixels', () => {
    expect(regionPx([0.554375, 0.309167, 0.570625, 0.360833], 1600, 1200)).toEqual({ x0: 887, y0: 371, x1: 913, y1: 433 });
  });
});
