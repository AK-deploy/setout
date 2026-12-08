import * as THREE from 'three';
import type { BuildingElement, ElementKind } from '../../../shared/types';
import { KIND_COLOUR } from '../../../shared/scene/palette';
import { type Part, type PartRole, partsOf } from '../../../shared/scene/parts';

/** Picks the material for one piece of one element. */
export type MaterialFor = (el: BuildingElement, role: PartRole) => THREE.Material;

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitRod = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
const UP = new THREE.Vector3(0, 1, 0);

/** A box whose texture repeats every `metres`, whatever the box's size. */
function texturedBox(size: [number, number, number], metres: number): THREE.BoxGeometry {
  const [sx, sy, sz] = size;
  const geometry = new THREE.BoxGeometry(sx, sy, sz);
  const uv = geometry.getAttribute('uv');
  // BoxGeometry lays its faces out +x, -x, +y, -y, +z, -z, four vertices each.
  const spans: [number, number][] = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let face = 0; face < 6; face++) {
    const [u, v] = spans[face] ?? [1, 1];
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * u) / metres, (uv.getY(i) * v) / metres);
  }
  uv.needsUpdate = true;
  return geometry;
}

function partMesh(part: Part, material: THREE.Material, textureMetres?: number): THREE.Mesh {
  if (part.shape === 'box') {
    if (textureMetres) {
      const mesh = new THREE.Mesh(texturedBox(part.size, textureMetres), material);
      mesh.position.fromArray(part.center);
      return mesh;
    }
    const mesh = new THREE.Mesh(unitBox, material);
    mesh.position.fromArray(part.center);
    mesh.scale.fromArray(part.size);
    return mesh;
  }
  const from = new THREE.Vector3().fromArray(part.from);
  const to = new THREE.Vector3().fromArray(part.to);
  const dir = to.clone().sub(from);
  const length = dir.length() || 1e-6;
  const mesh = new THREE.Mesh(unitRod, material);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.scale.set(part.radius, length, part.radius);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  return mesh;
}

/** One group per element, named by its id, holding the meshes of its pieces. */
export function buildElements(elements: BuildingElement[], materialFor: MaterialFor, options: { shadows?: boolean; textureMetres?: number } = {}): THREE.Group {
  const root = new THREE.Group();
  for (const el of elements) {
    const group = new THREE.Group();
    group.name = el.id;
    group.userData.element = el;
    for (const part of partsOf(el)) {
      const mesh = partMesh(part, materialFor(el, part.role), options.textureMetres);
      mesh.userData.elementId = el.id;
      if (options.shadows) {
        mesh.castShadow = true;
        mesh.receiveShadow = part.shape === 'box';
      }
      group.add(mesh);
    }
    root.add(group);
  }
  return root;
}

/** The design as drawn: one flat colour per kind, lit just enough to read the form. */
export function designMaterials(opacity = 1, solid = false): MaterialFor {
  const cache = new Map<ElementKind, THREE.Material>();
  return (el) => {
    let m = cache.get(el.kind);
    if (!m) {
      // Slabs are see-through in the viewer so the frame below shows; a check needs them solid.
      const seeThrough = el.kind === 'slab' && !solid ? Math.min(opacity, 0.72) : opacity;
      m = new THREE.MeshLambertMaterial({
        color: KIND_COLOUR[el.kind],
        transparent: seeThrough < 1,
        opacity: seeThrough,
        depthWrite: seeThrough >= 0.72,
      });
      cache.set(el.kind, m);
    }
    return m;
  };
}

/** Each element in its own flat colour that encodes its index, for the ID pass. */
export function idMaterials(elements: BuildingElement[]): MaterialFor {
  const index = new Map(elements.map((e, i) => [e.id, i + 1]));
  const cache = new Map<string, THREE.Material>();
  return (el) => {
    let m = cache.get(el.id);
    if (!m) {
      const id = index.get(el.id) ?? 0;
      // Linear values written straight to the target, so they read back as the same bytes.
      const colour = new THREE.Color().setRGB((id & 255) / 255, ((id >> 8) & 255) / 255, 0, THREE.LinearSRGBColorSpace);
      m = new THREE.MeshBasicMaterial({ color: colour, toneMapped: false, fog: false });
      cache.set(el.id, m);
    }
    return m;
  };
}

export function designLights(): THREE.Object3D[] {
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-8, 20, 14);
  return [new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.5), sun];
}

/** Grid lines and their bubbles on the ground, as on a column layout drawing. */
export function gridLines(gridX: number[], gridZ: number[], colour = 0x64748b): THREE.LineSegments {
  const pts: number[] = [];
  const x0 = (gridX[0] ?? 0) - 1.2;
  const x1 = (gridX[gridX.length - 1] ?? 0) + 1.2;
  const z0 = (gridZ[0] ?? 0) - 1.2;
  const z1 = (gridZ[gridZ.length - 1] ?? 0) + 1.2;
  for (const x of gridX) pts.push(x, 0.01, z0, x, 0.01, z1);
  for (const z of gridZ) pts.push(x0, 0.01, z, x1, 0.01, z);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.6 }));
}

export function disposeTree(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry && mesh.geometry !== unitBox && mesh.geometry !== unitRod) mesh.geometry.dispose();
    const m = mesh.material;
    if (Array.isArray(m)) m.forEach((x) => materials.add(x));
    else if (m) materials.add(m);
  });
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
    m.dispose();
  }
}
