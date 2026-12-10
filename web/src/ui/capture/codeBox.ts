import * as THREE from 'three';
import { codeCorners } from '../../../../shared/pose/pose';
import type { Anchor, Project } from '../../../../shared/types';
import { anchorMatrix } from '../../pose/arCamera';
import { coverPoint } from '../unit/live';
import { type Box4, boxOfPoints, clampBox } from './ticks';

/** The four corners of the printed code in the model's coordinates. */
export function codeCornersInModel(anchor: Anchor, project: Project): THREE.Vector3[] {
  const toModel = anchorMatrix(anchor, project).invert();
  return codeCorners(anchor.codeSize).map(([x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(toModel));
}

/** The code's box in the view (CSS pixels of the stage, which shows the camera picture with object-fit: cover), from the session's camera; undefined when a corner lies behind the camera. A box out of view is brought to the nearest edge. */
export function codeBoxInView(
  camera: THREE.PerspectiveCamera,
  corners: readonly THREE.Vector3[],
  picture: { width: number; height: number },
  stage: { width: number; height: number },
): Box4 | undefined {
  if (!(picture.width > 0 && picture.height > 0 && stage.width > 0 && stage.height > 0)) return undefined;
  const points: [number, number][] = [];
  for (const corner of corners) {
    const inCamera = corner.clone().applyMatrix4(camera.matrixWorldInverse);
    if (inCamera.z >= 0) return undefined;
    const p = corner.clone().project(camera);
    const at = coverPoint((p.x + 1) / 2, (1 - p.y) / 2, picture, stage);
    points.push([at.x, at.y]);
  }
  if (points.length === 0) return undefined;
  return clampBox(boxOfPoints(points), stage.width, stage.height);
}
