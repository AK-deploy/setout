import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { BuildingElement, Vec3 } from '../../../shared/types';
import { SOLID_KINDS } from '../ui/draw/design';
import { buildElements } from './build';

/**
 * The design over the live camera, as the visible edges of each element in the 3D scene.
 *
 * Render `object` in a scene that holds nothing else, or after `renderer.clearDepth()`, so the
 * site's own pixels do not hide a design line.
 *
 * What the live camera can and cannot do with "visible edges only".
 *
 * It can: the design hides the design. Each element's outline is found in code every frame (the
 * edges of its bounding box that lie between a face turned to the camera and one turned away),
 * drawn as wide lines in the 3D scene, and tested against a depth-only pass of the solid kinds
 * (column, beam, slab, wall, plinth beam, chajja), so a nearer solid element hides what is
 * behind it, exactly, at every pixel. This is truer than the still pictures, where hiding is by
 * whole outlines in order of distance.
 *
 * It cannot, and this does not pretend otherwise:
 * - It knows nothing of the real site. A line is never hidden by a real wall, a person or a
 *   lorry in front of it, and a line for something not built is drawn on the sky.
 * - The outline is of the element's bounding box: a wall with a window is one box, a guardrail
 *   run or a scaffold bay is one box.
 * - The broken line of the held state is measured along the building (0.30 m on, 0.20 m off),
 *   not in screen pixels, so its dashes shorten with distance.
 * - No ring is grown and no error tick is shown live: the placement error of a live pose is not
 *   worked out anywhere.
 * - Line width is set in the canvas's pixels (the video's size), so on a dense screen the line
 *   is as soft as the video.
 * - Where a hidden line ends behind a nearer element, the ink casing ends square with the core.
 *
 * Every element given is drawn, the kinds `pad` and `unit` included: each is a box, and both
 * count as solid. The overlay can also make one still with no clock: one `setResolution`, one
 * `update(camera)` and one render give the finished picture. Nothing here reads time.
 */

const AXES = [0, 1, 2] as const;

/** Which of the six faces (x-, x+, y-, y+, z-, z+) are turned to the eye; filled by each call. */
const turned = new Uint8Array(6);

/**
 * The visible edges of one axis-aligned box seen from `eye`, written as `x1, y1, z1, x2, y2, z2`
 * per edge into `out` from `offset`. Returns the number of edges written.
 *
 * A face on axis `a` and side `s` is turned to the eye when the eye lies beyond that face. Each
 * of the twelve edges lies between two faces. 'outline' keeps an edge when exactly one of its two
 * faces is turned to the eye (four edges face-on, six corner-on, none from inside); 'box' keeps
 * it when at least one is (up to nine).
 */
export function boxEdges(
  center: ArrayLike<number>,
  size: ArrayLike<number>,
  eye: ArrayLike<number>,
  style: 'outline' | 'box',
  out: Float32Array,
  offset: number,
): number {
  for (const a of AXES) {
    const half = (size[a] ?? 0) / 2;
    const c = center[a] ?? 0;
    const e = eye[a] ?? 0;
    turned[a * 2] = e < c - half ? 1 : 0;
    turned[a * 2 + 1] = e > c + half ? 1 : 0;
  }
  let count = 0;
  let at = offset;
  for (const a of AXES) {
    const b = (a + 1) % 3;
    const c = (a + 2) % 3;
    for (const sb of [0, 1]) {
      for (const sc of [0, 1]) {
        const faceB = turned[b * 2 + sb] === 1;
        const faceC = turned[c * 2 + sc] === 1;
        const keep = style === 'outline' ? faceB !== faceC : faceB || faceC;
        if (!keep) continue;
        const pb = (center[b] ?? 0) + (sb === 1 ? 1 : -1) * ((size[b] ?? 0) / 2);
        const pc = (center[c] ?? 0) + (sc === 1 ? 1 : -1) * ((size[c] ?? 0) / 2);
        const lo = (center[a] ?? 0) - (size[a] ?? 0) / 2;
        const hi = (center[a] ?? 0) + (size[a] ?? 0) / 2;
        out[at + a] = lo;
        out[at + b] = pb;
        out[at + c] = pc;
        out[at + 3 + a] = hi;
        out[at + 3 + b] = pb;
        out[at + 3 + c] = pc;
        at += 6;
        count++;
      }
    }
  }
  return count;
}

export interface OverlayColours {
  /** The casing round the line. */
  ink: THREE.ColorRepresentation;
  /** The core of the line. */
  magenta: THREE.ColorRepresentation;
  /** Paper white, for the plain drawing that builds on this overlay. */
  paper: THREE.ColorRepresentation;
}

/** The three colours as the page's tokens define them. A token that is not defined is an error, never a default. */
export function tokenColours(): OverlayColours {
  const style = getComputedStyle(document.documentElement);
  const read = (name: '--ink' | '--magenta' | '--paper'): string => {
    const value = style.getPropertyValue(name).trim();
    if (!value) throw new Error(`The colour token ${name} is not defined.`);
    return value;
  };
  return { ink: read('--ink'), magenta: read('--magenta'), paper: read('--paper') };
}

/** An element the overlay can draw: a piece of the structure, or a pad or a unit (each a box). */
export type OverlayElement = BuildingElement;

