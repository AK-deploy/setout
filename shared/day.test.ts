import { describe, expect, it } from 'vitest';
import { isRealDay } from './day.js';

describe('isRealDay', () => {
  it('accepts a day the calendar has', () => {
    expect(isRealDay('2026-12-09')).toBe(true);
    expect(isRealDay('2028-02-29')).toBe(true);
  });
  it('refuses a day it does not have, and any other form', () => {
    for (const day of ['2026-02-31', '2026-13-45', '2026-00-10', '2027-02-29', '2026-1-1', '', 'tomorrow']) expect(isRealDay(day)).toBe(false);
  });
});
