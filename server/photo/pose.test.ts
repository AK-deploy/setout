import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../shared/demo.js';
import { type Mat3, type V3, cross, mul3, mulVec, norm, rodrigues, rotationAngle, transpose3 } from '../../shared/pose/linalg.js';
import { cameraElevationDeg } from '../../shared/place/flat.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import { jobProject } from '../../shared/place/job.js';
import { type Corners, type Intrinsics, type Pose, type Pt, codeCorners, project } from '../../shared/pose/pose.js';
import { cameraPosition, lookAt, projectPoint } from '../render/raster.js';
import { sheetAxes } from '../render/synthetic.js';
import { FILM_DIAGONAL_MM, focalLength35, focalPixelsFrom35 } from './exif.js';
import { ASSUMED_CORNER_NOISE, DEFAULT_FOCAL, MAX_OUTLINE_SPREAD_M, MIN_CODE_PX, MIN_FLAT_ELEVATION_DEG, MIN_MIRROR_ERROR_PX, chooseFocal, codeSidePx, modelCamera, outlineSpread, rollDeg, sheetLie, solveCode, toCodeFrame, trustedPose } from './pose.js';

const SIZE = 0.16;

/** A repeatable source of Gaussian noise. */
function noiseSource(seed: number): () => number {
  let s = seed >>> 0;
  const uniform = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return (s + 0.5) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

const percentile = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] as number;

/** A point of the building, in the code's frame: 18.2 m behind the sheet and 3.6 m above its centre. */
const BUILDING: V3 = [0, 3.6, -18.2];

/**
 * The demo's standing positions, in the code's own frame: the camera `d` metres in front of
 * the sheet and 0.2 m above its centre, `side` metres to one side, looking at the building
 * over the sheet. `long` is the photo's width in pixels.
 */
function stand(d: number, side: number, long: number): { pose: Pose; k: Intrinsics } {
  const camera = lookAt([side, 0.2, d], BUILDING, DEFAULT_FOCAL * long, long, long * 0.75);
  return { pose: { r: camera.r, t: camera.t }, k: { f: camera.f, cx: camera.cx, cy: camera.cy } };
}

interface Trial {
  /** How far the building is drawn from its place, centimetres on site, for every trial. */
  offCm: number[];
  reprojection: number[];
  refused: Record<string, number>;
  /** What `outlineSpread` predicts for this noise, centimetres. */
  predictedCm: number;
  sidePx: number;
}

function experiment(d: number, side: number, long: number, noise: number, trials = 400): Trial {
  const { pose, k } = stand(d, side, long);
  const exact = codeCorners(SIZE).map((p) => project(pose, k, p)) as Corners;
  const truth = project(pose, k, BUILDING);
  const depth = pose.r[6] * BUILDING[0] + pose.r[7] * BUILDING[1] + pose.r[8] * BUILDING[2] + pose.t[2];
  const cm = (px: number) => ((px * depth) / k.f) * 100;
  const gauss = noiseSource(Math.round(d * 1000 + side * 77 + long + noise * 10000));
  const out: Trial = { offCm: [], reprojection: [], refused: {}, predictedCm: cm(outlineSpread(pose, k, exact, SIZE, [BUILDING], noise)[0] as number), sidePx: codeSidePx(exact) };
  for (let i = 0; i < trials; i++) {
    const corners = exact.map(([u, v]) => [u + gauss() * noise, v + gauss() * noise]) as Corners;
    const solved = solveCode(corners, k, SIZE);
    if (!solved) continue;
    const drawn = project(solved.pose, k, BUILDING);
    out.offCm.push(cm(Math.hypot(drawn[0] - truth[0], drawn[1] - truth[1])));
    out.reprojection.push(solved.error);
    const trusted = trustedPose(corners, k, SIZE);
    if ('refused' in trusted) out.refused[trusted.refused] = (out.refused[trusted.refused] ?? 0) + 1;
  }
  return out;
}

