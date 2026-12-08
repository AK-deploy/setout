import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { standCamera } from './SitePicture';

const project = demoProject();
const sheet = (id: string) => {
  const a = project.anchors.find((x) => x.id === id);
  if (!a) throw new Error(`no sheet ${id}`);
  return a;
};

describe('standCamera', () => {
  it('stands where the sheet says', () => {
    const cam = standCamera(sheet('P1'), 760, 686);
    expect(cam.eye).toEqual([-4.5, 1.6, 21.5]);
    expect(cam.target).toEqual([5.4, 5.0, 4.5]);
    expect(() => standCamera(sheet('D1'), 760, 686)).toThrow('Sheet D1 has no standing place.');
  });

  it('uses the lens of the virtual site', () => {
    const p1 = sheet('P1');
    const deg = (w: number, h: number) => ((2 * Math.atan(h / 2 / (0.78 * Math.max(w, h)))) * 180) / Math.PI;
    expect(Math.abs(standCamera(p1, 1600, 1200).fovDeg - deg(1600, 1200))).toBeLessThan(1e-9);
    const upright = standCamera(p1, 900, 1600).fovDeg;
    expect(Math.abs(upright - ((2 * Math.atan(1600 / 2 / (0.78 * 1600))) * 180) / Math.PI)).toBeLessThan(1e-9);
  });
});
