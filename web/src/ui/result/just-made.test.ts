import { describe, expect, it } from 'vitest';
import { justMade, rememberJustMade } from './just-made';

describe('what was just made', () => {
  it('is returned for the id it was remembered for and for no other', () => {
    rememberJustMade('run-a', { notJudged: { hidden: 2, leftOut: 1 } });
    expect(justMade('run-a')).toEqual({ notJudged: { hidden: 2, leftOut: 1 } });
    expect(justMade('run-b')).toBeUndefined();
  });
});
