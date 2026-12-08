import { describe, expect, it } from 'vitest';
import type { V3 } from '../pose/linalg.js';
import type { Pt } from '../pose/pose.js';
import type { Anchor, Project } from '../types.js';
import { TWO_PHOTO_PLACE } from './carry.js';
import type { PlaceCamera } from './flat.js';
import { jobProject } from './job.js';
import { CANNOT_PLACE_REASONS, type CannotPlace, type Place, type Placed, nearestPad, placeFirst } from './place.js';
import { aimRay, hitLevel, rayElevationDeg } from './ray.js';
import { SAMPLE_JOB } from './sample.js';
import { placeWords } from './words.js';

const project: Project = jobProject(SAMPLE_JOB);
const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;
const equipment = project.equipment!;
const FLOOR = project.levels[3] as number;
const F = 1000;
const W = 1200;
const H = 900;
const CENTRE: Pt = [W / 2, H / 2];

/** A level camera in model metres at `eye` looking at `target`, y up; the same construction as the renderer's. */
function lookAt(eye: V3, target: V3): PlaceCamera {
  const fwd: V3 = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const fl = Math.hypot(...fwd);
  const z: V3 = [fwd[0] / fl, fwd[1] / fl, fwd[2] / fl];
  const xl = Math.hypot(z[2], z[0]);
  const x: V3 = [-z[2] / xl, 0, z[0] / xl];
  const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const t: V3 = [-(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]), -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]), -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2])];
  return { r: [...x, ...y, ...z], t, f: F, cx: W / 2, cy: H / 2 };
}

function pixelOf(camera: PlaceCamera, p: V3): Pt {
  const r = camera.r;
  const c: V3 = [
    r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + camera.t[0],
    r[3] * p[0] + r[4] * p[1] + r[5] * p[2] + camera.t[1],
    r[6] * p[0] + r[7] * p[1] + r[8] * p[2] + camera.t[2],
  ];
  return [camera.cx + (camera.f * c[0]) / c[2], camera.cy + (camera.f * c[1]) / c[2]];
}

/** A camera `dist` metres from `target`, `elevation` degrees above the horizontal, on the side of `from` (a horizontal direction pointing at the camera). */
function cameraFor(target: V3, dist: number, elevation: number, from: [number, number]): PlaceCamera {
  const a = (elevation * Math.PI) / 180;
  const hl = Math.hypot(from[0], from[1]);
  const eye: V3 = [target[0] + (dist * Math.cos(a) * from[0]) / hl, target[1] + dist * Math.sin(a), target[2] + (dist * Math.cos(a) * from[1]) / hl];
  return lookAt(eye, target);
}

const ON_P1: V3 = [3.45, FLOOR, 5.85];
const camera = cameraFor(ON_P1, 30, 50, [1, 1]);

describe('the aim ray', () => {
  it('starts at the camera and goes through the pixel', () => {
    const ray = aimRay(camera, CENTRE);
    expect(Math.hypot(...ray.dir)).toBeCloseTo(1, 12);
    expect(Math.hypot(ray.origin[0] - ON_P1[0], ray.origin[1] - ON_P1[1], ray.origin[2] - ON_P1[2])).toBeCloseTo(30, 9);
    expect(rayElevationDeg(ray)).toBeCloseTo(50, 9);
  });

  it('gives 90 straight down and a negative angle upward', () => {
    expect(rayElevationDeg({ origin: [0, 5, 0], dir: [0, -1, 0] })).toBeCloseTo(90, 12);
    expect(rayElevationDeg({ origin: [0, 5, 0], dir: [1, 0, 0] })).toBeCloseTo(0, 12);
    expect(rayElevationDeg({ origin: [0, 5, 0], dir: [0, 1, 0] })).toBeCloseTo(-90, 12);
  });

  it('meets a level only when the ray goes down to it', () => {
    expect(hitLevel({ origin: [1, 10, 2], dir: [0, -1, 0] }, 4)).toEqual({ x: 1, z: 2 });
    expect(hitLevel({ origin: [1, 10, 2], dir: [1, 0, 0] }, 4)).toBeUndefined();
    expect(hitLevel({ origin: [1, 10, 2], dir: [0, 1, 0] }, 4)).toBeUndefined();
    expect(hitLevel({ origin: [1, 3, 2], dir: [0, -1, 0] }, 4)).toBeUndefined();
  });
});

