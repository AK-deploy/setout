import { describe, expect, it } from 'vitest';
import { itemsFromFindings } from './Marker';

describe('itemsFromFindings draws only what a finding has', () => {
  const base = { n: 3, label: 'Column C2', status: 'shifted' };
  it('gives a dimension only to a shifted finding that has an offset and a direction', () => {
    const [shifted] = itemsFromFindings([{ ...base, box: [0.1, 0.1, 0.2, 0.4], offsetCm: 30, direction: 'left' }]);
    expect(shifted).toMatchObject({ n: 3, offsetCm: 30, direction: 'left' });
    const [matched] = itemsFromFindings([{ ...base, status: 'as_designed', box: [0.1, 0.1, 0.2, 0.4], offsetCm: 30, direction: 'left' }]);
    expect(matched?.offsetCm).toBeUndefined();
    expect(matched?.direction).toBeUndefined();
  });
  it('takes the frame from the finding, else from the run mark, else draws none', () => {
    const marks = [{ n: 3, box: [0.5, 0.5, 0.6, 0.7] as [number, number, number, number], hull: [[0.5, 0.5], [0.6, 0.5], [0.6, 0.7]] as [number, number][] }];
    expect(itemsFromFindings([{ ...base, box: [0.1, 0.1, 0.2, 0.4] }], marks)[0]?.box).toEqual([0.1, 0.1, 0.2, 0.4]);
    expect(itemsFromFindings([base], marks)[0]?.box).toEqual([0.5, 0.5, 0.6, 0.7]);
    expect(itemsFromFindings([base])[0]?.box).toBeUndefined();
  });
});
