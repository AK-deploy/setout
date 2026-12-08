import QRCode from 'qrcode';
import * as THREE from 'three';
import type { BuildingElement, Project } from '../../../shared/types';
import { type MaterialFor, buildElements } from './build';
import type { PartRole } from '../../../shared/scene/parts';

/**
 * The simulated site: the building as it was put up, in concrete, brick and bamboo, with the
 * clutter of a working site round it. Everything here is drawn by code; none of it is a photo.
 */

/** A small repeatable random source, so the site looks the same on every visit. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(size: number, paint: (ctx: CanvasRenderingContext2D, rand: () => number) => void, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx, seeded(seed));
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function speckle(ctx: CanvasRenderingContext2D, rand: () => number, size: number, base: string, dots: number, light: number, dark: number) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < dots; i++) {
    const v = rand();
    ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${light * rand()})` : `rgba(0,0,0,${dark * rand()})`;
    const r = 1 + rand() * 3;
    ctx.fillRect(rand() * size, rand() * size, r, r);
  }
}

function concreteTexture(): THREE.CanvasTexture {
  return canvasTexture(
    256,
    (ctx, rand) => {
      speckle(ctx, rand, 256, '#a3a29b', 2600, 0.12, 0.16);
      // Shutter-board lines and a few rain streaks.
      ctx.strokeStyle = 'rgba(60,58,52,0.22)';
      ctx.lineWidth = 1;
      for (let y = 0; y < 256; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(256, y + 0.5);
        ctx.stroke();
      }
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = `rgba(52,50,46,${0.05 + rand() * 0.08})`;
        ctx.fillRect(rand() * 256, 0, 2 + rand() * 6, 80 + rand() * 170);
      }
    },
    11,
  );
}

function brickTexture(): THREE.CanvasTexture {
  return canvasTexture(
    256,
    (ctx, rand) => {
      ctx.fillStyle = '#b9b2a4';
      ctx.fillRect(0, 0, 256, 256);
      const bw = 64;
      const bh = 21.33;
      for (let row = 0; row < 12; row++) {
        const shift = row % 2 ? bw / 2 : 0;
        for (let col = -1; col < 5; col++) {
          const r = 150 + rand() * 40;
          ctx.fillStyle = `rgb(${r},${62 + rand() * 26},${40 + rand() * 18})`;
          ctx.fillRect(col * bw + shift + 1.5, row * bh + 1.5, bw - 3, bh - 3);
        }
      }
    },
    23,
  );
}

function groundTexture(): THREE.CanvasTexture {
  return canvasTexture(
    512,
    (ctx, rand) => {
      speckle(ctx, rand, 512, '#9b8468', 9000, 0.14, 0.2);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(${90 + rand() * 40},${70 + rand() * 30},${50 + rand() * 20},${0.12 + rand() * 0.15})`;
        ctx.beginPath();
        ctx.ellipse(rand() * 512, rand() * 512, 12 + rand() * 50, 8 + rand() * 30, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    37,
  );
}

function plyTexture(): THREE.CanvasTexture {
  return canvasTexture(128, (ctx, rand) => speckle(ctx, rand, 128, '#7a5a3a', 700, 0.1, 0.25), 41);
}

export interface SiteScene {
  scene: THREE.Scene;
  dispose(): void;
}

function asBuiltMaterials(): { materialFor: MaterialFor; all: THREE.Material[] } {
  const concrete = concreteTexture();
  const brick = brickTexture();
  const ply = plyTexture();
  const mat = {
    concrete: new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.95, metalness: 0 }),
    slab: new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.98, color: 0xd9d8d2 }),
    brick: new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9 }),
    rebar: new THREE.MeshStandardMaterial({ color: 0x6b3a22, roughness: 0.7, metalness: 0.3 }),
    rail: new THREE.MeshStandardMaterial({ color: 0xd9a400, roughness: 0.55, metalness: 0.4 }),
    toe: new THREE.MeshStandardMaterial({ color: 0xb23b2e, roughness: 0.8 }),
    bamboo: new THREE.MeshStandardMaterial({ color: 0xb99a5b, roughness: 0.75 }),
    plank: new THREE.MeshStandardMaterial({ map: ply, roughness: 0.9 }),
    prop: new THREE.MeshStandardMaterial({ color: 0x8c2f24, roughness: 0.6, metalness: 0.35 }),
  };
  const materialFor: MaterialFor = (el: BuildingElement, role: PartRole) => {
    switch (el.kind) {
      case 'wall':
        return mat.brick;
      case 'slab':
        return mat.slab;
      case 'starter_bars':
        return mat.rebar;
      case 'guardrail':
        return role === 'toe' ? mat.toe : mat.rail;
      case 'scaffold':
        return role === 'deck' ? mat.plank : mat.bamboo;
      case 'props':
        return role === 'deck' ? mat.plank : mat.prop;
      default:
        return mat.concrete;
    }
  };
  return { materialFor, all: Object.values(mat) };
}

function box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, rotY = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A box whose texture repeats every metre. */
function texturedBlock(w: number, h: number, d: number): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.getAttribute('uv');
  const spans: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let face = 0; face < 6; face++) {
    const [u, v] = spans[face] ?? [1, 1];
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  }
  return geometry;
}