/** An EXIF block holding only the 35 mm equivalent focal length. */
function exifBlock(f35: number, little: boolean, prefix: boolean): Uint8Array {
  const tiff = new DataView(new ArrayBuffer(44));
  tiff.setUint16(0, little ? 0x4949 : 0x4d4d);
  tiff.setUint16(2, 42, little);
  tiff.setUint32(4, 8, little);
  // First directory: one entry, the pointer to the EXIF directory at offset 26.
  tiff.setUint16(8, 1, little);
  tiff.setUint16(10, 0x8769, little);
  tiff.setUint16(12, 4, little);
  tiff.setUint32(14, 1, little);
  tiff.setUint32(18, 26, little);
  tiff.setUint32(22, 0, little);
  // EXIF directory: one entry, FocalLengthIn35mmFilm as a SHORT.
  tiff.setUint16(26, 1, little);
  tiff.setUint16(28, 0xa405, little);
  tiff.setUint16(30, 3, little);
  tiff.setUint32(32, 1, little);
  tiff.setUint16(36, f35, little);
  tiff.setUint32(40, 0, little);
  const body = new Uint8Array(tiff.buffer);
  if (!prefix) return body;
  const out = new Uint8Array(6 + body.length);
  out.set([0x45, 0x78, 0x69, 0x66, 0, 0]);
  out.set(body, 6);
  return out;
}

describe('focal length', () => {
  it('reads the 35 mm equivalent from EXIF in either byte order, with or without its header', () => {
    for (const little of [true, false]) for (const prefix of [true, false]) expect(focalLength35(exifBlock(26, little, prefix)), `${little} ${prefix}`).toBe(26);
    expect(focalLength35(exifBlock(0, true, true))).toBeUndefined();
    expect(focalLength35(undefined)).toBeUndefined();
    expect(focalLength35(new Uint8Array(40))).toBeUndefined();
    // A block cut short, or pointing outside itself, is no block.
    expect(focalLength35(exifBlock(26, true, true).subarray(0, 30))).toBeUndefined();
    const wild = exifBlock(26, true, false);
    new DataView(wild.buffer).setUint32(18, 4000, true);
    expect(focalLength35(wild)).toBeUndefined();
  });

  it('reads it from a JPEG as a phone writes it', async () => {
    const jpeg = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#888888' } })
      .jpeg()
      .withExif({ IFD2: { FocalLengthIn35mmFilm: '26' } })
      .toBuffer();
    expect(focalLength35((await sharp(jpeg).metadata()).exif)).toBe(26);
    const bare = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#888888' } }).jpeg().toBuffer();
    expect(focalLength35((await sharp(bare).metadata()).exif)).toBeUndefined();
  });

  it('scales by the diagonal: f35 / 36 × width for a 3:2 frame, about 4% more for 4:3', () => {
    expect(FILM_DIAGONAL_MM).toBeCloseTo(43.267, 3);
    expect(focalPixelsFrom35(36, 6000, 4000)).toBeCloseTo(6000, 6);
    expect(focalPixelsFrom35(24, 6000, 4000)).toBeCloseTo((24 / 36) * 6000, 6);
    expect(focalPixelsFrom35(26, 4000, 3000) / ((26 / 36) * 4000)).toBeCloseTo(1.04, 2);
    // Turning the phone does not change the lens.
    expect(focalPixelsFrom35(26, 3000, 4000)).toBe(focalPixelsFrom35(26, 4000, 3000));
  });

  it('prefers EXIF, then the caller’s field of view, then the usual phone lens, and says which', () => {
    expect(chooseFocal(4000, 3000, 26, 60)).toEqual({ f: focalPixelsFrom35(26, 4000, 3000), source: 'exif' });
    const fov = chooseFocal(4000, 3000, undefined, 60);
    expect(fov.source).toBe('caller');
    expect(fov.f).toBeCloseTo(2000 / Math.tan(Math.PI / 6), 6);
    expect(chooseFocal(4000, 3000, undefined, undefined)).toEqual({ f: 0.78 * 4000, source: 'default' });
    expect(chooseFocal(3000, 4000, undefined, undefined).f).toBe(0.78 * 4000);
    // A focal length no site photo is taken with is ignored, not believed.
    expect(chooseFocal(4000, 3000, 2, undefined).source).toBe('default');
    expect(chooseFocal(4000, 3000, 1200, 70).source).toBe('caller');
  });
});

