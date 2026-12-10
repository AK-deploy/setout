import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { BuildingElement, ElementKind, Vec3 } from '../../../shared/types';
import { SOLID_KINDS } from '../ui/draw/design';
import { buildElements } from './build';
import { NARROW_VIEW } from './fit';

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

const CASING_WIDTH = 5;
const CORE_WIDTH = 2.5;
const PAPER_WIDTH = 1.5;
const PICKED_WIDTH = 4;
const KEYLINE_WIDTH = 10;
/** A member drawn narrower than this many CSS px is one 1.5 px line, not two edges. */
const THIN_PX = 4;
const DASH = 0.3;
const GAP = 0.2;

/** One stroke of the line: its colour and its width in CSS pixels. */
interface Stroke {
  colour: THREE.ColorRepresentation;
  width: number;
}

interface BuilderSettings {
  /** The material of the solid kinds' occluders: depth only, or paper white. */
  occluder: 'depth' | 'paper';
  /** The edge style of the solid kinds; every other kind is always 'outline'. */
  solidEdges: 'outline' | 'box';
  /** The strokes, drawn in order, the last on top: a casing and a core, or one ink line. */
  strokes: readonly Stroke[];
  /** Whether each stroke also gets a broken twin, for `setHeld`. */
  dashable: boolean;
  /** The material of a wall's faces in the paper drawing; absent, a wall is filled like every solid. */
  wall?: THREE.Material;
  /** A member whose cross-section is drawn narrower than this many CSS px keeps one edge, not two that merge into one fat bar. */
  thinPx?: number;
  /** Kinds whose edges are drawn in a broken line measured on the screen, with its dash and gap in CSS pixels. */
  broken?: { kinds: readonly ElementKind[]; dashPx: number; gapPx: number };
}

const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } as const;

/**
 * The brick hatch: 45 degree ink lines on paper, set in screen pixels (the fragment's own
 * coordinates), so the pattern does not change with distance. `uPeriod` and `uLine` are in device
 * pixels, along the horizontal; the diagonal lines are 1 / sqrt(2) as far apart across.
 */
function brickHatch(colours: OverlayColours): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'brick-hatch',
    uniforms: {
      uPaper: { value: new THREE.Color(colours.paper) },
      uInk: { value: new THREE.Color(colours.ink) },
      uPeriod: { value: 6 },
      uLine: { value: 1.5 },
    },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 uPaper;',
      'uniform vec3 uInk;',
      'uniform float uPeriod;',
      'uniform float uLine;',
      'void main() {',
      '  float d = mod(gl_FragCoord.x + gl_FragCoord.y, uPeriod * 1.41421356);',
      '  gl_FragColor = vec4(d < uLine * 1.41421356 ? uInk : uPaper, 1.0);',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
    ...offset,
  });
}

