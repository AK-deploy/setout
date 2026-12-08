import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { BuildingElement, Project } from '../../../shared/types';
import { type PaperModel, paperModel, tokenColours } from '../scene/lines';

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
}

/** The smallest square a finger can hit (docs/DESIGN.md 3.5). A column is thinner than that on a phone. */
const HIT_PX = 48;
/** Parts that sit against a column. A tap that lands on one of these is meant for it, not for the column behind it. */
const FRAME_KINDS: ReadonlySet<string> = new Set(['beam', 'plinth_beam', 'slab', 'chajja']);

/** The design model drawn plain, as ink lines on paper. Drag to turn, pinch or scroll to zoom, tap an element. */
export function ModelView({ project, shown, selected, onPick, unsupported, label }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ model?: PaperModel; render?: () => void }>({});
  const pick = useRef(onPick);
  pick.current = onPick;
  const unsupportedText = useRef(unsupported);
  unsupportedText.current = unsupported;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      el.textContent = unsupportedText.current;
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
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
    controls.minDistance = 2;
    controls.maxDistance = span * 6;

    let frame = 0;
    let dirty = true;
    const render = () => {
      dirty = true;
    };
    state.current.render = render;
    controls.addEventListener('change', render);
    const resize = () => {
      const { clientWidth, clientHeight } = el;
      if (clientWidth === 0 || clientHeight === 0) return;
      renderer.setSize(clientWidth, clientHeight, false);
      const ratio = renderer.getPixelRatio();
      model.setResolution(clientWidth * ratio, clientHeight * ratio, ratio);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      dirty = true;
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
      }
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
      pick.current(direct?.kind === 'column' ? direct : (near ?? direct));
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

  return <div ref={host} className="mv-view" role="img" aria-label={label} />;
}