describe('the camera in model coordinates', () => {
  it('recovers a known camera from the exact corners of each demo sheet', () => {
    const demo = demoProject();
    for (const anchor of demo.anchors.filter((a) => a.kind === 'upright')) {
      if (!anchor.stand) throw new Error('no stand');
      // A step to one side of the standing position, tipped a little, so nothing is square.
      const eye: V3 = [anchor.stand.eye[0] + 0.4, anchor.stand.eye[1] + 0.1, anchor.stand.eye[2] - 0.3];
      const truth = lookAt(eye, anchor.stand.target, 1100, 1600, 1200, 3);
      const { right, up } = sheetAxes(anchor);
      const h = anchor.codeSize / 2;
      const corners = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).map(([a, b]) =>
        projectPoint(truth, [anchor.position[0] + a * h * right[0] + b * h * up[0], anchor.position[1] + a * h * right[1] + b * h * up[1], anchor.position[2] + a * h * right[2] + b * h * up[2]]),
      ) as Corners;
      const k: Intrinsics = { f: truth.f, cx: truth.cx, cy: truth.cy };
      const trusted = trustedPose(corners, k, anchor.codeSize);
      if ('refused' in trusted) throw new Error(`${anchor.id}: ${trusted.detail}`);
      const camera = modelCamera(anchor, trusted.pose, k, 1600, 1200);
      expect(rotationAngle(truth.r, camera.r), anchor.id).toBeLessThan(1e-5);
      cameraPosition(camera).forEach((v, i) => expect(v, anchor.id).toBeCloseTo(eye[i] as number, 4));
      // The camera was tipped 3° clockwise, so the sheet leans 3° to the left in the picture.
      expect(rollDeg(trusted.pose)).toBeCloseTo(-3, 3);
      // The anchor's own centre is the origin of the code's frame, and its stand is in front of it.
      expect(toCodeFrame(anchor, anchor.position).every((v) => Math.abs(v) < 1e-12)).toBe(true);
      expect(toCodeFrame(anchor, anchor.stand.eye)[2]).toBeCloseTo(Math.hypot(1.5, 0.6), 6);
    }
  });
});

describe('how far a pose from one code can be trusted (the experiment behind the limits)', () => {
  it('draws a building 20 m away tens of centimetres off, from 1.5 m square in front', () => {
    const t = experiment(1.5, 0, 1600, ASSUMED_CORNER_NOISE);
    expect(t.sidePx).toBeGreaterThan(130);
    expect(t.sidePx).toBeLessThan(145);
    expect(percentile(t.offCm, 0.5)).toBeGreaterThan(15);
    expect(percentile(t.offCm, 0.5)).toBeLessThan(27);
    expect(percentile(t.offCm, 0.95)).toBeGreaterThan(34);
    expect(percentile(t.offCm, 0.95)).toBeLessThan(58);
    expect(t.refused).toEqual({});
  });

  it('does three times better from a step to one side, and better again with more pixels', () => {
    const square = percentile(experiment(1.5, 0, 1600, ASSUMED_CORNER_NOISE).offCm, 0.5);
    const aside = percentile(experiment(1.5, 0.75, 1600, ASSUMED_CORNER_NOISE).offCm, 0.5);
    const large = percentile(experiment(1.5, 0, 4000, ASSUMED_CORNER_NOISE).offCm, 0.5);
    expect(aside).toBeGreaterThan(4);
    expect(aside).toBeLessThan(8.5);
    expect(square / aside).toBeGreaterThan(2.5);
    expect(large).toBeGreaterThan(6);
    expect(large).toBeLessThan(11);
  });

  it('scales with the corner noise, which is why the corners are refined', () => {
    const fine = percentile(experiment(1.5, 0, 1600, 0.05).offCm, 0.5);
    const coarse = percentile(experiment(1.5, 0, 1600, 0.3).offCm, 0.5);
    expect(fine).toBeLessThan(10);
    expect(coarse).toBeGreaterThan(32);
    expect(coarse / fine).toBeGreaterThan(4.5);
  });

  it('predicts that spread from the photo in hand, without knowing the truth', () => {
    for (const [d, side, long] of [[1, 0, 1600], [1.5, 0, 1600], [1.5, 0.75, 1600], [2.5, 0, 4000]] as const) {
      const t = experiment(d, side, long, ASSUMED_CORNER_NOISE);
      const rms = Math.sqrt(t.offCm.reduce((s, v) => s + v * v, 0) / t.offCm.length);
      // One standard deviation, by first-order propagation, against the spread actually seen.
      expect(t.predictedCm / rms, `${d} m, ${side} m aside, ${long} px`).toBeGreaterThan(0.75);
      expect(t.predictedCm / rms, `${d} m, ${side} m aside, ${long} px`).toBeLessThan(1.25);
    }
    // The limit passes a 1600 px photo from 1.5 m and refuses one from 2 m.
    expect(experiment(1.5, 0, 1600, ASSUMED_CORNER_NOISE).predictedCm / 100).toBeLessThan(MAX_OUTLINE_SPREAD_M);
    expect(experiment(2, 0, 1600, ASSUMED_CORNER_NOISE).predictedCm / 100).toBeGreaterThan(MAX_OUTLINE_SPREAD_M);
  });

  it('refuses when two tilts fit: seldom at 2 m, often at 2.5 m, never at 1.5 m', () => {
    const share = (d: number) => (experiment(d, 0, 1600, ASSUMED_CORNER_NOISE).refused.two_poses ?? 0) / 400;
    expect(share(1.5)).toBe(0);
    expect(share(2)).toBeGreaterThan(0.03);
    expect(share(2)).toBeLessThan(0.18);
    expect(share(2.5)).toBeGreaterThan(0.18);
    expect(share(2.5)).toBeLessThan(0.45);
  });

  it('keeps honest corners under the reprojection limit', () => {
    const steady = experiment(1.5, 0, 1600, ASSUMED_CORNER_NOISE);
    expect(percentile(steady.reprojection, 0.99)).toBeLessThan(0.3);
    const rough = experiment(1, 0, 1600, 0.3);
    expect(percentile(rough.reprojection, 0.99)).toBeLessThan(0.6);
    expect(rough.refused.poor_fit ?? 0).toBeLessThanOrEqual(2);
  });

  it('cannot tell a wrong focal length from the fit', () => {
    // The sheet seen 30° off square from 1.5 m, low in the frame, and a point 15 m behind it.
    const rad = Math.PI / 180;
    const base: Mat3 = [1, 0, 0, 0, -1, 0, 0, 0, -1];
    const truth: Pose = { r: mul3(rodrigues([8 * rad, 0, 0]), mul3(rodrigues([0, 30 * rad, 0]), base)), t: [0, 0.35, 1.5] };
    const k: Intrinsics = { f: 1248, cx: 800, cy: 600 };
    const corners = codeCorners(SIZE).map((p) => project(truth, k, p)) as Corners;
    const short: Intrinsics = { ...k, f: k.f * 0.8 };
    const solved = solveCode(corners, short, SIZE);
    expect(solved?.error).toBeLessThan(0.5);
    expect('refused' in trustedPose(corners, short, SIZE)).toBe(false);
    const far: V3 = [0, 2, -15];
    const there = project(truth, k, far);
    const drawn = project(solved?.pose ?? truth, short, far);
    expect(Math.hypot(drawn[0] - there[0], drawn[1] - there[1])).toBeGreaterThan(150);
  });
});

