import { type KeyboardEvent, type Ref, type RefObject, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { type BuildingElement, type Project, type Vec3, gridLetter } from '../../../shared/types';
import { type GridBubble, NARROW_VIEW, boundsOf, fitView, gridBubbles, nearestWithin } from '../scene/fit';
import { type PaperModel, paperModel, tokenColours } from '../scene/lines';
import { SightLayer, SightLeader, type SightHandle } from './draw/SightLayer';
import { type Rect4, sightLayout } from './draw/sight';
import { cx } from './kit/cx';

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
  /** The tag of the picked element: its mark ('B3', 'C2-C3') and its level ('+6.450'; absent for an element with none). */
  sight?: { mark: string; level?: string };
  /** The element whose top left corner the leader ends on: the plate of the entry, or its first rule. */
  leaderTo?: RefObject<Element | null>;
  /** A positioned element that holds both this view and `leaderTo` (the sheet): the leader is drawn in it. */
  leaderHost?: RefObject<HTMLElement | null>;
  /** The reticle's ring rests on the picked element until the first pick (the default). Give false when a part has already been picked in this session. */
  rest?: boolean;
  /** Play the cue of M2 for the element that is `selected` when the view is first drawn. */
  cue?: boolean;
  /** The cue's motion starts now: the page times its own part of the cue (the title's wipe, the entry, the question row) from this call. */
  onCueStart?: () => void;
  /** The cue has ended (played through, or cut short by a touch). */
  onCueEnd?: () => void;
}