/** The one builder behind the overlay on the live camera and the plain paper drawing of the viewer. */
function build(elements: readonly OverlayElement[], colours: OverlayColours, settings: BuilderSettings) {
  const object = new THREE.Group();
  const paper = settings.occluder === 'paper';

  // Occluders: the solid kinds, hiding what is behind them. The paper drawing builds every element, so
  // that every element can be picked; a kind that is not solid gets a material that draws and hides nothing.
  const solidMaterial = paper
    ? new THREE.MeshBasicMaterial({ color: colours.paper, ...offset })
    : new THREE.MeshBasicMaterial({ colorWrite: false, ...offset });
  const ghostMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  // partsOf draws pad and unit as the one box of their size, as it does a column.
  const occluders = buildElements(
    paper ? [...elements] : elements.filter((el) => SOLID_KINDS.has(el.kind)),
    (el) => (SOLID_KINDS.has(el.kind) ? (paper && settings.wall && el.kind === 'wall' ? settings.wall : solidMaterial) : ghostMaterial),
  );
  occluders.renderOrder = 0;
  occluders.traverse((o) => {
    o.renderOrder = 0;
  });
  const occluderOf = new Map<string, THREE.Object3D>();
  for (const group of occluders.children) occluderOf.set(group.name, group);
  object.add(occluders);

  // Lines: one geometry, sized once, shared by every stroke.
  const edgesPerElement = settings.solidEdges === 'box' ? 9 : 6;
  const capacity = elements.length * edgesPerElement;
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

  const lineMaterial = (stroke: Stroke, dashed: boolean, dash = DASH, gap = GAP) =>
    new LineMaterial({
      color: stroke.colour,
      linewidth: stroke.width,
      depthTest: true,
      depthWrite: false,
      alphaToCoverage: true,
      ...(dashed ? { dashed: true, dashSize: dash, gapSize: gap } : {}),
    });
  const solid = settings.strokes.map((stroke) => lineMaterial(stroke, false));
  const dashed = settings.dashable ? settings.strokes.map((stroke) => lineMaterial(stroke, true)) : [];
  const lines = solid.map((material, i) => {
    const line = new LineSegments2(geometry, material);
    line.renderOrder = i + 1;
    line.frustumCulled = false;
    return line;
  });
  object.add(...lines);

  // The broken line: the elements of a broken kind keep their edges in a geometry of their own, drawn
  // in one dashed line whose dash and gap are measured on the screen.
  const broken = settings.broken;
  const isBroken = (el: OverlayElement) => broken !== undefined && broken.kinds.includes(el.kind);
  const brokenCount = broken ? elements.filter(isBroken).length : 0;
  const brokenCapacity = brokenCount * edgesPerElement;
  const brokenGeometry = broken ? new LineSegmentsGeometry() : undefined;
  const brokenPositionBuffer = new THREE.InstancedInterleavedBuffer(new Float32Array(brokenCapacity * 6), 6, 1);
  const brokenDistances = new THREE.InstancedInterleavedBuffer(new Float32Array(brokenCapacity * 2), 2, 1);
  const brokenPositions = brokenPositionBuffer.array as Float32Array;
  const brokenDistanceArray = brokenDistances.array as Float32Array;
  let brokenMaterial: LineMaterial | undefined;
  if (broken && brokenGeometry) {
    brokenGeometry.setAttribute('instanceStart', new THREE.InterleavedBufferAttribute(brokenPositionBuffer, 3, 0));
    brokenGeometry.setAttribute('instanceEnd', new THREE.InterleavedBufferAttribute(brokenPositionBuffer, 3, 3));
    brokenGeometry.setAttribute('instanceDistanceStart', new THREE.InterleavedBufferAttribute(brokenDistances, 1, 0));
    brokenGeometry.setAttribute('instanceDistanceEnd', new THREE.InterleavedBufferAttribute(brokenDistances, 1, 1));
    brokenGeometry.instanceCount = 0;
    brokenMaterial = lineMaterial(settings.strokes[0]!, true, broken.dashPx, broken.gapPx);
    const brokenLine = new LineSegments2(brokenGeometry, brokenMaterial);
    brokenLine.renderOrder = settings.strokes.length + 1;
    brokenLine.frustumCulled = false;
    object.add(brokenLine);
  }
  let width = 1;
  let height = 1;
  let pxPer = 1;
  let sized = false;
  const corner = new THREE.Vector3();
  const other = new THREE.Vector3();
  const thinPx = settings.thinPx ?? 0;
  const section = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  /** Whether the element is a long member whose cross-section is drawn under `thinPx` CSS px (in either direction on the screen). */
  const isThin = (el: OverlayElement, camera: THREE.Camera): boolean => {
    const size = el.size;
    let la = 0;
    if (size[1] > size[la]!) la = 1;
    if (size[2] > size[la]!) la = 2;
    const m1 = (la + 1) % 3;
    const m2 = (la + 2) % 3;
    if (size[la]! < 2 * Math.max(size[m1]!, size[m2]!)) return false;
    let k = 0;
    for (const s1 of [-1, 1]) {
      for (const s2 of [-1, 1]) {
        const p: number[] = [el.center[0], el.center[1], el.center[2]];
        p[m1] = p[m1]! + (s1 * size[m1]!) / 2;
        p[m2] = p[m2]! + (s2 * size[m2]!) / 2;
        section[k++]!.set(p[0]!, p[1]!, p[2]!).project(camera);
      }
    }
    const xs = section.map((v) => (v.x * width) / 2);
    const ys = section.map((v) => (v.y * height) / 2);
    const across = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return across / pxPer < thinPx;
  };

  /** Keep the one edge along the member's length that lies nearest its axis on the screen; returns the count kept (1), or `count` when there is none. */
  const keepOneEdge = (el: OverlayElement, camera: THREE.Camera, at: number, count: number): number => {
    let la = 0;
    if (el.size[1] > el.size[la]!) la = 1;
    if (el.size[2] > el.size[la]!) la = 2;
    const mid = corner.set(el.center[0], el.center[1], el.center[2]).project(camera);
    const mx = (mid.x * width) / 2;
    const my = (mid.y * height) / 2;
    let best = -1;
    let bestAway = Infinity;
    for (let k = 0; k < count; k++) {
      const p = (at + k) * 6;
      if (positions[p + la] === positions[p + 3 + la]) continue;
      other.set((positions[p]! + positions[p + 3]!) / 2, (positions[p + 1]! + positions[p + 4]!) / 2, (positions[p + 2]! + positions[p + 5]!) / 2).project(camera);
      const away = Math.hypot((other.x * width) / 2 - mx, (other.y * height) / 2 - my);
      if (away < bestAway) {
        bestAway = away;
        best = p;
      }
    }
    if (best < 0) return count;
    const first = at * 6;
    if (best !== first) for (let i = 0; i < 6; i++) positions[first + i] = positions[best + i]!;
    return 1;
  };

  const shown = new Uint8Array(elements.length).fill(1);
  const eyeAt = new THREE.Vector3();
  const eye: Vec3 = [0, 0, 0];

  return {
    object,
    occluders,
    update(camera: THREE.Camera): number {
      camera.getWorldPosition(eyeAt);
      eye[0] = eyeAt.x;
      eye[1] = eyeAt.y;
      eye[2] = eyeAt.z;
      camera.updateMatrixWorld();
      let n = 0;
      let m = 0;
      for (let i = 0; i < elements.length; i++) {
        if (!shown[i]) continue;
        const el = elements[i]!;
        const style = SOLID_KINDS.has(el.kind) ? settings.solidEdges : 'outline';
        if (isBroken(el)) {
          const count = boxEdges(el.center, el.size, eye, style, brokenPositions, m * 6);
          for (let k = 0; k < count; k++) {
            const p = (m + k) * 6;
            corner.set(brokenPositions[p]!, brokenPositions[p + 1]!, brokenPositions[p + 2]!).project(camera);
            other.set(brokenPositions[p + 3]!, brokenPositions[p + 4]!, brokenPositions[p + 5]!).project(camera);
            brokenDistanceArray[(m + k) * 2] = 0;
            // Normalised device coordinates run -1 to 1, so a unit is half the canvas.
            brokenDistanceArray[(m + k) * 2 + 1] = Math.hypot(((other.x - corner.x) * width) / 2, ((other.y - corner.y) * height) / 2);
          }
          m += count;
          continue;
        }
        let count = boxEdges(el.center, el.size, eye, style, positions, n * 6);
        if (thinPx > 0 && sized && count > 1 && isThin(el, camera)) count = keepOneEdge(el, camera, n, count);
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
      if (brokenGeometry) {
        brokenGeometry.instanceCount = m;
        brokenPositionBuffer.needsUpdate = true;
        brokenDistances.needsUpdate = true;
      }
      return n + m;
    },
    setResolution(w: number, h: number, pxPerCssPx: number): void {
      width = w;
      height = h;
      pxPer = pxPerCssPx;
      sized = true;
      if (brokenMaterial && broken) {
        brokenMaterial.resolution.set(w, h);
        brokenMaterial.linewidth = settings.strokes[0]!.width * pxPerCssPx;
        brokenMaterial.dashSize = broken.dashPx * pxPerCssPx;
        brokenMaterial.gapSize = broken.gapPx * pxPerCssPx;
      }
      settings.strokes.forEach((stroke, i) => {
        for (const m of [solid[i]!, dashed[i]]) {
          if (!m) continue;
          m.resolution.set(w, h);
          m.linewidth = stroke.width * pxPerCssPx;
        }
      });
    },
    setHeld(held: boolean): void {
      lines.forEach((line, i) => {
        line.material = held && dashed[i] ? dashed[i]! : solid[i]!;
      });
    },
    setShown(show: (el: OverlayElement) => boolean): void {
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i]!;
        const on = show(el);
        shown[i] = on ? 1 : 0;
        const occluder = occluderOf.get(el.id);
        if (occluder) occluder.visible = on;
      }
    },
    /** The materials this builder made, for `dispose` and for the paper drawing's own. */
    materials: [solidMaterial, ghostMaterial, ...solid, ...dashed, ...(brokenMaterial ? [brokenMaterial] : [])] as THREE.Material[],
    solidMaterial,
    geometry,
    brokenGeometry,
  };
}