/** Sand, bricks, cement bags, a water tank, a site office, the neighbours: what any site has. */
function clutter(project: Project, rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const w = project.gridX[project.gridX.length - 1] ?? 10;
  const d = project.gridZ[project.gridZ.length - 1] ?? 8;
  const flat = (colour: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color: colour, roughness });

  // Sand and aggregate heaps by the gate.
  const heap = (x: number, z: number, r: number, h: number, colour: number) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), flat(colour, 1));
    m.position.set(x, h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };
  heap(w + 2.2, d + 11.5, 1.7, 1.0, 0xc9b07c);
  heap(w - 1.2, d + 13.2, 1.4, 0.9, 0x86837c);

  // Brick stacks in the material yard.
  const stackMat = new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const h = 0.6 + rand() * 0.5;
    const stack = new THREE.Mesh(texturedBlock(1.0, h, 0.9), stackMat);
    stack.position.set(w + 2.6 + rand() * 0.3, h / 2, 1.2 + i * 1.3);
    stack.rotation.y = rand() * 0.15;
    stack.castShadow = true;
    stack.receiveShadow = true;
    g.add(stack);
  }

  // Cement bags under a blue tarpaulin.
  const bag = flat(0xbfc3c7);
  for (let i = 0; i < 6; i++) g.add(box(0.7, 0.16, 0.45, bag, w + 3.4 + (i % 2) * 0.75, 0.08 + Math.floor(i / 2) * 0.16, -1.6, 0.05 * i));
  g.add(box(1.9, 0.03, 1.3, flat(0x1d5fbf, 0.6), w + 3.8, 0.52, -1.6, 0.08));

  // Rebar bundle on sleepers.
  const steel = new THREE.MeshStandardMaterial({ color: 0x5b3524, roughness: 0.7, metalness: 0.3 });
  for (let i = 0; i < 7; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 6, 6), steel);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(w / 2, 0.14 + (i % 2) * 0.025, -3.2 + i * 0.03);
    bar.castShadow = true;
    g.add(bar);
  }
  g.add(box(0.12, 0.1, 0.5, flat(0x6b4a2a), w / 2 - 2, 0.05, -3.1), box(0.12, 0.1, 0.5, flat(0x6b4a2a), w / 2 + 2, 0.05, -3.1));

  // The black water tank every site has, on a brick stand.
  g.add(box(1.3, 0.8, 1.3, flat(0x9c4a33), -3.4, 0.4, -2.4));
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.2, 20), flat(0x1b1b1d, 0.5));
  tank.position.set(-3.4, 1.4, -2.4);
  tank.castShadow = true;
  g.add(tank);

  // Tin-sheet site office, off to the left of the gate.
  g.add(box(3.4, 2.4, 2.6, flat(0x8fa3ad, 0.5), -10.5, 1.2, 12, 0.15));
  g.add(box(3.7, 0.08, 2.9, flat(0x6d7f88, 0.5), -10.5, 2.45, 12, 0.15));

  // Compound wall on three sides.
  const wall = flat(0xcfc7b6);
  g.add(box(w + 34, 1.8, 0.23, wall, w / 2 + 1, 0.9, -20));
  g.add(box(0.23, 1.8, 46, wall, -16, 0.9, 3));
  g.add(box(0.23, 1.8, 46, wall, w + 18, 0.9, 3));

  // The finished block next door, whose terrace is viewpoint P4, and others beyond the wall.
  const plaster = flat(0xd8cdb8);
  g.add(box(7, 7.7, 9, plaster, w + 9.2, 3.85, d + 4.5));
  g.add(box(0.15, 1.0, 9.3, plaster, w + 5.7, 8.2, d + 4.5), box(7.3, 1.0, 0.15, plaster, w + 9.2, 8.2, d + 9), box(7.3, 1.0, 0.15, plaster, w + 9.2, 8.2, d));
  g.add(box(9, 12, 8, flat(0xc9c2d0), w + 26, 6, -6), box(10, 9, 9, flat(0xcdbfa9), w / 2 - 3, 4.5, -27), box(8, 10.5, 12, flat(0xd3c9bc), -23, 5.25, 6));
  return g;
}

