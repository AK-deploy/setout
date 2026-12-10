import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BuildingElement } from '../../../shared/types';
import { boxEdges, designOverlay, paperModel, tokenColours } from './lines';

const cube = { center: [0, 0, 0], size: [2, 2, 2] };

function edgesFrom(eye: number[], style: 'outline' | 'box' = 'outline') {
  const out = new Float32Array(12 * 6);
  const n = boxEdges(cube.center, cube.size, eye, style, out, 0);
  return { n, out };
}

function element(id: string, kind: BuildingElement['kind'], center: [number, number, number], size: [number, number, number]): BuildingElement {
  return { id, kind, label: id, storey: 0, grid: 'A1', center, size, props: {} };
}

const colours = { ink: 0x111111, magenta: 0xe6007e, paper: 0xffffff };

describe('boxEdges', () => {
  it('gives the four edges of the face turned to the eye', () => {
    const { n, out } = edgesFrom([10, 0, 0]);
    expect(n).toBe(4);
    for (let i = 0; i < n; i++) {
      expect(out[i * 6]).toBe(1);
      expect(out[i * 6 + 3]).toBe(1);
    }
  });

  it('gives the six edges of the outline seen corner-on', () => {
    expect(edgesFrom([10, 10, 10]).n).toBe(6);
  });

  it('gives none from inside the box', () => {
    expect(edgesFrom([0.5, 0, 0]).n).toBe(0);
  });

  it("gives nine edges in the 'box' style from a corner", () => {
    expect(edgesFrom([10, 10, 10], 'box').n).toBe(9);
  });

  it('writes from the offset and leaves what is before it', () => {
    const out = new Float32Array(18).fill(7);
    const n = boxEdges(cube.center, cube.size, [10, 0, 0], 'outline', out, 6);
    expect(n).toBe(4);
    expect(Array.from(out.slice(0, 6))).toEqual([7, 7, 7, 7, 7, 7]);
    expect(out[6]).toBe(1);
  });
});

describe('designOverlay', () => {
  const elements = [
    element('COL-1', 'column', [0, 1.5, 0], [0.3, 3, 0.3]),
    element('COL-2', 'column', [4, 1.5, 0], [0.3, 3, 0.3]),
    element('RAIL-1', 'guardrail', [2, 3.5, 3], [4, 1, 0.05]),
  ];
  const corner = () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(30, 30, 30);
    return camera;
  };

  it('draws six edges per element seen from a corner, and hides what is not shown', () => {
    const overlay = designOverlay(elements, colours);
    expect(overlay.update(corner())).toBe(18);
    overlay.setShown((el) => el.kind === 'column');
    expect(overlay.update(corner())).toBe(12);
    overlay.dispose();
  });

  it('keeps depth-only occluders for the solid kinds only', () => {
    const overlay = designOverlay(elements, colours);
    expect(overlay.occluders.children).toHaveLength(2);
    overlay.setShown((el) => el.kind === 'guardrail');
    expect(overlay.occluders.children.map((g) => g.visible)).toEqual([false, false]);
    overlay.dispose();
  });

  it('scales the line widths by the pixels per CSS pixel', () => {
    const overlay = designOverlay(elements, colours);
    overlay.setResolution(1280, 720, 2);
    const [casing, core] = overlay.object.children.slice(1) as THREE.Mesh[];
    const casingMaterial = casing!.material as unknown as { linewidth: number; resolution: THREE.Vector2 };
    const coreMaterial = core!.material as unknown as { linewidth: number };
    expect(casingMaterial.linewidth).toBe(10);
    expect(coreMaterial.linewidth).toBe(5);
    expect(casingMaterial.resolution.toArray()).toEqual([1280, 720]);
    overlay.dispose();
  });

  it('breaks the lines when held and gives the whole lines back', () => {
    const overlay = designOverlay(elements, colours);
    const lines = overlay.object.children.slice(1) as THREE.Mesh[];
    const first = lines.map((l) => l.material);
    expect(first.every((m) => (m as unknown as { dashed: boolean }).dashed === false)).toBe(true);
    overlay.setHeld(true);
    expect(lines.every((l) => (l.material as unknown as { dashed: boolean }).dashed === true)).toBe(true);
    overlay.setHeld(false);
    expect(lines.map((l) => l.material)).toEqual(first);
    overlay.dispose();
  });

  it('holds 0 and the length in metres for each edge', () => {
    const overlay = designOverlay([element('COL-1', 'column', [0, 0, 0], [2, 2, 2])], colours);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(10, 0, 0);
    expect(overlay.update(camera)).toBe(4);
    const geometry = (overlay.object.children[1] as THREE.Mesh).geometry as THREE.BufferGeometry;
    const start = geometry.getAttribute('instanceDistanceStart');
    const end = geometry.getAttribute('instanceDistanceEnd');
    for (let i = 0; i < 4; i++) {
      expect(start.getX(i)).toBe(0);
      expect(end.getX(i)).toBe(2);
    }
    expect((geometry as unknown as { instanceCount: number }).instanceCount).toBe(4);
    overlay.dispose();
  });

  it('draws a pad and a unit, and lets them hide what is behind them', () => {
    const pad = { ...element('PAD-1', 'column', [0, 0.05, 0], [1, 0.1, 1]), kind: 'pad' as const };
    const unit = { ...element('UNIT-1', 'column', [0, 1, 0], [1, 1.8, 1]), kind: 'unit' as const };
    const overlay = designOverlay([pad, unit], colours);
    expect(overlay.occluders.children).toHaveLength(2);
    expect(overlay.update(corner())).toBe(12);
    overlay.dispose();
  });
});

