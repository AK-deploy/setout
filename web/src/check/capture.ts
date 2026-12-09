import * as THREE from 'three';
import type { Anchor, BuildingElement, Project } from '../../../shared/types';
import { buildElements, designLights, designMaterials, gridLines, idMaterials } from '../scene/build';
import { type ChosenMark, MIN_AREA, type Scope, chooseMarks, convexHull, MIN_VISIBLE } from '../../../shared/check/marks';
import { readIds } from '../../../shared/check/visible';
import type { RunView } from '../../../shared/api';
import { EncodeError } from './problem';
import { anchorMatrix, poseFromCamera } from '../pose/arCamera';
import { captureView, focalPx, photoErrorCm } from './view';

/** A chosen element with its distance from the camera. */
export interface CapturedMark extends ChosenMark {
  /** Metres from the camera to the centre of the element, in model metres. */
  depth: number;
}

/** What one check is made from: the site photo, the design from the same position, and the elements to judge. */
export interface Capture {
  width: number;
  height: number;
  photo: HTMLCanvasElement;
  design: HTMLCanvasElement;
  marks: CapturedMark[];
  /** The camera of this picture, for drawing on it later. Absent when nothing was chosen. */
  view?: RunView;
  /** Elements in view and in scope that did not fit in this check. */
  leftOut: number;
  /** Elements in scope that are in view but mostly hidden behind others from here. */
  hidden: number;
  /** Ids of every element that can be judged from here (large enough and not mostly hidden), chosen or not. */
  inView: string[];
}

const PAPER = 0xf3efe6;

/** The design, drawn two ways from the same elements: to be looked at, and to be read by index. */
export class DesignScenes {
  readonly shown = new THREE.Scene();
  readonly ids = new THREE.Scene();
  private readonly idRoot: THREE.Group;
  private readonly target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true });

  constructor(readonly project: Project) {
    this.shown.background = new THREE.Color(PAPER);
    this.shown.add(...designLights());
    this.shown.add(buildElements(project.elements, designMaterials(1, true)));
    this.shown.add(gridLines(project.gridX, project.gridZ));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshBasicMaterial({ color: 0xe6e0d2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    this.shown.add(floor);
    this.ids.background = new THREE.Color(0x000000);
    this.idRoot = buildElements(project.elements, idMaterials(project.elements));
    this.ids.add(this.idRoot);
  }

  /** Which elements the camera sees, and where. */
  see(renderer: THREE.WebGLRenderer, camera: THREE.Camera, width: number, height: number) {
    this.target.setSize(width, height);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.ids, camera);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(this.target, 0, 0, width, height, pixels);
    const seen = readIds(pixels, width, height);

    // How much of each element would show with nothing in front of it: draw it alone and count.
    // Only the patch of the picture its box projects to is read back, so this stays quick.
    const groups = this.idRoot.children;
    for (const g of groups) g.visible = false;
    for (const [index, s] of seen) {
      const group = groups[index - 1];
      if (!group || s.area < MIN_AREA) continue;
      const corners = projectBox(group.userData.element as BuildingElement, camera, width, height);
      const xs = corners?.map((c) => c[0]) ?? [0, width];
      const ys = corners?.map((c) => c[1]) ?? [0, height];
      const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 2);
      const x1 = Math.min(width, Math.ceil(Math.max(...xs)) + 2);
      const y0 = Math.max(0, Math.floor(Math.min(...ys)) - 2);
      const y1 = Math.min(height, Math.ceil(Math.max(...ys)) + 2);
      if (x1 <= x0 || y1 <= y0) continue;
      group.visible = true;
      renderer.clear();
      renderer.render(this.ids, camera);
      group.visible = false;
      const patch = new Uint8Array((x1 - x0) * (y1 - y0) * 4);
      // The target's rows run bottom-up.
      renderer.readRenderTargetPixels(this.target, x0, height - y1, x1 - x0, y1 - y0, patch);
      let whole = 0;
      for (let i = 0; i < patch.length; i += 4) if (patch[i] !== 0 || patch[i + 1] !== 0) whole++;
      s.whole = Math.max(whole, s.pixels);
    }
    for (const g of groups) g.visible = true;
    renderer.setRenderTarget(before);
    return seen;
  }

  dispose() {
    this.target.dispose();
  }
}

/** Draw a scene at an exact pixel size and copy it out before the next frame clears it. */
export function renderToCanvas(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number): HTMLCanvasElement {
  const size = renderer.getSize(new THREE.Vector2());
  const ratio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  out.getContext('2d')?.drawImage(renderer.domElement, 0, 0, width, height);
  renderer.setPixelRatio(ratio);
  renderer.setSize(size.x, size.y, false);
  return out;
}

