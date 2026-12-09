import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { type V3, mul3, mulVec, transpose3 } from '../../../../shared/pose/linalg';
import { FLAT_TURN, type PlaceCamera, flatFrame } from '../../../../shared/place/flat';
import { jobProject } from '../../../../shared/place/job';
import type { Placed } from '../../../../shared/place/place';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { type Corners, type Intrinsics, type Pose, codeCorners, project as projectPoint } from '../../../../shared/pose/pose';
import type { Anchor, Project } from '../../../../shared/types';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { coverPoint, floorElements, livePlace, tagAim, tagsOf } from './live';
import { UnitsLive } from './UnitsLive';

vi.mock('../../lib/project', async (original) => {
  const real = await original<typeof import('../../lib/project')>();
  const { jobProject: plant } = await import('../../../../shared/place/job');
  const { SAMPLE_JOB: job } = await import('../../../../shared/place/sample');
  return { ...real, useProject: () => ({ state: 'ready', project: plant(job) }) };
});

const project: Project = jobProject(SAMPLE_JOB);
const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;
const FLOOR = project.levels[3] as number;
const W = 1600;
const H = 1200;
const K: Intrinsics = { f: 0.78 * W, cx: W / 2, cy: H / 2 };
const frame = flatFrame(f3, project);

/** A level camera at `eye` looking at `target`, y up, in model metres. */
function lookAt(eye: V3, target: V3): PlaceCamera {
  const fwd: V3 = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const fl = Math.hypot(...fwd);
  const z: V3 = [fwd[0] / fl, fwd[1] / fl, fwd[2] / fl];
  const xl = Math.hypot(z[2], z[0]);
  const x: V3 = [-z[2] / xl, 0, z[0] / xl];
  const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const t: V3 = [-(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]), -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]), -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2])];
  return { r: [...x, ...y, ...z], t, f: K.f, cx: K.cx, cy: K.cy };
}

/** The pose (code to camera, metres on the paper) of a camera `dist` metres from `target`, `elevation` degrees up, on the side `from`. */
function poseAimedAt(target: V3, elevation: number, from: [number, number], dist = 30): Pose {
  const a = (elevation * Math.PI) / 180;
  const hl = Math.hypot(from[0], from[1]);
  const eye: V3 = [target[0] + (dist * Math.cos(a) * from[0]) / hl, target[1] + dist * Math.sin(a), target[2] + (dist * Math.cos(a) * from[1]) / hl];
  const cam = lookAt(eye, target);
  const ro = mulVec(cam.r, frame.origin);
  return { r: mul3(cam.r, transpose3(FLAT_TURN)), t: [(cam.t[0] + ro[0]) / frame.scale, (cam.t[1] + ro[1]) / frame.scale, (cam.t[2] + ro[2]) / frame.scale] };
}

function liveFrame(pose: Pose, calibrated: boolean) {
  const corners = codeCorners(f3.codeSize).map((p) => projectPoint(pose, K, p)) as Corners;
  return { width: W, height: H, pose, k: K, corners, calibrated };
}

const top = (x: number, z: number, height: number): V3 => [x, FLOOR + height, z];

describe('the elements of the sheet’s floor', () => {
  it('are the pads of Level 3 and the units planned on them, and nothing of another level', () => {
    const ids = floorElements(project, f3).map((e) => e.id);
    expect(ids.sort()).toEqual(['PAD-P-1', 'PAD-P-3', 'PAD-P-4', 'UNIT-AH-01', 'UNIT-CH-01', 'UNIT-G-01']);
    for (const other of ['PAD-P-2', 'PAD-P-5', 'PAD-P-7', 'UNIT-CH-02', 'UNIT-AH-02', 'UNIT-TX-01']) expect(ids).not.toContain(other);
  });

  it('refuses a sheet that is not a floor sheet', () => {
    const upright = { ...f3 } as Anchor;
    delete upright.floor;
    expect(() => floorElements(project, upright)).toThrow('floor sheet');
  });
});

