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

const CASING_WIDTH = 5;
const CORE_WIDTH = 2.5;
const PAPER_WIDTH = 1.5;
const PICKED_WIDTH = 4;
const KEYLINE_WIDTH = 10;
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
}

const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } as const;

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
    (el) => (SOLID_KINDS.has(el.kind) ? solidMaterial : ghostMaterial),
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

  const lineMaterial = (stroke: Stroke, dashed: boolean) =>
    new LineMaterial({
      color: stroke.colour,
      linewidth: stroke.width,
      depthTest: true,
      depthWrite: false,
      alphaToCoverage: true,
      ...(dashed ? { dashed: true, dashSize: DASH, gapSize: GAP } : {}),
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
      let n = 0;
      for (let i = 0; i < elements.length; i++) {
        if (!shown[i]) continue;
        const el = elements[i]!;
        const style = SOLID_KINDS.has(el.kind) ? settings.solidEdges : 'outline';
        const count = boxEdges(el.center, el.size, eye, style, positions, n * 6);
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
    setResolution(width: number, height: number, pxPerCssPx: number): void {
      settings.strokes.forEach((stroke, i) => {
        for (const m of [solid[i]!, dashed[i]]) {
          if (!m) continue;
          m.resolution.set(width, height);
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
    materials: [solidMaterial, ghostMaterial, ...solid, ...dashed] as THREE.Material[],
    solidMaterial,
    geometry,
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
 * what is behind them, 'box' edges for the solid kinds and 'outline' edges for the rest, one ink
 * line, and the picked element filled ink with its edges drawn again at 4 px inside a 3 px paper
 * keyline. No ground, no grid, no colour by status.
 */
export function paperModel(elements: readonly OverlayElement[], colours: OverlayColours): PaperModel {
  const built = build(elements, colours, {
    occluder: 'paper',
    solidEdges: 'box',
    strokes: [{ colour: colours.ink, width: PAPER_WIDTH }],
    dashable: false,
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
      for (const m of built.materials) m.dispose();
      ink.dispose();
      pickedGeometry.dispose();
      keylineMaterial.dispose();
      edgeMaterial.dispose();
    },
  };
}