/**
 * The printed QR sheets, standing where the project says they are. A picture of the site
 * taken with one in view can be checked with nothing else: the code says where the camera is.
 */
function qrSheets(project: Project, linkFor: (anchorId: string) => string): THREE.Group {
  const g = new THREE.Group();
  const board = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const post = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.7 });
  for (const anchor of project.anchors) {
    if (anchor.kind !== 'upright') continue;
    const qr = QRCode.create(linkFor(anchor.id), { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const scale = 16;
    const canvas = document.createElement('canvas');
    canvas.width = n * scale;
    canvas.height = n * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.data[y * n + x]) ctx.fillRect(x * scale, y * scale, scale, scale);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.anisotropy = 8;

    const sheet = new THREE.Group();
    sheet.position.fromArray(anchor.position);
    sheet.rotation.y = anchor.yaw;
    // An A4 sheet on a backing board; the code sits a hair in front so it is never hidden.
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.33, 0.012), board);
    paper.position.z = -0.008;
    paper.castShadow = true;
    sheet.add(paper);
    sheet.add(new THREE.Mesh(new THREE.PlaneGeometry(anchor.codeSize, anchor.codeSize), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })));
    g.add(sheet);
    if (anchor.position[1] < 3) {
      const height = anchor.position[1] - 0.16;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, height, 8), post);
      pole.position.set(anchor.position[0] - Math.sin(anchor.yaw) * 0.03, height / 2, anchor.position[2] - Math.cos(anchor.yaw) * 0.03);
      pole.castShadow = true;
      g.add(pole);
    } else {
      // A sheet high up hangs off a bracket that reaches back to whatever the person stands on.
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.3), post);
      arm.position.set(0, -0.19, 0.64);
      sheet.add(arm);
    }
  }
  return g;
}

/**
 * Build the as-built site for the virtual walk. `built` is the design with the defects
 * applied; `linkFor` gives the link each QR sheet carries.
 */
export function buildSite(project: Project, built: BuildingElement[], linkFor: (anchorId: string) => string): SiteScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfd4e6);
  scene.fog = new THREE.Fog(0xcfdbe4, 60, 190);
  const rand = seeded(7);
  const { materialFor } = asBuiltMaterials();

  scene.add(new THREE.HemisphereLight(0xdfeaf5, 0x8a7a66, 1.15));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.4);
  sun.position.set(-16, 26, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = -30;
  cam.right = 30;
  cam.top = 30;
  cam.bottom = -30;
  cam.near = 1;
  cam.far = 90;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const ground = groundTexture();
  ground.repeat.set(40, 40);
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: ground, roughness: 1 }));
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Plinth filling up to the ground-floor level.
  const w = project.gridX[project.gridX.length - 1] ?? 0;
  const d = project.gridZ[project.gridZ.length - 1] ?? 0;
  const plinth = project.levels[0] ?? 0;
  if (plinth > 0.05) {
    const fill = box(w + 0.2, plinth - 0.02, d + 0.2, new THREE.MeshStandardMaterial({ color: 0x8e8d87, roughness: 1 }), w / 2, (plinth - 0.02) / 2, d / 2);
    fill.castShadow = false;
    scene.add(fill);
  }

  scene.add(buildElements(built, materialFor, { shadows: true, textureMetres: 1 }));
  scene.add(clutter(project, rand));
  scene.add(qrSheets(project, linkFor));

  return {
    scene,
    dispose() {
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        // Shared unit shapes are re-uploaded on their next use, so disposing them here is safe.
        mesh.geometry?.dispose();
        const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
        for (const one of Array.isArray(m) ? m : m ? [m] : []) {
          const map = (one as THREE.MeshStandardMaterial).map;
          map?.dispose();
          one.dispose();
        }
      });
    },
  };
}