describe('place by position, first version', () => {
  it('meets the floor where the camera is aimed', () => {
    const placed = placeFirst({ project, anchor: f3, camera, aim: CENTRE });
    expect(placed.status).toBe('placed');
    expect(placed.basis).toBe('placed_by_geometry');
    expect(placed.spot?.x).toBeCloseTo(3.45, 6);
    expect(placed.spot?.z).toBeCloseTo(5.85, 6);
    expect(placed.pad).toEqual({ id: 'P-1', level: 3, room: 'Level 3 plant room', roomHi: 'लेवल 3 प्लांट रूम' });
    expect(placed.level).toBe(3);
    expect(placed.room).toBe('Level 3 plant room');
    expect(placed.sheet).toBe('F3');
    expect(placed.aimAt).toBe('unit');
    expect(placed.spotOnSheetMm?.[0]).toBeCloseTo(-101, 5);
    expect(placed.spotOnSheetMm?.[1]).toBeCloseTo(12, 5);
  });

  it('takes the aim point it is given', () => {
    const p3 = placeFirst({ project, anchor: f3, camera, aim: pixelOf(camera, [3.45, FLOOR, 2.8]) });
    expect(p3.pad?.id).toBe('P-3');
    const p4 = placeFirst({ project, anchor: f3, camera, aim: pixelOf(camera, [10.0, FLOOR, 2.25]), aimAt: 'pad' });
    expect(p4.pad?.id).toBe('P-4');
    expect(p4.aimAt).toBe('pad');
  });

  it('names the nearest pad, never none, while a pad exists', () => {
    const spot = { x: 7.2, z: 2.8 };
    const near = nearestPad(equipment, 3, spot);
    expect(near?.pad.id).toBe('P-3');
    expect(near?.distance).toBeCloseTo(0.9, 9);
    expect(nearestPad(equipment, 3, { x: 3.45, z: 5.85 })).toMatchObject({ distance: 0 });
    const placed = placeFirst({ project, anchor: f3, camera, aim: pixelOf(camera, [spot.x, FLOOR, spot.z]) });
    expect(placed.pad?.id).toBe('P-3');
    expect(nearestPad(equipment, 2, spot)).toBeUndefined();
    const f2: Anchor = { ...f3, id: 'F2', floor: { level: 2 } };
    const none = placeFirst({ project, anchor: f2, camera, aim: CENTRE });
    expect(none.status).toBe('placed');
    expect(none.pad).toBeUndefined();
    expect(none.spot).toBeDefined();
  });

  it('has no pad to name when the ray never meets the floor', () => {
    const eye: V3 = [3.45, FLOOR + 10, 20];
    const up = lookAt(eye, [3.45, FLOOR + 14, 5.85]);
    const placed = placeFirst({ project, anchor: f3, camera: up, aim: CENTRE });
    expect(placed.status).toBe('placed');
    expect(placed.pad).toBeUndefined();
    expect(placed.spot).toBeUndefined();
    expect(placed.spotOnSheetMm).toBeUndefined();
  });

  it('is put off by the height of a box, which is why the full version exists', () => {
    // A 2.0 m box on the 0.15 m pad P-1: its top centre is 2.15 m above the floor. The camera is on the P-3 side, looking along +z.
    const rise = 0.15 + 2.0;
    const top: V3 = [3.45, FLOOR + rise, 5.85];
    const view = cameraFor(top, 30, 50, [0, -1]);
    const placed = placeFirst({ project, anchor: f3, camera: view, aim: CENTRE });
    expect(placed.spot?.x).toBeCloseTo(3.45, 6);
    expect(placed.spot?.z).toBeCloseTo(5.85 + rise / Math.tan((50 * Math.PI) / 180), 6);
    expect((placed.spot?.z as number) - 5.85).toBeCloseTo(1.804, 3);
  });

  it('never carries a margin', () => {
    const answers: Placed[] = [
      placeFirst({ project, anchor: f3, camera, aim: CENTRE }),
      placeFirst({ project, anchor: f3, camera, aim: pixelOf(camera, [7.2, FLOOR, 2.8]) }),
      placeFirst({ project, anchor: f3, camera: lookAt([3.45, FLOOR + 10, 20], [3.45, FLOOR + 14, 5.85]), aim: CENTRE }),
    ];
    for (const a of answers) {
      expect(a.margin).toBeUndefined();
      expect('margin' in a).toBe(false);
    }
  });

  it('refuses a caller who gives no floor sheet or no equipment list', () => {
    const upright = { ...f3 } as Anchor;
    delete upright.floor;
    const message = 'Place by position needs a floor sheet of a project with an equipment list.';
    expect(() => placeFirst({ project, anchor: upright, camera, aim: CENTRE })).toThrow(message);
    const bare: Project = { ...project };
    delete bare.equipment;
    expect(() => placeFirst({ project: bare, anchor: f3, camera, aim: CENTRE })).toThrow(message);
  });
});

