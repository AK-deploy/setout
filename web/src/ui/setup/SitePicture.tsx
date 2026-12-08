import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { anchorLink } from '../../../../shared/qr/link';
import type { Anchor, BuildingElement, Project, Vec3 } from '../../../../shared/types';
import { designOverlay, tokenColours } from '../../scene/lines';
import { buildSite } from '../../scene/site';
import { cx } from '../kit/cx';

/**
 * Where the picture is taken from: the place a sheet says to stand, with the lens the virtual site assumes
 * (focal length 0.78 of the frame's long side, as the virtual site's own rule).
 */
export function standCamera(anchor: Anchor, width: number, height: number): { eye: Vec3; target: Vec3; fovDeg: number } {
  if (!anchor.stand) throw new Error(`Sheet ${anchor.id} has no standing place.`);
  const fovDeg = ((2 * Math.atan(height / 2 / (0.78 * Math.max(width, height)))) * 180) / Math.PI;
  return { eye: anchor.stand.eye, target: anchor.stand.target, fovDeg };
}

/**
 * The simulated site seen from one sheet, as one still, with the design drawn over it as lines when `design` is
 * set. Nothing turns and nothing is redrawn on a timer; it is drawn again only when the box changes size. When the
 * browser cannot make a 3D view, the box says so in words and shows nothing else.
 */
export function SitePicture(props: { project: Project; built: BuildingElement[]; anchorId: string; design?: boolean; alt: string; unsupported: string; className?: string }) {
  const { project, built, anchorId, design, alt, unsupported, className } = props;
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const anchor = project.anchors.find((a) => a.id === anchorId);
    if (!anchor) throw new Error(`Sheet ${anchorId} is not in project ${project.id}.`);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      el.textContent = unsupported;
      return () => {
        el.textContent = '';
      };
    }
    el.appendChild(renderer.domElement);
    const site = buildSite(project, built, (id) => anchorLink(location.origin, project.id, id));
    const lines = new THREE.Scene();
    const overlay = designOverlay(project.elements, tokenColours());
    lines.add(overlay.object);
    const start = standCamera(anchor, el.clientWidth || 1, el.clientHeight || 1);
    const camera = new THREE.PerspectiveCamera(start.fovDeg, 1, 0.1, 400);
    camera.position.set(...start.eye);

    const draw = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width === 0 || height === 0) return;
      const ratio = Math.min(2, window.devicePixelRatio);
      const view = standCamera(anchor, width, height);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.fov = view.fovDeg;
      camera.aspect = width / height;
      camera.position.set(...view.eye);
      camera.lookAt(...view.target);
      camera.updateProjectionMatrix();
      renderer.render(site.scene, camera);
      if (design) {
        overlay.setResolution(width * ratio, height * ratio, ratio);
        overlay.update(camera);
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(lines, camera);
        renderer.autoClear = true;
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    return () => {
      observer.disconnect();
      overlay.dispose();
      site.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [project, built, anchorId, design, unsupported]);

  return <div ref={host} className={cx('pic', 'pic--sized', 'sp-pic', className)} role="img" aria-label={alt} />;
}
