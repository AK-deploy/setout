import { type KeyboardEvent, type Ref, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { type BuildingElement, type Project, type Vec3, gridLetter } from '../../../shared/types';
import { type GridBubble, boundsOf, fitView, gridBubbles, nearestWithin } from '../scene/fit';
import { type PaperModel, paperModel, tokenColours } from '../scene/lines';
import { SightLayer, type SightHandle } from './draw/SightLayer';

interface Props {
  project: Project;
  /** Which elements are drawn. All when omitted. */
  shown?: (el: BuildingElement) => boolean;
  /** The element drawn filled ink. */
  selected?: string | undefined;
  onPick?: (element: BuildingElement | undefined) => void;
  /** Shown instead of the model when this browser has no WebGL. */
  unsupported: string;
  label: string;
  ref?: Ref<ModelViewHandle>;
  /** The arrow keys on the focused model: the page picks the next (1) or the previous (-1) part of its schedule order. */
  onStep?: (dir: 1 | -1) => void;
}

export interface ModelViewHandle {
  /** Turn the model a twelfth of a turn: -1 to the left, 1 to the right. */
  turn(dir: -1 | 1): void;
  /** Zoom one step: 1 in, -1 out, between the fitted view and 2.4 times nearer. */
  zoom(dir: -1 | 1): void;
}

const MAX_ZOOM = 2.4;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The smallest square a finger can hit (docs/DESIGN.md 3.5). A column is thinner than that on a phone. */
const HIT_PX = 48;
/** Parts that sit against a column. A tap that lands on one of these is meant for it, not for the column behind it. */
const FRAME_KINDS: ReadonlySet<string> = new Set(['beam', 'plinth_beam', 'slab', 'chajja']);

/** The design model drawn plain, as ink lines on paper, fitted to its grid bubbles. Turn it by a drag or by the handle, zoom by a pinch or by the handle, touch a part to pick it. */
export function ModelView({ project, shown, selected, onPick, unsupported, label, ref, onStep }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const layer = useRef<SightHandle>(null);
  const api = useRef<ModelViewHandle | undefined>(undefined);
  const step = useRef(onStep);
  step.current = onStep;
  const names = useMemo(
    () => [...project.gridX.map((_, i) => String(i + 1)), ...project.gridZ.map((_, i) => gridLetter(i))],
    [project],
  );
  useImperativeHandle(ref, () => ({ turn: (d) => api.current?.turn(d), zoom: (d) => api.current?.zoom(d) }), []);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      step.current?.(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      step.current?.(-1);
    }
  };
  const state = useRef<{ model?: PaperModel; render?: () => void }>({});
  const pick = useRef(onPick);
  pick.current = onPick;
  const unsupportedText = useRef(unsupported);
  unsupportedText.current = unsupported;

  useEffect(() => {
    const el = host.current;
    const canvasEl = canvasHost.current;
    if (!el || !canvasEl) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      canvasEl.textContent = unsupportedText.current;
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    canvasEl.appendChild(renderer.domElement);
    const colours = tokenColours();
    renderer.setClearColor(colours.paper, 1);
    const scene = new THREE.Scene();
    const model = paperModel(project.elements, colours);
    scene.add(model.object);
    state.current.model = model;

    const w = project.gridX[project.gridX.length - 1] ?? 10;
    const d = project.gridZ[project.gridZ.length - 1] ?? 8;
    const h = project.levels[project.levels.length - 1] ?? 9;
    const span = Math.max(w, d, h);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
    camera.position.set(w / 2 - span * 1.1, h * 0.75 + span * 0.35, d / 2 + span * 1.45);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(w / 2, h * 0.38, d / 2);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;

    const bounds = boundsOf(project.elements);
    const corners: Vec3[] = [];
    for (let i = 0; i < 8; i++) {
      corners.push([i & 1 ? bounds.max[0] : bounds.min[0], i & 2 ? bounds.max[1] : bounds.min[1], i & 4 ? bounds.max[2] : bounds.min[2]]);
    }
    const dir = camera.position.clone().sub(controls.target).normalize();
    let bubbles: GridBubble[] = [];
    let fitDistance = 1;
    let zoom = 1;

    let frame = 0;
    let dirty = true;
    const render = () => {
      dirty = true;
    };
    state.current.render = render;
    controls.addEventListener('change', render);
    const refit = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width === 0 || height === 0) return;
      dir.copy(camera.position).sub(controls.target).normalize();
      bubbles = gridBubbles(project, bounds, [camera.position.x, camera.position.y, camera.position.z]);
      let view;
      try {
        view = fitView(corners, bubbles.map((b) => b.at), [dir.x, dir.y, dir.z], camera.fov, { width, height });
      } catch (error) {
        // a canvas smaller than its margins: the camera is left as it is
        if (error instanceof RangeError) return;
        throw error;
      }
      controls.target.set(...view.target);
      fitDistance = Math.hypot(view.position[0] - view.target[0], view.position[1] - view.target[1], view.position[2] - view.target[2]);
      camera.position.copy(controls.target).addScaledVector(dir, fitDistance / zoom);
      controls.minDistance = fitDistance / MAX_ZOOM;
      controls.maxDistance = fitDistance;
      controls.update();
      dirty = true;
    };
    controls.addEventListener('end', () => {
      zoom = clamp(fitDistance / camera.position.distanceTo(controls.target), 1, MAX_ZOOM);
      refit();
    });
    const resize = () => {
      const { clientWidth, clientHeight } = el;
      if (clientWidth === 0 || clientHeight === 0) return;
      renderer.setSize(clientWidth, clientHeight, false);
      const ratio = renderer.getPixelRatio();
      model.setResolution(clientWidth * ratio, clientHeight * ratio, ratio);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      dirty = true;
      refit();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const moved = controls.update();
      if (dirty || moved) {
        dirty = false;
        model.update(camera);
        renderer.render(scene, camera);
        layer.current?.place(frameNow());
      }
    };
    const spot = new THREE.Vector3();
    const toPixels = (p: Vec3): { x: number; y: number } => {
      spot.set(p[0], p[1], p[2]).project(camera);
      return { x: ((spot.x + 1) / 2) * el.clientWidth, y: ((1 - spot.y) / 2) * el.clientHeight };
    };
    const frameNow = () => {
      camera.updateMatrixWorld();
      return {
        width: el.clientWidth,
        height: el.clientHeight,
        bubbles: bubbles.map((b) => {
          const at = toPixels(b.at);
          const from = toPixels(b.from);
          return { x: at.x, y: at.y, fromX: from.x, fromY: from.y };
        }),
      };
    };
    api.current = {
      turn(d) {
        const offset = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), (-d * Math.PI) / 6);
        camera.position.copy(controls.target).add(offset);
        controls.update();
        refit();
      },
      zoom(d) {
        zoom = clamp(zoom * (d > 0 ? 1.25 : 1 / 1.25), 1, MAX_ZOOM);
        dir.copy(camera.position).sub(controls.target).normalize();
        camera.position.copy(controls.target).addScaledVector(dir, fitDistance / zoom);
        controls.update();
        dirty = true;
      },
    };
    loop();

    // A tap picks; a drag turns. Tell them apart by how far the pointer moved.
    let down: { x: number; y: number } | undefined;
    const ray = new THREE.Raycaster();
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (!down || !pick.current) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(model.pickRoot.children, true).find((i) => i.object.visible && i.object.parent?.visible);
      const direct = hit?.object.parent?.userData.element as BuildingElement | undefined;
      // A column is a few pixels wide on a phone. A tap inside a 48 px square around one picks it, as long as nothing
      // of the frame (a beam, a slab) was hit and the column is nearer than what was.
      const near = direct && FRAME_KINDS.has(direct.kind) ? undefined : columnNear(e.clientX, e.clientY, rect, hit?.distance);
      const hitEl = direct?.kind === 'column' ? direct : (near ?? direct);
      if (hitEl) {
        pick.current(hitEl);
        return;
      }
      // Nothing was hit: the nearest part within 28 px of the touch.
      camera.updateMatrixWorld();
      const points: { id: string; x: number; y: number }[] = [];
      const byId = new Map<string, BuildingElement>();
      for (const group of model.pickRoot.children) {
        const element = group.userData.element as BuildingElement | undefined;
        if (!element || !group.visible) continue;
        spot.set(element.center[0], element.center[1], element.center[2]).project(camera);
        if (spot.z > 1) continue;
        points.push({ id: element.id, x: rect.left + ((spot.x + 1) / 2) * rect.width, y: rect.top + ((1 - spot.y) / 2) * rect.height });
        byId.set(element.id, element);
      }
      const id = nearestWithin(points, e.clientX, e.clientY, 28);
      pick.current(id === undefined ? undefined : byId.get(id));
    };
    const box = new THREE.Box3();
    const corner = new THREE.Vector3();
    const columnNear = (x: number, y: number, rect: DOMRect, hitDistance: number | undefined): BuildingElement | undefined => {
      camera.updateMatrixWorld();
      let best: { element: BuildingElement; away: number } | undefined;
      for (const group of model.pickRoot.children) {
        const element = group.userData.element as BuildingElement;
        if (element.kind !== 'column' || !group.visible) continue;
        box.setFromObject(group);
        if (hitDistance !== undefined && box.distanceToPoint(camera.position) >= hitDistance) continue;
        let left = Infinity;
        let right = -Infinity;
        let top = Infinity;
        let bottom = -Infinity;
        let behind = false;
        for (let i = 0; i < 8; i++) {
          corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
          if (corner.z > 1) behind = true;
          const sx = rect.left + ((corner.x + 1) / 2) * rect.width;
          const sy = rect.top + ((1 - corner.y) / 2) * rect.height;
          left = Math.min(left, sx);
          right = Math.max(right, sx);
          top = Math.min(top, sy);
          bottom = Math.max(bottom, sy);
        }
        if (behind) continue;
        const padX = Math.max(0, (HIT_PX - (right - left)) / 2);
        const padY = Math.max(0, (HIT_PX - (bottom - top)) / 2);
        if (x < left - padX || x > right + padX || y < top - padY || y > bottom + padY) continue;
        const away = Math.abs(x - (left + right) / 2);
        if (!best || away < best.away) best = { element, away };
      }
      return best?.element;
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      model.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = undefined;
      state.current = {};
    };
  }, [project]);

  // Which elements are drawn, and the one picked, are applied to the built model without rebuilding it.
  useEffect(() => {
    const { model, render } = state.current;
    if (!model) return;
    model.setShown(shown ?? (() => true));
    model.setSelected(selected);
    render?.();
  }, [shown, selected, project]);

  return (
    <div ref={host} className="mv-view" role="application" aria-label={label} tabIndex={0} onKeyDown={onKey} style={{ position: 'relative' }}>
      <div ref={canvasHost} className="mv-canvas" />
      <SightLayer ref={layer} names={names} />
    </div>
  );
}