describe('one tag per pad', () => {
  it('names the planned unit of each pad', () => {
    expect(tagsOf(project, f3).map((t) => [t.padId, t.label])).toEqual([
      ['P-1', 'CH-01'],
      ['P-3', 'G-01'],
      ['P-4', 'AH-01'],
    ]);
  });

  it('puts the tag on the centre of the unit’s top face', () => {
    const tags = tagsOf(project, f3);
    const heights: Record<string, number> = { 'CH-01': 2.0, 'G-01': 2.4, 'AH-01': 1.8 };
    const pads = project.equipment!.pads;
    for (const tag of tags) {
      const pad = pads.find((p) => p.id === tag.padId)!;
      expect(tag.top[0]).toBeCloseTo(pad.x, 9);
      expect(tag.top[2]).toBeCloseTo(pad.z, 9);
      expect(tag.top[1]).toBeCloseTo(FLOOR + pad.height + (heights[tag.label] as number), 9);
    }
  });

  it('falls to the pad’s own id and top when no unit is planned on it', () => {
    const bare: Project = { ...project, equipment: { ...project.equipment!, units: project.equipment!.units.filter((u) => u.pad !== 'P-3') } };
    const tag = tagsOf(bare, f3).find((t) => t.padId === 'P-3')!;
    expect(tag.label).toBe('P-3');
    expect(tag.top[1]).toBeCloseTo(FLOOR + 0.15, 9);
  });
});

describe('the live place is the server’s rule', () => {
  it('places the pad under the mark, with a margin that says the focal length was given', () => {
    const p = livePlace(project, f3, liveFrame(poseAimedAt(top(3.45, 5.85, 2.0), 50, [1, 1]), true)) as Placed;
    expect(p.status).toBe('placed');
    expect(p.pad?.id).toBe('P-1');
    expect(p.margin?.focalSource).toBe('caller');
  });

  it('gives a larger margin, and says so, when the focal length is assumed', () => {
    const pose = poseAimedAt(top(3.45, 5.85, 2.0), 50, [1, 1]);
    const known = livePlace(project, f3, liveFrame(pose, true)) as Placed;
    const assumed = livePlace(project, f3, liveFrame(pose, false)) as Placed;
    expect(assumed.status).toBe('placed');
    expect(assumed.margin?.focalSource).toBe('default');
    expect(assumed.margin!.m).toBeGreaterThan(known.margin!.m);
  });

  it('cannot place across the line between P-1 and P-3', () => {
    const p = livePlace(project, f3, liveFrame(poseAimedAt(top(3.45, 4.5, 2.0), 50, [-1, 0]), true));
    expect(p.status).toBe('cannot_place');
    if (p.status === 'cannot_place') {
      expect(p.reason).toBe('between_two_pads');
      expect(p.pads).toEqual(['P-1', 'P-3']);
    }
  });
});

describe('a tag’s point as fractions', () => {
  it('is the point over the picture’s size', () => {
    expect(tagAim({ x: 400, y: 300, behind: false }, 1600, 1200)).toEqual([0.25, 0.25]);
  });

  it('is pulled onto the picture when the point falls beyond its edge', () => {
    expect(tagAim({ x: -50, y: 1500, behind: false }, 1600, 1200)).toEqual([0, 1]);
    expect(tagAim({ x: 2000, y: -1, behind: false }, 1600, 1200)).toEqual([1, 0]);
  });

  it('is undefined for a point behind the camera, or one that is not a number', () => {
    expect(tagAim({ x: 400, y: 300, behind: true }, 1600, 1200)).toBeUndefined();
    expect(tagAim({ x: Number.NaN, y: 300, behind: false }, 1600, 1200)).toBeUndefined();
  });
});

describe('the picture on its stage, object-fit cover', () => {
  it('puts the centre of the frame at the centre of the stage', () => {
    const p = coverPoint(0.5, 0.5, { width: 1600, height: 1200 }, { width: 360, height: 300 });
    expect(p.x).toBeCloseTo(180, 9);
    expect(p.y).toBeCloseTo(150, 9);
    expect(p.inside).toBe(true);
  });

  it('crops the sides of a frame that is wider than the stage, and says so for a point on the cropped part', () => {
    // 4:3 frame on a 1:1 stage: the scale follows the height, the left and right quarters are cropped.
    const stage = { width: 300, height: 300 };
    const frame = { width: 1600, height: 1200 };
    expect(coverPoint(0.1, 0.5, frame, stage).inside).toBe(false);
    const left = coverPoint(0.125, 0.5, frame, stage);
    expect(left.x).toBeCloseTo(0, 9);
    expect(left.inside).toBe(true);
  });
});

describe('the planned units of a sheet that is not there', () => {
  const page = (anchorId: string, lang: UiLanguage = 'en') =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(UnitsLive, { projectId: 'plant-sample', anchorId }) }));

  it('says which sheet is missing and links to the project’s sheets', () => {
    const markup = page('Q9');
    expect(markup).toContain('This project has no sheet called Q9.');
    expect(markup).toContain('href="/sheets/plant-sample"');
    expect(markup).toContain('See its sheets');
    expect(markup).not.toContain('Page not found');
    expect(page('Q9', 'hi')).toContain('इस प्रोजेक्ट में Q9 नाम की कोई शीट नहीं है।');
  });
});