export function designOverlay(elements: readonly OverlayElement[], colours: OverlayColours): DesignOverlay {
  const built = build(elements, colours, {
    occluder: 'depth',
    solidEdges: 'outline',
    strokes: [
      { colour: colours.ink, width: CASING_WIDTH },
      { colour: colours.magenta, width: CORE_WIDTH },
    ],
    dashable: true,
  });
  return {
    object: built.object,
    occluders: built.occluders,
    update: built.update,
    setResolution: built.setResolution,
    setHeld: built.setHeld,
    setShown: built.setShown,
    dispose() {
      built.geometry.dispose();
      for (const m of built.materials) m.dispose();
    },
  };
}

export interface PaperModel {
  /** Add this to the scene. */
  object: THREE.Group;
  /** The group whose children are the element groups, each with `userData.element`, for picking. */
  pickRoot: THREE.Object3D;
  /** Work out each shown element's edges from the camera. Returns the number of edges. */
  update(camera: THREE.Camera): number;
  /** The canvas size in pixels, and the pixels per CSS pixel the line width is scaled by. */
  setResolution(width: number, height: number, pxPerCssPx: number): void;
  /** Which elements are drawn; an element it refuses has no edges, no fill and cannot be picked. */
  setShown(show: (el: OverlayElement) => boolean): void;
  /** Fill this element ink and give the one picked before its paper back. `undefined` picks none. */
  setSelected(elementId: string | undefined): void;
  /** How many edges the 4 px edge of the picked element holds after the last update: 0 when nothing is picked, the picked element is not shown, or the edge is held back. */
  pickedCount(): number;
  /** Draw (the default) or hold back the 4 px edge and its paper keyline of the picked element; its fill does not change. */
  setPickedEdge(show: boolean): void;
  dispose(): void;
}