describe('refusals', () => {
  const { pose, k } = stand(1.2, 0.5, 1600);
  const exact = codeCorners(SIZE).map((p) => project(pose, k, p)) as Corners;

  it('accepts a clean view and reports its error and the code’s size', () => {
    const trusted = trustedPose(exact, k, SIZE);
    if ('refused' in trusted) throw new Error(trusted.detail);
    expect(trusted.error).toBeLessThan(1e-3);
    expect(trusted.sidePx).toBeCloseTo(codeSidePx(exact), 9);
    expect(rotationAngle(pose.r, trusted.pose.r)).toBeLessThan(1e-4);
  });

  it('refuses a code too small to locate', () => {
    const far = stand(4.2, 0.5, 1600);
    const corners = codeCorners(SIZE).map((p) => project(far.pose, far.k, p)) as Corners;
    expect(codeSidePx(corners)).toBeLessThan(MIN_CODE_PX);
    expect(trustedPose(corners, far.k, SIZE)).toMatchObject({ refused: 'code_too_small' });
  });

  it('refuses corners that are not a flat square', () => {
    const bent = exact.map((p) => [...p]) as Corners;
    bent[2] = [bent[2][0] + 9, bent[2][1] - 7];
    expect(trustedPose(bent, k, SIZE)).toMatchObject({ refused: 'poor_fit' });
  });

  it('refuses a sheet that appears far from upright', () => {
    const tipped = lookAt([0.5, 0.2, 1.2], BUILDING, k.f, 1600, 1200, 50);
    const tippedPose: Pose = { r: tipped.r, t: tipped.t };
    const corners = codeCorners(SIZE).map((p) => project(tippedPose, k, p)) as Corners;
    expect(Math.abs(rollDeg(tippedPose))).toBeCloseTo(50, 0);
    expect(trustedPose(corners, k, SIZE)).toMatchObject({ refused: 'tilted' });
    const level = lookAt([0.5, 0.2, 1.2], BUILDING, k.f, 1600, 1200, 10);
    const levelCorners = codeCorners(SIZE).map((p) => project({ r: level.r, t: level.t }, k, p)) as Corners;
    expect('refused' in trustedPose(levelCorners, k, SIZE)).toBe(false);
  });
});

