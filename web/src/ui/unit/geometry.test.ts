import { describe, expect, it } from 'vitest';
import { cropBox, cropSize, inCrop } from './geometry';

const near = (got: readonly number[], want: readonly number[]) => {
  expect(got).toHaveLength(want.length);
  got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 10));
};

describe('the plate crop', () => {
  it('grows the box by 15% of its width and height on each side', () => {
    near(cropBox([0.4, 0.4, 0.6, 0.5]), [0.37, 0.385, 0.63, 0.515]);
  });

  it('clamps a box at the edge of the picture', () => {
    near(cropBox([0, 0, 0.2, 0.1]), [0, 0, 0.23, 0.115]);
    near(cropBox([0.9, 0.95, 1, 1]), [0.885, 0.9425, 1, 1]);
    near(cropBox([0, 0, 1, 1]), [0, 0, 1, 1]);
  });

  it('places a box of the photo in fractions of the crop', () => {
    const plate: [number, number, number, number] = [0.4, 0.4, 0.6, 0.5];
    const inside = inCrop(plate, cropBox(plate));
    near(inside, [0.03 / 0.26, 0.015 / 0.13, 0.23 / 0.26, 0.115 / 0.13]);
    expect(inside[0]).toBeCloseTo(0.1153846, 6);
    expect(inside[1]).toBeCloseTo(0.1153846, 6);
    expect(inside[2]).toBeCloseTo(0.8846153, 6);
    expect(inside[3]).toBeCloseTo(0.8846153, 6);
  });

  it('takes the crop size from the stored photo and the plate box', () => {
    expect(cropSize({ width: 4000, height: 3000, plate: { box: [0.4, 0.4, 0.6, 0.5] } })).toEqual({ width: 1040, height: 390 });
    expect(cropSize({ width: 4000, height: 3000, plate: {} })).toEqual({ width: 4000, height: 3000 });
  });
});