describe('paperModel', () => {
  const columns = [
    element('COL-1', 'column', [0, 1.5, 0], [0.3, 3, 0.3]),
    element('COL-2', 'column', [4, 1.5, 0], [0.3, 3, 0.3]),
  ];
  const corner = () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(30, 30, 30);
    return camera;
  };
  const colourOf = (group: THREE.Object3D) => ((group.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.getHex();

  it("draws nine 'box' edges for each solid element seen from a corner", () => {
    const model = paperModel(columns, colours);
    expect(model.update(corner())).toBe(18);
    model.dispose();
  });

  it('draws a member whose section is under 4 CSS px as one line, and the same member nearer as its edges', () => {
    const at = (z: number) => {
      const camera = new THREE.PerspectiveCamera(50, 1);
      camera.position.set(0, 1.5, z);
      return camera;
    };
    const model = paperModel(columns, colours);
    model.setResolution(360, 360, 1);
    // far: 0.3 m is under 2 px across, each column keeps the one edge along its length
    expect(model.update(at(60))).toBe(2);
    // near: 0.3 m is over 10 px across
    expect(model.update(at(8))).toBeGreaterThan(2);
    model.dispose();
  });

  it("draws the 'outline' of a kind that is not solid, and lets it be picked", () => {
    const rail = element('RAIL-1', 'guardrail', [2, 3.5, 3], [4, 1, 0.05]);
    const model = paperModel([...columns, rail], colours);
    expect(model.update(corner())).toBe(24);
    expect(model.pickRoot.children.map((g) => g.name)).toEqual(['COL-1', 'COL-2', 'RAIL-1']);
    expect(model.pickRoot.children[0]!.userData.element).toBe(columns[0]);
    model.dispose();
  });

  it('fills the picked element ink and gives the paper back', () => {
    const model = paperModel(columns, colours);
    const [first, second] = model.pickRoot.children;
    expect(colourOf(first!)).toBe(0xffffff);
    model.setSelected('COL-1');
    expect(colourOf(first!)).toBe(0x111111);
    expect(colourOf(second!)).toBe(0xffffff);
    model.setSelected('COL-2');
    expect(colourOf(first!)).toBe(0xffffff);
    expect(colourOf(second!)).toBe(0x111111);
    model.setSelected(undefined);
    expect(colourOf(second!)).toBe(0xffffff);
    model.dispose();
  });

  it('has one ink line, 1.5 CSS pixels wide', () => {
    const model = paperModel(columns, colours);
    expect(model.object.children).toHaveLength(5);
    model.setResolution(800, 600, 2);
    const line = model.object.children[1] as THREE.Mesh;
    expect((line.material as unknown as { linewidth: number }).linewidth).toBe(3);
    model.dispose();
  });

  it("draws the picked element's edges again at 4 px over a 10 px paper line", () => {
    const model = paperModel(columns, colours);
    model.setResolution(800, 600, 2);
    model.setSelected('COL-1');
    expect(model.update(corner())).toBe(18);
    expect(model.pickedCount()).toBe(9);
    const [, , , keyline, edge] = model.object.children as THREE.Mesh[];
    const keylineMaterial = keyline!.material as unknown as { linewidth: number; color: THREE.Color };
    expect((edge!.material as unknown as { linewidth: number }).linewidth).toBe(8);
    expect(keylineMaterial.linewidth).toBe(20);
    expect(keylineMaterial.color.getHex()).toBe(0xffffff);
    expect(keyline!.geometry).toBe(edge!.geometry);

    model.setPickedEdge(false);
    model.update(corner());
    expect(model.pickedCount()).toBe(0);
    expect(colourOf(model.pickRoot.children[0]!)).toBe(0x111111);
    model.setPickedEdge(true);
    model.update(corner());
    expect(model.pickedCount()).toBe(9);

    model.setShown((el) => el.id !== 'COL-1');
    model.update(corner());
    expect(model.pickedCount()).toBe(0);
    model.setShown(() => true);
    model.update(corner());
    expect(model.pickedCount()).toBe(9);

    model.setSelected(undefined);
    model.update(corner());
    expect(model.pickedCount()).toBe(0);
    model.dispose();
  });

  it('returns the same count of its own edges with and without a picked element', () => {
    const model = paperModel(columns, colours);
    const without = model.update(corner());
    model.setSelected('COL-2');
    expect(model.update(corner())).toBe(without);
    model.dispose();
  });

  it('hatches a wall in screen pixels', () => {
    const wall = element('WALL-1', 'wall', [2, 1.5, 0], [4, 3, 0.2]);
    const model = paperModel([...columns, wall], colours);
    const wallGroup = model.pickRoot.children[2]!;
    const materialOf = (group: THREE.Object3D) => (group.children[0] as THREE.Mesh).material as THREE.Material;
    expect(materialOf(wallGroup).name).toBe('brick-hatch');
    const uniforms = (materialOf(wallGroup) as THREE.ShaderMaterial).uniforms;
    model.setResolution(800, 600, 2);
    expect([uniforms.uPeriod!.value, uniforms.uLine!.value]).toEqual([12, 3]);
    model.setResolution(800, 600, 1);
    expect([uniforms.uPeriod!.value, uniforms.uLine!.value]).toEqual([6, 1.5]);
    expect(materialOf(model.pickRoot.children[0]!).name).not.toBe('brick-hatch');
    expect(colourOf(model.pickRoot.children[0]!)).toBe(0xffffff);
    model.setSelected('WALL-1');
    expect(colourOf(wallGroup)).toBe(0x111111);
    model.setSelected(undefined);
    expect(materialOf(wallGroup).name).toBe('brick-hatch');
    model.dispose();
  });

  it('draws a scaffold in a broken line', () => {
    const scaffold = element('SCAF-1', 'scaffold', [2, 2, 3], [4, 4, 1]);
    const model = paperModel([...columns, scaffold], colours);
    model.setResolution(800, 600, 2);
    expect(model.update(corner())).toBe(18 + 6);
    const [, ink, broken] = model.object.children as THREE.Mesh[];
    const material = broken!.material as unknown as { dashed: boolean; dashSize: number; gapSize: number; linewidth: number };
    expect(material.dashed).toBe(true);
    expect([material.dashSize, material.gapSize, material.linewidth]).toEqual([12, 8, 3]);
    expect((broken!.geometry as unknown as { instanceCount: number }).instanceCount).toBe(6);
    expect((ink!.geometry as unknown as { instanceCount: number }).instanceCount).toBe(18);
    const end = broken!.geometry.getAttribute('instanceDistanceEnd');
    for (let i = 0; i < 6; i++) expect(end.getX(i)).toBeGreaterThan(0);

    model.setShown((el) => el.kind !== 'scaffold');
    expect(model.update(corner())).toBe(18);
    expect((broken!.geometry as unknown as { instanceCount: number }).instanceCount).toBe(0);
    model.dispose();
  });

  it('hides an element that is not shown, with its edges', () => {
    const model = paperModel(columns, colours);
    model.setShown((el) => el.id === 'COL-1');
    expect(model.update(corner())).toBe(9);
    expect(model.pickRoot.children.map((g) => g.visible)).toEqual([true, false]);
    model.dispose();
  });
});

describe('tokenColours', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stub(tokens: Record<string, string>) {
    vi.stubGlobal('document', { documentElement: {} });
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) => tokens[name] ?? '' }));
  }

  it('reads the three tokens', () => {
    stub({ '--ink': ' #111111', '--magenta': '#e6007e', '--paper': '#ffffff' });
    expect(tokenColours()).toEqual({ ink: '#111111', magenta: '#e6007e', paper: '#ffffff' });
  });

  it('throws when a token is not defined, and names it', () => {
    stub({ '--ink': '#111111', '--paper': '#ffffff' });
    expect(() => tokenColours()).toThrow('The colour token --magenta is not defined.');
  });
});