describe('a sheet that lies flat', () => {
  const job = jobProject(SAMPLE_JOB);
  const f3 = job.anchors.find((a) => a.id === 'F3');
  if (!f3) throw new Error('the sample job has no F3');

  /** A camera at `c` looking at `l` in the code's frame (z out of the paper), world up being the code's z. */
  function lookPose(c: V3, l: V3): Pose {
    const unit = (v: V3): V3 => {
      const n = norm(v);
      return [v[0] / n, v[1] / n, v[2] / n];
    };
    const z = unit([l[0] - c[0], l[1] - c[1], l[2] - c[2]]);
    const x = unit(cross(z, [0, 0, 1]));
    const y = cross(z, x);
    const r: Mat3 = [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]];
    const rc = mulVec(r, c);
    return { r, t: [-rc[0], -rc[1], -rc[2]] };
  }

  /** The point where the pixel's ray meets the plane at height h above the paper, in the code's frame. */
  function backProject(pose: Pose, k: Intrinsics, px: Pt, h: number): V3 {
    const rt = transpose3(pose.r);
    const c = mulVec(rt, [-pose.t[0], -pose.t[1], -pose.t[2]]);
    const d = mulVec(rt, [(px[0] - k.cx) / k.f, (px[1] - k.cy) / k.f, 1]);
    const s = (h - c[2]) / d[2];
    return [c[0] + s * d[0], c[1] + s * d[1], h];
  }

  const CODE = 0.06;
  const HEIGHT = 0.04;
  const POINT_FROM_CODE = 0.21;

  interface View {
    pose: Pose;
    k: Intrinsics;
    corners: Corners;
    exact: Corners;
    point: V3;
    pointPx: Pt;
    inFrame: boolean;
  }

  /** `count` seeded views: the camera `dist` m from the middle between the code and a point 40 mm above the table. */
  function views(count: number, seed: number, o: { w: number; h: number; dist: number; elev: [number, number]; noise: number }): View[] {
    const gauss = noiseSource(seed);
    let s = seed >>> 0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    const k: Intrinsics = { f: DEFAULT_FOCAL * o.w, cx: o.w / 2, cy: o.h / 2 };
    const out: View[] = [];
    for (let i = 0; i < count; i++) {
      const az = rnd() * 2 * Math.PI;
      const el = ((o.elev[0] + rnd() * (o.elev[1] - o.elev[0])) * Math.PI) / 180;
      const ta = rnd() * 2 * Math.PI;
      const point: V3 = [POINT_FROM_CODE * Math.cos(ta), POINT_FROM_CODE * Math.sin(ta), HEIGHT];
      const mid: V3 = [point[0] / 2, point[1] / 2, 0];
      const eye: V3 = [mid[0] + o.dist * Math.cos(el) * Math.cos(az), mid[1] + o.dist * Math.cos(el) * Math.sin(az), o.dist * Math.sin(el)];
      const pose = lookPose(eye, mid);
      const exact = codeCorners(CODE).map((p) => project(pose, k, p)) as Corners;
      const pointPx = project(pose, k, point);
      const ok = (p: Pt) => p[0] > 0 && p[0] < o.w && p[1] > 0 && p[1] < o.h;
      const corners = exact.map(([u, v]) => [u + gauss() * o.noise, v + gauss() * o.noise]) as Corners;
      out.push({ pose, k, corners, exact, point, pointPx, inFrame: exact.every(ok) && ok(pointPx) });
    }
    return out;
  }

  const NEAR = { w: 1600, h: 1200, dist: 0.6, elev: [35, 65] as [number, number], noise: ASSUMED_CORNER_NOISE };

  it('knows which sheets lie flat', () => {
    expect(sheetLie(f3)).toBe('flat');
    expect(sheetLie(demoProject().anchors.find((a) => a.kind === 'upright') as typeof f3)).toBe('upright');
    expect(() => modelCamera(f3, { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 1] }, { f: 1000, cx: 800, cy: 600 }, 1600, 1200)).toThrow('A flat sheet needs its project to be laid out.');
  });

  it('recovers a known camera in model metres from the exact corners of the floor sheet', () => {
    const [px, py, pz] = f3.position;
    const mid: V3 = [6, py, 4.5];
    const el = (50 * Math.PI) / 180;
    const eye: V3 = [mid[0] + 30 * Math.cos(el) * Math.cos(0.7), mid[1] + 30 * Math.sin(el), mid[2] + 30 * Math.cos(el) * Math.sin(0.7)];
    const truth = lookAt(eye, mid, DEFAULT_FOCAL * 1600, 1600, 1200);
    // Top-left, top-right, bottom-right, bottom-left as printed: low z is the top of the page.
    const corners = ([[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]] as const).map(([dx, dz]) => projectPoint(truth, [px + dx, py, pz + dz])) as Corners;
    const k: Intrinsics = { f: truth.f, cx: truth.cx, cy: truth.cy };
    const trusted = trustedPose(corners, k, CODE, 'flat');
    if ('refused' in trusted) throw new Error(trusted.detail);
    const camera = modelCamera(f3, trusted.pose, k, 1600, 1200, job);
    expect((rotationAngle(truth.r, camera.r) * 180) / Math.PI).toBeLessThan(0.01);
    cameraPosition(camera).forEach((v, i) => expect(Math.abs(v - (eye[i] as number))).toBeLessThan(0.001));
    // The anchor's own centre is the origin of its code frame.
    expect(toCodeFrame(f3, f3.position, job).every((v) => Math.abs(v) < 1e-9)).toBe(true);
  });

  it('does not refuse a flat sheet for being turned', () => {
    const all = views(500, 8122026, NEAR).filter((v) => v.inFrame);
    expect(all.length).toBeGreaterThan(400);
    const refused = all.map((v) => trustedPose(v.corners, v.k, CODE, 'flat')).filter((r) => 'refused' in r);
    expect(refused).toEqual([]);
    const tilted = all.filter((v) => {
      const r = trustedPose(v.corners, v.k, CODE);
      return 'refused' in r && r.refused === 'tilted';
    });
    expect(tilted.length).toBeGreaterThan(all.length / 2);
  });

  it('places a point on the table to about a millimetre (the experiment behind the flat rule)', () => {
    const all = views(500, 8122026, NEAR).filter((v) => v.inFrame);
    const off = (focalError: number) => {
      const errs: number[] = [];
      for (const v of all) {
        const k = { ...v.k, f: v.k.f * (1 + focalError) };
        const trusted = trustedPose(v.corners, k, CODE, 'flat');
        if ('refused' in trusted) continue;
        const est = backProject(trusted.pose, k, v.pointPx, HEIGHT);
        errs.push(Math.hypot(est[0] - v.point[0], est[1] - v.point[1]) * 1000);
      }
      return errs;
    };
    const right = off(0);
    expect(right.length).toBeGreaterThan(400);
    expect(percentile(right, 0.5)).toBeLessThan(1);
    expect(percentile(right, 0.95)).toBeLessThan(2);
    expect(percentile(off(0.08), 0.5)).toBeGreaterThan(1.5);
  });

  it('asks for a view from above', () => {
    const at = (elevation: number) => {
      const v = views(1, 99, { ...NEAR, elev: [elevation, elevation], noise: 0 })[0] as View;
      return trustedPose(v.exact, v.k, CODE, 'flat');
    };
    expect(MIN_FLAT_ELEVATION_DEG).toBe(20);
    // The views aim between the code and a point beside it, so the camera is a degree higher over the code than the nominal 12.
    const low = at(12);
    expect(low).toEqual({ refused: 'too_low', detail: `the phone is only ${Math.round(cameraElevationDeg(views(1, 99, { ...NEAR, elev: [12, 12], noise: 0 })[0]!.pose))}° above the sheet` });
    expect('refused' in at(25)).toBe(false);
  });

  it('refuses two tilts that both fit, and never picks one', () => {
    const all = views(300, 4242, { w: 4000, h: 3000, dist: 2.5, elev: [75, 88], noise: ASSUMED_CORNER_NOISE }).filter((v) => v.inFrame);
    const results = all.map((v) => ({ v, r: trustedPose(v.corners, v.k, CODE, 'flat') }));
    const two = results.filter(({ r }) => 'refused' in r && r.refused === 'two_poses');
    expect(two.length).toBeGreaterThan(all.length / 2);
    expect(results.filter(({ r }) => 'refused' in r && r.refused === 'tilted')).toEqual([]);
    // Whatever was answered had no second tilt that fits as well: no refusal was turned into an answer.
    for (const { v, r } of results) {
      if ('refused' in r) continue;
      const solved = solveCode(v.corners, v.k, CODE);
      const other = solved?.other;
      if (other) expect(other.error >= MIN_MIRROR_ERROR_PX && other.error >= 2 * solved.error).toBe(true);
    }
  });
});