/** The corners of an element's box as seen by the camera, in pixels. Undefined if any is behind it. */
function projectBox(el: BuildingElement, camera: THREE.Camera, width: number, height: number): [number, number][] | undefined {
  const pts: [number, number][] = [];
  const v = new THREE.Vector3();
  for (const dx of [-0.5, 0.5]) {
    for (const dy of [-0.5, 0.5]) {
      for (const dz of [-0.5, 0.5]) {
        v.set(el.center[0] + dx * el.size[0], el.center[1] + dy * el.size[1], el.center[2] + dz * el.size[2]);
        v.applyMatrix4(camera.matrixWorldInverse);
        if (v.z > -0.05) return undefined;
        v.applyMatrix4(camera.projectionMatrix);
        pts.push([((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height]);
      }
    }
  }
  return pts;
}

export interface CaptureOptions {
  renderer: THREE.WebGLRenderer;
  designs: DesignScenes;
  camera: THREE.PerspectiveCamera;
  /** The site photo: a camera frame, or a render of the simulated site. */
  photo: HTMLCanvasElement;
  scope: Scope;
  storey: number | 'all';
  /** The sheet the camera stands at: with it, a check carries the figure a photograph of the same view would carry. */
  sheet?: { anchor: Anchor; project: Project };
}

/** Find what the camera sees of the design, and draw the design from the same position as the photo. */
export function capture(options: CaptureOptions): Capture {
  const { renderer, designs, camera, photo, scope, storey, sheet } = options;
  const width = photo.width;
  const height = photo.height;
  camera.updateMatrixWorld();
  const eye = camera.getWorldPosition(new THREE.Vector3());
  const forward = camera.getWorldDirection(new THREE.Vector3());
  const seen = designs.see(renderer, camera, width, height);
  const chosen = chooseMarks(designs.project.elements, seen, scope, storey);
  const design = renderToCanvas(renderer, designs.shown, camera, width, height);
  const marks: CapturedMark[] = chosen.marks.map((m) => {
    const corners = projectBox(m.element, camera, width, height);
    // An element with a corner behind the camera has no clean outline: fall back to its visible box.
    const hull = corners
      ? convexHull(corners).map(([x, y]) => [x / width, y / height] as [number, number])
      : ([[m.box[0], m.box[1]], [m.box[2], m.box[1]], [m.box[2], m.box[3]], [m.box[0], m.box[3]]] as [number, number][]);
    const depth = Math.round(eye.distanceTo(new THREE.Vector3(...m.element.center)) * 1000) / 1000;
    return { ...m, hull, depth };
  });
  const judgeable = (i: number) => {
    const s = seen.get(i + 1);
    return s !== undefined && s.area >= MIN_AREA && (s.whole === undefined || s.pixels / s.whole >= MIN_VISIBLE);
  };
  const inView = designs.project.elements.filter((_, i) => judgeable(i)).map((e) => e.id);
  const captured =
    marks.length > 0
      ? captureView({ fovDeg: camera.fov, height, eye: [eye.x, eye.y, eye.z], forward: [forward.x, forward.y, forward.z], depths: marks.map((m) => m.depth) })
      : undefined;
  // The figure a photograph of this view would carry, by the photo check's own error model; only for an upright sheet.
  let figure: number | undefined;
  if (captured && sheet && sheet.anchor.kind === 'upright') {
    const modelToCode = anchorMatrix(sheet.anchor, sheet.project);
    const centres = marks.map((m) => new THREE.Vector3(...m.element.center));
    figure = photoErrorCm({
      pose: poseFromCamera(camera, modelToCode),
      k: { f: focalPx(camera.fov, height), cx: width / 2, cy: height / 2 },
      width,
      height,
      codeSize: sheet.anchor.codeSize,
      points: centres.map((c) => c.clone().applyMatrix4(modelToCode).toArray() as [number, number, number]),
      depths: centres.map((c) => -c.clone().applyMatrix4(camera.matrixWorldInverse).z),
    });
  }
  const view = captured && figure !== undefined ? { ...captured, photoErrorCm: figure } : captured;
  return { width, height, photo, design, marks, ...(view ? { view } : {}), leftOut: chosen.leftOut, hidden: chosen.hidden, inView };
}

export function toJpeg(canvas: HTMLCanvasElement, quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new EncodeError())), 'image/jpeg', quality);
  });
}