/**
 * The same machinery as a plain paper drawing, for the model viewer: paper-white solids that hide
 * what is behind them, brick walls hatched, 'box' edges for the solid kinds and 'outline' edges for
 * the rest, one ink line, the scaffold in a broken line, and the picked element filled ink with its edges drawn again at 4 px inside a 3 px paper
 * keyline. No ground, no grid, no colour by status.
 */
export function paperModel(elements: readonly OverlayElement[], colours: OverlayColours): PaperModel {
  const hatch = brickHatch(colours);
  const built = build(elements, colours, {
    occluder: 'paper',
    solidEdges: 'box',
    strokes: [{ colour: colours.ink, width: PAPER_WIDTH }],
    dashable: false,
    wall: hatch,
    broken: { kinds: ['scaffold'], dashPx: 6, gapPx: 4 },
    thinPx: THIN_PX,
  });
  const ink = new THREE.MeshBasicMaterial({ color: colours.ink, ...offset });
  const groupOf = new Map<string, THREE.Object3D>();
  for (const group of built.occluders.children) groupOf.set(group.name, group);
  let selected: { id: string; meshes: { mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }[] } | undefined;

  // The picked element's edges, drawn a second time: a paper keyline under a 4 px ink edge.
  const pickedBuffer = new THREE.InstancedInterleavedBuffer(new Float32Array(9 * 6), 6, 1);
  const pickedPositions = pickedBuffer.array as Float32Array;
  const pickedGeometry = new LineSegmentsGeometry();
  pickedGeometry.setAttribute('instanceStart', new THREE.InterleavedBufferAttribute(pickedBuffer, 3, 0));
  pickedGeometry.setAttribute('instanceEnd', new THREE.InterleavedBufferAttribute(pickedBuffer, 3, 3));
  pickedGeometry.instanceCount = 0;
  const pickedMaterial = (colour: THREE.ColorRepresentation, width: number) =>
    new LineMaterial({ color: colour, linewidth: width, depthTest: true, depthWrite: false, alphaToCoverage: true });
  const keylineMaterial = pickedMaterial(colours.paper, KEYLINE_WIDTH);
  const edgeMaterial = pickedMaterial(colours.ink, PICKED_WIDTH);
  const keyline = new LineSegments2(pickedGeometry, keylineMaterial);
  keyline.renderOrder = 3;
  keyline.frustumCulled = false;
  const edge = new LineSegments2(pickedGeometry, edgeMaterial);
  edge.renderOrder = 4;
  edge.frustumCulled = false;
  built.object.add(keyline, edge);

  let pickedEl: OverlayElement | undefined;
  let edgeOn = true;
  let isShown: (el: OverlayElement) => boolean = () => true;
  const eyeAt = new THREE.Vector3();
  const eye: Vec3 = [0, 0, 0];

  return {
    object: built.object,
    pickRoot: built.occluders,
    update(camera) {
      const count = built.update(camera);
      let picked = 0;
      if (pickedEl && edgeOn && isShown(pickedEl)) {
        camera.getWorldPosition(eyeAt);
        eye[0] = eyeAt.x;
        eye[1] = eyeAt.y;
        eye[2] = eyeAt.z;
        picked = boxEdges(pickedEl.center, pickedEl.size, eye, SOLID_KINDS.has(pickedEl.kind) ? 'box' : 'outline', pickedPositions, 0);
      }
      pickedGeometry.instanceCount = picked;
      pickedBuffer.needsUpdate = true;
      return count;
    },
    pickedCount: () => pickedGeometry.instanceCount,
    setPickedEdge(show) {
      edgeOn = show;
    },
    setResolution(width, height, pxPerCssPx) {
      built.setResolution(width, height, pxPerCssPx);
      // on a view under 320 CSS px wide the hatch is twice as open, so the brick does not close up
      hatch.uniforms.uPeriod!.value = (width / pxPerCssPx < NARROW_VIEW ? 12 : 6) * pxPerCssPx;
      hatch.uniforms.uLine!.value = 1.5 * pxPerCssPx;
      keylineMaterial.resolution.set(width, height);
      keylineMaterial.linewidth = KEYLINE_WIDTH * pxPerCssPx;
      edgeMaterial.resolution.set(width, height);
      edgeMaterial.linewidth = PICKED_WIDTH * pxPerCssPx;
    },
    setShown(show) {
      isShown = show;
      built.setShown(show);
    },
    setSelected(elementId) {
      if (selected) {
        for (const { mesh, material } of selected.meshes) mesh.material = material;
        selected = undefined;
      }
      pickedEl = undefined;
      const group = elementId === undefined ? undefined : groupOf.get(elementId);
      if (elementId === undefined || !group) return;
      pickedEl = elements.find((el) => el.id === elementId);
      const meshes: { mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }[] = [];
      group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const mesh = o as THREE.Mesh;
          meshes.push({ mesh, material: mesh.material });
          mesh.material = ink;
        }
      });
      selected = { id: elementId, meshes };
    },
    dispose() {
      built.geometry.dispose();
      built.brokenGeometry?.dispose();
      for (const m of built.materials) m.dispose();
      hatch.dispose();
      ink.dispose();
      pickedGeometry.dispose();
      keylineMaterial.dispose();
      edgeMaterial.dispose();
    },
  };
}
