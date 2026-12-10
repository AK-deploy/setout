import { type Ref, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { DEMO_DEFECTS, applyDefects } from '../../../../shared/demo';
import type { Scope } from '../../../../shared/check/marks';
import type { Anchor, Project } from '../../../../shared/types';
import { type Capture, DesignScenes, capture, renderToCanvas, toJpeg } from '../../check/capture';
import { buildSite } from '../../scene/site';
import { SWAY, TURN_STEP, sceneFit, swayYaw } from './site-view';

// The capture is larger than the screen view: each element is judged on a crop of it.
export const SITE_W = 1600;
export const SITE_H = 1200;
const W = SITE_W;
const H = SITE_H;
// The lens of a typical phone's main camera: focal length 0.78 of the frame's long side. The
// live view and the server's photo check assume the same when a camera says nothing of its own.
const FOV = (2 * Math.atan(H / 2 / (0.78 * W)) * 180) / Math.PI;

interface View {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  site: ReturnType<typeof buildSite>;
  designs: DesignScenes;
  yaw: number;
  pitch: number;
  draw: () => void;
}

function lookFrom(anchor: Anchor): { yaw: number; pitch: number } {
  const eye = anchor.stand?.eye ?? [0, 1.6, 10];
  const target = anchor.stand?.target ?? [0, 3, 0];
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

export interface SiteViewHandle {
  /** Render what the camera sees at SITE_W x SITE_H and choose the elements to judge. */
  capture(scope: Scope, storey: number | 'all'): Capture;
  /** What the camera sees, as a clean JPEG. */
  photo(): Promise<Blob>;
  /** Turn by one step: -1 to the left, 1 to the right (a press on an arrowhead of the turn mark). */
  turn(dir: -1 | 1): void;
}

/** Where the person was looking, kept by the page so that the look survives a remount. */
export interface SiteLook {
  spot: string;
  yaw: number;
  pitch: number;
}

/** The simulated as-built site seen from one spot, shown as the window of the picture that stands above the QR sheet: drag, press an arrowhead of the turn mark or use the arrow keys to look round. A check is made from the whole 4 to 3 picture. */
export function SiteView(props: {
  project: Project;
  spot: string;
  label: string;
  className?: string;
  locked?: boolean;
  look?: { current: SiteLook | undefined };
  onTurn?: () => void;
  onUnsupported?: () => void;
  /** Sway once after the first drawing (M7). Read when the view is mounted. */
  sway?: boolean;
  ref?: Ref<SiteViewHandle>;
}) {
  const { project, spot, label, className, locked, look, ref } = props;
  const spots = useMemo(() => project.anchors.filter((a) => a.kind === 'upright'), [project]);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<View>(undefined);
  const swaying = useRef<{ stop: () => void } | undefined>(undefined);
  const drawnH = useRef(0);
  // Read inside the effects and handlers without rebuilding the renderer when they change.
  const live = useRef({ spot, look, locked: locked === true, onTurn: props.onTurn, onUnsupported: props.onUnsupported });
  useEffect(() => {
    live.current = { spot, look, locked: locked === true, onTurn: props.onTurn, onUnsupported: props.onUnsupported };
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      live.current.onUnsupported?.();
      return;
    }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 400);
    camera.rotation.order = 'YXZ';
    const site = buildSite(project, applyDefects(project.elements, DEMO_DEFECTS), (anchorId) => `${location.origin}/a/${project.id}/${anchorId}`);
    const designs = new DesignScenes(project);
    let queued = 0;
    const v: View = {
      renderer,
      camera,
      site,
      designs,
      yaw: 0,
      pitch: 0,
      draw() {
        if (queued) return;
        queued = requestAnimationFrame(() => {
          queued = 0;
          camera.rotation.set(v.pitch, v.yaw, 0);
          renderer.render(site.scene, camera);
        });
      },
    };
    view.current = v;
    const resize = () => {
      if (el.clientWidth === 0) return;
      const fit = sceneFit(el.clientWidth, el.clientHeight);
      const canvas = renderer.domElement;
      renderer.setSize(Math.round(fit.width), Math.round(fit.height), false);
      canvas.style.width = `${fit.width}px`;
      canvas.style.height = `${fit.height}px`;
      canvas.style.position = 'absolute';
      canvas.style.maxWidth = 'none';
      canvas.style.left = `${fit.left}px`;
      canvas.style.top = `${fit.top}px`;
      drawnH.current = fit.height;
      v.draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    let drag: { x: number; yaw: number } | undefined;
    const canvas = renderer.domElement;
    const down = (e: PointerEvent) => {
      if (live.current.locked) return;
      swaying.current?.stop();
      drag = { x: e.clientX, yaw: v.yaw };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      live.current.onTurn?.();
      const k = ((FOV * Math.PI) / 180 / (drawnH.current || el.clientHeight)) * 1.1;
      v.yaw = drag.yaw + (e.clientX - drag.x) * k;
      if (live.current.look) live.current.look.current = { spot: live.current.spot, yaw: v.yaw, pitch: v.pitch };
      v.draw();
    };
    const up = () => {
      drag = undefined;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    return () => {
      cancelAnimationFrame(queued);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      site.dispose();
      designs.dispose();
      renderer.dispose();
      canvas.remove();
      view.current = undefined;
    };
  }, [project]);

  // Step to the chosen spot and face the building, or keep the look the page remembers for this spot.
  useEffect(() => {
    swaying.current?.stop();
    const v = view.current;
    const anchor = spots.find((a) => a.id === spot);
    if (!v || !anchor?.stand) return;
    v.camera.position.fromArray(anchor.stand.eye);
    const kept = live.current.look?.current;
    const direction = kept && kept.spot === spot ? kept : lookFrom(anchor);
    v.yaw = direction.yaw;
    v.pitch = direction.pitch;
    v.draw();
  }, [spot, spots, project]);

  // One sway after the first drawing: it is not the person's look, so it never reaches onTurn or the page's look.
  useEffect(() => {
    const v = view.current;
    if (!v || !props.sway || live.current.locked) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const base = v.yaw;
    const t0 = performance.now();
    let frame = 0;
    let on = true;
    const stop = () => {
      if (!on) return;
      on = false;
      cancelAnimationFrame(frame);
      v.yaw = base;
      v.draw();
      swaying.current = undefined;
    };
    const step = () => {
      if (!on) return;
      const ms = performance.now() - t0;
      if (ms >= SWAY.endMs || live.current.locked) {
        stop();
        return;
      }
      v.yaw = base + swayYaw(ms);
      v.draw();
      frame = requestAnimationFrame(step);
    };
    swaying.current = { stop };
    frame = requestAnimationFrame(step);
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const turn = (dyaw: number, dpitch: number) => {
    swaying.current?.stop();
    const v = view.current;
    if (!v) return;
    live.current.onTurn?.();
    v.yaw += dyaw;
    v.pitch = Math.min(1.2, Math.max(-1.2, v.pitch + dpitch));
    if (live.current.look) live.current.look.current = { spot: live.current.spot, yaw: v.yaw, pitch: v.pitch };
    v.draw();
  };

  useImperativeHandle(
    ref,
    () => ({
      capture(scope, storey) {
        swaying.current?.stop();
        const v = view.current;
        if (!v) throw new Error('The simulated site is not drawn.');
        v.camera.rotation.set(v.pitch, v.yaw, 0);
        v.camera.updateMatrixWorld();
        const photo = renderToCanvas(v.renderer, v.site.scene, v.camera, W, H);
        const built = v.designs.project;
        const anchor = built.anchors.find((a) => a.id === live.current.spot);
        const cap = capture({ renderer: v.renderer, designs: v.designs, camera: v.camera, photo, scope, storey, ...(anchor ? { sheet: { anchor, project: built } } : {}) });
        v.draw();
        return cap;
      },
      async photo() {
        swaying.current?.stop();
        const v = view.current;
        if (!v) throw new Error('The simulated site is not drawn.');
        v.camera.rotation.set(v.pitch, v.yaw, 0);
        v.camera.updateMatrixWorld();
        const blob = await toJpeg(renderToCanvas(v.renderer, v.site.scene, v.camera, W, H), 0.92);
        v.draw();
        return blob;
      },
      turn(dir) {
        if (live.current.locked) return;
        turn(dir === -1 ? TURN_STEP : -TURN_STEP, 0);
      },
    }),
    [],
  );

  return (
    <div
      ref={host}
      className={className}
      tabIndex={0}
      role="application"
      aria-label={label}
      onKeyDown={(e) => {
        if (live.current.locked) return;
        if (e.key === 'ArrowLeft') turn(TURN_STEP, 0);
        else if (e.key === 'ArrowRight') turn(-TURN_STEP, 0);
        else if (e.key === 'ArrowUp') turn(0, TURN_STEP);
        else if (e.key === 'ArrowDown') turn(0, -TURN_STEP);
        else return;
        e.preventDefault();
      }}
    />
  );
}
