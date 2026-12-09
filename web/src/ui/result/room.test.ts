import { describe, expect, it } from 'vitest';
import { pictureHeight } from './room';

describe('the height of the phone picture', () => {
  it('is never under 250', () => {
    expect(pictureHeight(180)).toBe(250);
    expect(pictureHeight(-40)).toBe(250);
  });

  it('is the room that is left, rounded down', () => {
    expect(pictureHeight(282.6)).toBe(282);
  });

  it('is never over 400', () => {
    expect(pictureHeight(500)).toBe(400);
  });

  it('takes the limits it is given', () => {
    expect(pictureHeight(100, 120, 300)).toBe(120);
    expect(pictureHeight(900, 120, 300)).toBe(300);
  });
});