describe('the words of a place', () => {
  const placedAt = (over: Partial<Placed> = {}): Placed => ({ status: 'placed', basis: 'placed_by_geometry', sheet: 'F3', level: 3, aimAt: 'unit', ...over });
  const cannot = (reason: CannotPlace['reason'], over: Partial<CannotPlace> = {}): CannotPlace => ({ status: 'cannot_place', reason, ...over });

  const REASONS: Record<string, [string, string, string, string]> = {
    no_sheet_in_view: ['No floor sheet is in this photo.', 'Bring the printed floor sheet into the photo. Take the photo again.', 'इस फ़ोटो में फ़्लोर शीट नहीं है।', 'छपी फ़्लोर शीट को फ़ोटो में लाएँ। फ़ोटो फिर से लें।'],
    code_covered: ['The code on the sheet is covered.', 'Uncover the code on the sheet. Take the photo again.', 'शीट का कोड ढका हुआ है।', 'कोड पर से हाथ या सामान हटाएँ। फ़ोटो फिर से लें।'],
    sheet_not_flat: ['The sheet is not flat.', 'Lay the sheet flat. Press down the corners. Take the photo again.', 'शीट सपाट नहीं है।', 'शीट को सपाट बिछाएँ, कोने दबा दें। फ़ोटो फिर से लें।'],
    code_too_small: ['The code on the sheet is too small in the photo.', 'Step closer. Keep the sheet in view.', 'फ़ोटो में शीट का कोड बहुत छोटा है।', 'पास जाएँ। शीट फ़ोटो में रहे।'],
    view_too_low: ['The phone is too low over the sheet.', 'Stand over the unit and aim down at it. Take the photo again.', 'फ़ोन शीट के ऊपर बहुत नीचे है।', 'यूनिट के ठीक ऊपर खड़े होकर नीचे की ओर फ़ोटो लें।'],
    camera_not_trusted: [
      'The camera position cannot be trusted from this photo.',
      'Step closer and a little to one side of the sheet. Take the photo again.',
      'इस फ़ोटो से कैमरे की जगह भरोसे से नहीं निकली।',
      'पास जाएँ और शीट के थोड़ा बगल में खड़े हों। फ़ोटो फिर से लें।',
    ],
  };

  it('says each answer in both languages, in the approved words', () => {
    const atPad = placeWords(placedAt({ pad: { id: 'P-1', level: 3, room: 'Level 3 plant room' }, room: 'Level 3 plant room', roomHi: 'लेवल 3 प्लांट रूम' }));
    expect(atPad.line).toEqual({ en: 'You are at pad P-1, Level 3.', hi: 'आप पैड P-1, लेवल 3 पर हैं।' });
    expect(atPad.short).toEqual({ en: 'Place: pad P-1, Level 3', hi: 'जगह: पैड P-1, लेवल 3' });
    expect(atPad.outcome).toBeUndefined();
    expect(atPad.basis).toEqual({
      en: 'Placed by geometry. The printed sheet in the photo gave the camera position. No model was used.',
      hi: 'ज्यामिति से जगह तय हुई। फ़ोटो में दिख रही छपी शीट से कैमरे की जगह निकली। कोई मॉडल इस्तेमाल नहीं हुआ।',
    });
    expect(atPad.basisShort).toEqual({ en: 'Place from the sheet’s code', hi: 'जगह शीट के कोड से' });

    const noPad = placeWords(placedAt({ room: 'Level 3 plant room', roomHi: 'लेवल 3 प्लांट रूम' }));
    expect(noPad.line).toEqual({ en: 'Level 3 plant room, on no planned pad.', hi: 'लेवल 3 प्लांट रूम, किसी तय पैड पर नहीं।' });
    expect(noPad.short).toBeUndefined();
    expect(placeWords(placedAt()).line?.en).toBe('On no planned pad.');

    for (const [reason, [reasonEn, nextEn, reasonHi, nextHi]] of Object.entries(REASONS)) {
      const w = placeWords(cannot(reason as CannotPlace['reason']));
      expect(w.outcome).toEqual({ en: 'Cannot place', hi: 'जगह तय नहीं हो सकी' });
      expect(w.reason).toEqual({ en: reasonEn, hi: reasonHi });
      expect(w.nextStep).toEqual({ en: nextEn, hi: nextHi });
      expect(w.basis).toEqual({ en: 'No model call. Place from the sheet’s code.', hi: 'मॉडल कॉल नहीं हुई। जगह शीट के कोड से।' });
    }

    const between = placeWords(cannot('between_two_pads', { pads: ['P-1', 'P-3'] }));
    expect(between.reason).toEqual({ en: 'The aim point is within the margin of pads P-1 and P-3.', hi: 'निशाना पैड P-1 और P-3, दोनों के मार्जिन के अंदर है।' });

    const withMargin = placeWords(placedAt({ margin: { m: 0.44, onSheetMm: 9, pose: 0.1, angle: 0.3, focal: 0.1, elevationDeg: 50, focalSource: 'exif', cornerNoisePx: 0.5 } }));
    expect(withMargin.margin).toEqual({ en: 'Margin from this photo: 0.4 m', hi: 'इस फ़ोटो से मार्जिन: 0.4 m' });
  });

  it('writes every Hindi string with Devanagari and Latin digits', () => {
    const sets = [
      placeWords(placedAt({ pad: { id: 'P-1', level: 3 }, margin: { m: 0.4, onSheetMm: 8, pose: 0, angle: 0, focal: 0, elevationDeg: 50, focalSource: 'exif', cornerNoisePx: 0 } })),
      placeWords(placedAt()),
      placeWords(placedAt({ room: 'Level 3 plant room', roomHi: 'लेवल 3 प्लांट रूम' })),
      placeWords(placedAt({ basis: 'placed_from_photo_before' })),
      ...CANNOT_PLACE_REASONS.map((r) => placeWords(cannot(r, { pads: ['P-1', 'P-3'] }), { twoPhotos: true })),
    ];
    for (const set of sets) {
      for (const [key, words] of Object.entries(set)) {
        const w = words as { en: string; hi: string };
        expect(w.hi, key).toMatch(/[ऀ-ॿ]/);
        expect(w.hi, key).not.toMatch(/[०-९]/);
        expect(w.en, key).not.toMatch(/[ऀ-ॿ]/);
      }
    }
  });

  it('does not offer two photos while they are not built', () => {
    expect(TWO_PHOTO_PLACE).toBe(false);
    const w = placeWords(cannot('no_sheet_in_view'), { twoPhotos: TWO_PHOTO_PLACE });
    expect(w.nextStep?.en).not.toContain('two photos');
    expect(w.nextStep?.hi).not.toContain('दो फ़ोटो');
    const two = placeWords(cannot('no_sheet_in_view'), { twoPhotos: true });
    expect(two.nextStep?.en).toBe('Step back until the sheet’s code is in the frame, or take two photos: the sheet first, then the plate.');
    expect(two.nextStep?.hi).toBe('तब तक पीछे हटें जब तक शीट का कोड फ़्रेम में न आए, या दो फ़ोटो लें: पहले शीट, फिर प्लेट।');
  });

  it('keeps the place type whole', () => {
    const place: Place = cannot('at_pad_edge', { pads: ['P-4'] });
    expect(placeWords(place).reason).toBeUndefined();
    expect(placeWords(place).outcome?.en).toBe('Cannot place');
  });
});