// The cue's times in ms from its start, for the page's own parts.
/** The members have plotted. */
export const CUE_PLOT_MS = 450;
/** The element inks; the tag and the title wipe in. */
export const CUE_INK_MS = 1150;
/** Its 4 px edge and keyline. */
export const CUE_EDGE_MS = 1270;
/** The leader starts. */
export const CUE_LEADER_MS = 1300;
/** The leader lands: the entry is drawn from that corner and the schedule's empty ruling goes. */
export const CUE_ENTRY_MS = 1700;
/** The question row. */
export const CUE_ASK_MS = 1900;
/** The cue is over. */
export const CUE_END_MS = 2100;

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
export function ModelView({ project, shown, selected, onPick, unsupported, label, ref, onStep, sight, leaderTo, leaderHost, rest, cue, onCueStart, onCueEnd }: Props) {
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
  // what the loop and the layout read: the picked id, and the page's tag and places
  const selectedId = useRef(selected);
  const live = useRef({ sight, leaderTo, leaderHost });
  live.current = { sight, leaderTo, leaderHost };
  const relayout = useRef<() => void>(undefined);
  const [pressN, setPressN] = useState(0);
  const [tagAt, setTagAt] = useState<{ rows: boolean; at: [number, number] }>();
  const [route, setRoute] = useState<[number, number][]>();
  const [clip, setClip] = useState<Rect4>();
  const lastSelected = useRef(selected);
  // The cue of M2: asked for, and not for a person who asked for less motion. It plays once for this mounted view.
  const reduced = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [cueOn, setCueOn] = useState(Boolean(cue) && !reduced);
  const [cueGo, setCueGo] = useState(false);
  const [cueFrom, setCueFrom] = useState<{ x: number; y: number }>();
  const cueStage = useRef<'wait' | 'play' | 'done'>(Boolean(cue) && !reduced ? 'wait' : 'done');
  const cueCalls = useRef({ onCueStart, onCueEnd });
  cueCalls.current = { onCueStart, onCueEnd };
  const reducedEnded = useRef(false);

  // With reduced motion there is no cue: the page is told at once and shows the picked state from the first paint.
  useEffect(() => {
    if (!cue || !reduced || reducedEnded.current) return;
    reducedEnded.current = true;
    cueCalls.current.onCueEnd?.();
  }, [cue, reduced]);

  useEffect(() => {
    const el = host.current;
    const canvasEl = canvasHost.current;
    if (!el || !canvasEl) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      canvasEl.textContent = unsupportedText.current;
      if (cueStage.current === 'wait') {
        cueStage.current = 'done';
        setCueOn(false);
        cueCalls.current.onCueEnd?.();
      }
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
    // The leader is hidden while the model turns and laid out again 300 ms after the view last changed.
    let settle: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(settle);
      setRoute(undefined);
      settle = setTimeout(() => relayout.current?.(), 300);
    };
    controls.addEventListener('change', onChange);
    const spot = new THREE.Vector3();
    const toPixels = (p: Vec3): { x: number; y: number } => {
      spot.set(p[0], p[1], p[2]).project(camera);
      return { x: ((spot.x + 1) / 2) * el.clientWidth, y: ((1 - spot.y) / 2) * el.clientHeight };
    };
    // The cue's layout, once, after the first fit: where the reticle sets out from (the middle of the model) and the
    // heights of the three wipes of the plot (the model's foot, then the tops of two storeys), in px from the host's top.
    let cueLaid = false;
    const layCue = () => {
      if (cueLaid || cueStage.current === 'done' || selectedId.current === undefined) return;
      cueLaid = true;
      camera.updateMatrixWorld();
      const at = corners.map(toPixels);
      const xs = at.map((c) => c.x);
      const ys = at.map((c) => c.y);
      setCueFrom({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
      const levels = project.levels;
      if (levels.length < 2) return;
      const storeys = levels.length - 1;
      const yAt = (f: number): number => {
        const k = f * storeys;
        const i = Math.min(Math.floor(k), storeys - 1);
        const height = levels[i]! + (levels[i + 1]! - levels[i]!) * (k - i);
        return toPixels([(bounds.min[0] + bounds.max[0]) / 2, height, (bounds.min[2] + bounds.max[2]) / 2]).y;
      };
      el.style.setProperty('--p0', `${Math.max(...ys)}px`);
      el.style.setProperty('--p1', `${yAt(1 / 3)}px`);
      el.style.setProperty('--p2', `${yAt(2 / 3)}px`);
    };
    const refit = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width === 0 || height === 0) return;
      dir.copy(camera.position).sub(controls.target).normalize();
      bubbles = gridBubbles(project, bounds, [camera.position.x, camera.position.y, camera.position.z], width < NARROW_VIEW);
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
      relayout.current?.();
      layCue();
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
    const frameNow = () => {
      camera.updateMatrixWorld();
      let reticle: { x: number; y: number } | undefined;
      const id = selectedId.current;
      if (id !== undefined) {
        for (const group of model.pickRoot.children) {
          const element = group.userData.element as BuildingElement | undefined;
          if (element?.id === id && group.visible) {
            reticle = toPixels(element.center);
            break;
          }
        }
      }
      return {
        width: el.clientWidth,
        height: el.clientHeight,
        bubbles: bubbles.map((b) => {
          const at = toPixels(b.at);
          const from = toPixels(b.from);
          return { x: at.x, y: at.y, fromX: from.x, fromY: from.y };
        }),
        ...(reticle ? { reticle } : {}),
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

    // The cue: held on its first frame (the grid alone) until the fonts are in and the page's motion has started
    // (never behind the language block), then one thing at a time. It ends at its end, by a touch, or with the effect.
    let alive = true;
    let cueTimers: ReturnType<typeof setTimeout>[] = [];
    let cueWatch: MutationObserver | undefined;
    const clearCue = () => {
      for (const timer of cueTimers) clearTimeout(timer);
      cueTimers = [];
      cueWatch?.disconnect();
      cueWatch = undefined;
    };
    const endCue = () => {
      if (cueStage.current === 'done') return;
      cueStage.current = 'done';
      clearCue();
      model.setPickedEdge(true);
      model.setSelected(selectedId.current);
      render();
      setCueOn(false);
      setCueFrom(undefined);
      setCueGo(false);
      cueCalls.current.onCueEnd?.();
    };
    const beginCue = () => {
      if (!alive || cueStage.current !== 'wait') return;
      clearCue();
      if (selectedId.current === undefined) {
        endCue();
        return;
      }
      cueStage.current = 'play';
      setCueGo(true);
      cueCalls.current.onCueStart?.();
      cueTimers.push(
        setTimeout(() => {
          model.setPickedEdge(false);
          model.setSelected(selectedId.current);
          render();
        }, CUE_INK_MS),
        setTimeout(() => {
          model.setPickedEdge(true);
          render();
        }, CUE_EDGE_MS),
        setTimeout(endCue, CUE_END_MS),
      );
    };
    if (cueStage.current === 'wait') {
      // Sheet puts `go` on its own .page element, never on <html>.
      const sheet = el.closest('.page');
      const moving = () => !!sheet?.classList.contains('go') || !document.documentElement.classList.contains('js');
      void document.fonts.ready.then(() => {
        if (!alive || cueStage.current !== 'wait') return;
        if (moving()) {
          beginCue();
          return;
        }
        cueWatch = new MutationObserver(() => {
          if (moving()) beginCue();
        });
        if (sheet) cueWatch.observe(sheet, { attributes: true, attributeFilter: ['class'] });
      });
    }

    // A tap picks; a drag turns. Tell them apart by how far the pointer moved.
    let down: { x: number; y: number } | undefined;
    const ray = new THREE.Raycaster();
    const onDown = (e: PointerEvent) => {
      endCue();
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
    /** The box of a group's eight projected corners in client pixels; absent when a corner is behind the camera. `box` is left holding the group's world box. */
    const screenBox = (group: THREE.Object3D, rect: DOMRect): Rect4 | undefined => {
      camera.updateMatrixWorld();
      box.setFromObject(group);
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
      return behind ? undefined : [left, top, right, bottom];
    };
    const columnNear = (x: number, y: number, rect: DOMRect, hitDistance: number | undefined): BuildingElement | undefined => {
      let best: { element: BuildingElement; away: number } | undefined;
      for (const group of model.pickRoot.children) {
        const element = group.userData.element as BuildingElement;
        if (element.kind !== 'column' || !group.visible) continue;
        const around = screenBox(group, rect);
        if (hitDistance !== undefined && box.distanceToPoint(camera.position) >= hitDistance) continue;
        if (!around) continue;
        const [left, top, right, bottom] = around;
        const padX = Math.max(0, (HIT_PX - (right - left)) / 2);
        const padY = Math.max(0, (HIT_PX - (bottom - top)) / 2);
        if (x < left - padX || x > right + padX || y < top - padY || y > bottom + padY) continue;
        const away = Math.abs(x - (left + right) / 2);
        if (!best || away < best.away) best = { element, away };
      }
      return best?.element;
    };
    // The tag and the leader of the picked element, laid out once the view has settled (never from the loop).
    relayout.current = () => {
      const id = selectedId.current;
      const { sight: tag, leaderTo: to, leaderHost: hostRef } = live.current;
      let picked: THREE.Object3D | undefined;
      for (const group of model.pickRoot.children) {
        if ((group.userData.element as BuildingElement | undefined)?.id === id && group.visible) picked = group;
      }
      if (id === undefined || !picked || !tag || !layer.current) {
        setTagAt(undefined);
        setRoute(undefined);
        return;
      }
      const M = el.getBoundingClientRect();
      const holder = hostRef?.current ?? undefined;
      const origin = holder ? holder.getBoundingClientRect() : M;
      const here = frameNow().reticle;
      if (!here) return;
      const at: [number, number] = [M.left + here.x - origin.left, M.top + here.y - origin.top];
      const bubblesAt = frameNow().bubbles.map((b) => ({
        c: [M.left + b.x - origin.left, M.top + b.y - origin.top] as [number, number],
        r: 11.5 + 8,
      }));
      const columns: Rect4[] = [];
      for (const group of model.pickRoot.children) {
        const element = group.userData.element as BuildingElement | undefined;
        if (!element || element.kind !== 'column' || element.id === id || !group.visible) continue;
        const around = screenBox(group, M);
        if (around) columns.push([around[0] - origin.left - 3, around[1] - origin.top - 3, around[2] - origin.left + 3, around[3] - origin.top + 3]);
      }
      const [w1, w2] = layer.current.textWidths();
      const frame: Rect4 = [M.left - origin.left, M.top - origin.top, M.right - origin.left, M.bottom - origin.top];
      const input = { at, frame, bubbles: bubblesAt, columns, w1, w2 };
      const end = to?.current && holder ? to.current.getBoundingClientRect() : undefined;
      if (end) {
        const T: [number, number] = [end.left - origin.left, end.top - origin.top];
        const out = sightLayout({ ...input, target: T, below: T[1] > M.bottom - origin.top - 6, stop: T[0] - 18 });
        setTagAt(out.tag);
        setRoute(out.route);
        setClip(frame);
      } else {
        const out = sightLayout({ ...input, target: [frame[0], frame[3]], below: true });
        setTagAt(out.tag);
        setRoute(undefined);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    return () => {
      alive = false;
      clearCue();
      if (cueStage.current === 'play') endCue();
      clearTimeout(settle);
      relayout.current = undefined;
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
    model.setSelected(cueOn ? undefined : selected);
    selectedId.current = selected;
    render?.();
  }, [shown, selected, project, cueOn]);

  // Every pick after the view's first render is a press: the ring closes once on the reticle.
  useEffect(() => {
    if (lastSelected.current === selected) return;
    lastSelected.current = selected;
    if (selected !== undefined) setPressN((n) => n + 1);
  }, [selected]);

  // The tag and the leader are laid out after the texts stand in the layer, so they are measured as drawn.
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => relayout.current?.());
    return () => cancelAnimationFrame(id);
  }, [selected, sight?.mark, sight?.level]);

  return (
    <>
      <div ref={host} className={cx('mv-view', cueOn && 'is-cue', cueGo && 'sg-go')} role="application" aria-label={label} tabIndex={0} onKeyDown={onKey} style={{ position: 'relative' }}>
        <div ref={canvasHost} className="mv-canvas" />
        <SightLayer
          ref={layer}
          names={names}
          rest={rest !== false && pressN === 0}
          press={pressN}
          cueFrom={cueOn ? cueFrom : undefined}
          go={cueGo}
          {...(sight && tagAt ? { tag: { ...sight, ...tagAt } } : {})}
        />
      </div>
      {leaderHost?.current && !(cueOn && !cueGo)
        ? createPortal(<SightLeader route={route} clip={clip} drawMs={cueOn ? 400 : 300} delayMs={cueOn ? CUE_LEADER_MS : 0} />, leaderHost.current)
        : null}
    </>
  );
}