export interface DesignOverlay {
  /** Add this to the scene. Hide it (`visible = false`) when there is no pose to draw from. */
  object: THREE.Group;
  /** The depth-only solids that hide what is behind them: one group per solid element. */
  occluders: THREE.Group;
  /** Work out each shown element's visible edges from the camera. Returns the number of edges. */
  update(camera: THREE.Camera): number;
  /** The canvas size in pixels, and the pixels per CSS pixel the line widths are scaled by. */
  setResolution(width: number, height: number, pxPerCssPx: number): void;
  /** Held: the same line, broken. Not held: the whole line. */
  setHeld(held: boolean): void;
  /** Which elements are drawn; an element it refuses has no edges and hides nothing. */
  setShown(show: (el: OverlayElement) => boolean): void;
  dispose(): void;
}

const CASING_WIDTH = 3;
const CORE_WIDTH = 1.25;
const DASH = 0.3;
const GAP = 0.2;

export function designOverlay(elements: readonly OverlayElement[], colours: OverlayColours): DesignOverlay {
  const object = new THREE.Group();

  // Occluders: a depth-only pass of the solid kinds.
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  // partsOf draws pad and unit as the one box of their size, as it does a column.
  const occluders = buildElements(elements.filter((el) => SOLID_KINDS.has(el.kind)), () => depthOnly);
  occluders.renderOrder = 0;
  occluders.traverse((o) => {
    o.renderOrder = 0;
  });
  const occluderOf = new Map<string, THREE.Object3D>();
  for (const group of occluders.children) occluderOf.set(group.name, group);
  object.add(occluders);

  // Lines: one geometry, sized once, shared by the casing and the core.
  const capacity = elements.length * 6;
  const geometry = new LineSegmentsGeometry();
  const positionBuffer = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * 6), 6, 1);
  geometry.setAttribute('instanceStart', new THREE.InterleavedBufferAttribute(positionBuffer, 3, 0));
  geometry.setAttribute('instanceEnd', new THREE.InterleavedBufferAttribute(positionBuffer, 3, 3));
  const positions = positionBuffer.array as Float32Array;
  const distances = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * 2), 2, 1);
  geometry.setAttribute('instanceDistanceStart', new THREE.InterleavedBufferAttribute(distances, 1, 0));
  geometry.setAttribute('instanceDistanceEnd', new THREE.InterleavedBufferAttribute(distances, 1, 1));
  const distanceArray = distances.array as Float32Array;
  geometry.instanceCount = 0;

  const lineMaterial = (colour: THREE.ColorRepresentation, linewidth: number, dashed: boolean) =>
    new LineMaterial({
      color: colour,
      linewidth,
      depthTest: true,
      depthWrite: false,
      alphaToCoverage: true,
      ...(dashed ? { dashed: true, dashSize: DASH, gapSize: GAP } : {}),
    });
  const casingSolid = lineMaterial(colours.ink, CASING_WIDTH, false);
  const coreSolid = lineMaterial(colours.magenta, CORE_WIDTH, false);
  const casingDashed = lineMaterial(colours.ink, CASING_WIDTH, true);
  const coreDashed = lineMaterial(colours.magenta, CORE_WIDTH, true);

  const casing = new LineSegments2(geometry, casingSolid);
  casing.renderOrder = 1;
  casing.frustumCulled = false;
  const core = new LineSegments2(geometry, coreSolid);
  core.renderOrder = 2;
  core.frustumCulled = false;
  object.add(casing, core);

  const shown = new Uint8Array(elements.length).fill(1);
  const eyeAt = new THREE.Vector3();
  const eye: Vec3 = [0, 0, 0];

  return {
    object,
    occluders,
    update(camera) {
      camera.getWorldPosition(eyeAt);
      eye[0] = eyeAt.x;
      eye[1] = eyeAt.y;
      eye[2] = eyeAt.z;
      let n = 0;
      for (let i = 0; i < elements.length; i++) {
        if (!shown[i]) continue;
        const el = elements[i]!;
        const count = boxEdges(el.center, el.size, eye, 'outline', positions, n * 6);
        for (let k = 0; k < count; k++) {
          const p = (n + k) * 6;
          distanceArray[(n + k) * 2] = 0;
          distanceArray[(n + k) * 2 + 1] = Math.hypot(positions[p + 3]! - positions[p]!, positions[p + 4]! - positions[p + 1]!, positions[p + 5]! - positions[p + 2]!);
        }
        n += count;
      }
      geometry.instanceCount = n;
      positionBuffer.needsUpdate = true;
      distances.needsUpdate = true;
      return n;
    },
    setResolution(width, height, pxPerCssPx) {
      for (const m of [casingSolid, casingDashed]) {
        m.resolution.set(width, height);
        m.linewidth = CASING_WIDTH * pxPerCssPx;
      }
      for (const m of [coreSolid, coreDashed]) {
        m.resolution.set(width, height);
        m.linewidth = CORE_WIDTH * pxPerCssPx;
      }
    },
    setHeld(held) {
      casing.material = held ? casingDashed : casingSolid;
      core.material = held ? coreDashed : coreSolid;
    },
    setShown(show) {
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i]!;
        const on = show(el);
        shown[i] = on ? 1 : 0;
        const occluder = occluderOf.get(el.id);
        if (occluder) occluder.visible = on;
      }
    },
    dispose() {
      geometry.dispose();
      for (const m of [casingSolid, coreSolid, casingDashed, coreDashed, depthOnly]) m.dispose();
    },
  };
}
