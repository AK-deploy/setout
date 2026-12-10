import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { Vec3 } from '../../../../shared/types';
import { NARROW_VIEW, boundsOf, fitView, gridBubbles, projectTo } from '../../scene/fit';
import { LANE_SQUEEZE, leaderCasing, sightLayout, tagSize, type Rect4, type SightInput } from './sight';

const project = demoProject();
const bounds = boundsOf(project.elements);
// the camera of ModelView: the eye's offset from its target, and the field of view
const FOV = 42;
const gw = project.gridX[project.gridX.length - 1] ?? 10;
const gd = project.gridZ[project.gridZ.length - 1] ?? 8;
const gh = project.levels[project.levels.length - 1] ?? 9;
const span = Math.max(gw, gd, gh);
const direction: Vec3 = [-span * 1.1, gh * 0.75 + span * 0.35 - gh * 0.38, gd / 2 + span * 1.45 - gd / 2];
const mid: Vec3 = [
  (bounds.min[0] + bounds.max[0]) / 2,
  (bounds.min[1] + bounds.max[1]) / 2,
  (bounds.min[2] + bounds.max[2]) / 2,
];
const eye: Vec3 = [mid[0] + direction[0], mid[1] + direction[1], mid[2] + direction[2]];

function cornersOf(c: Vec3, s: Vec3): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) out.push([c[0] + (x * s[0]) / 2, c[1] + (y * s[1]) / 2, c[2] + (z * s[2]) / 2]);
  return out;
}

interface Model {
  name: string;
  frame: Rect4;
  target: [number, number];
  below: boolean;
  stop?: number;
}
const models: Model[] = [
  { name: 'phone', frame: [84, 104, 360, 360], target: [142, 392], below: true },
  { name: 'small phone', frame: [84, 92, 338, 337], target: [142, 362], below: true },
  { name: 'laptop', frame: [92, 76, 860, 720], target: [884, 150], below: false, stop: 866 },
];

const scene = (m: Model) => {
  const size = { width: m.frame[2] - m.frame[0], height: m.frame[3] - m.frame[1] };
  const gb = gridBubbles(project, bounds, eye, size.width < NARROW_VIEW);
  const view = fitView(cornersOf(mid, [bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]]), gb.map((b) => b.at), direction, FOV, size);
  const to = (p: Vec3): [number, number] => {
    const [x, y] = projectTo(view, size, p);
    return [x + m.frame[0], y + m.frame[1]];
  };
  const bubbles = gb.map((b) => ({ c: to(b.at), r: 11.5 + 8 }));
  const box = (e: { center: Vec3; size: Vec3 }, grow: number): Rect4 => {
    const pts = cornersOf(e.center, e.size).map(to);
    return [
      Math.min(...pts.map((p) => p[0])) - grow,
      Math.min(...pts.map((p) => p[1])) - grow,
      Math.max(...pts.map((p) => p[0])) + grow,
      Math.max(...pts.map((p) => p[1])) + grow,
    ];
  };
  const inputFor = (id: string): SightInput => {
    const e = project.elements.find((x) => x.id === id)!;
    return {
      at: to(e.center),
      target: m.target,
      frame: m.frame,
      bubbles,
      columns: project.elements.filter((x) => x.kind === 'column' && x.id !== id).map((x) => box(x, 3)),
      below: m.below,
      ...(m.stop === undefined ? {} : { stop: m.stop }),
      w1: e.kind === 'column' ? 22 : 48,
      w2: e.kind === 'column' ? 52 : 0,
    };
  };
  return { bubbles, inputFor };
};

const samples = project.elements.filter((e) => e.kind !== 'props');

function hitsRect(a: [number, number], b: [number, number], r: Rect4): boolean {
  const n = Math.max(48, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true;
  }
  return false;
}
function distToSeg(a: [number, number], b: [number, number], c: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(a[0] + t * dx - c[0], a[1] + t * dy - c[1]);
}

describe('tagSize', () => {
  it('is sized to its text', () => {
    expect(tagSize(false, 22, 52)).toEqual([140, 32]);
    expect(tagSize(true, 22, 52)).toEqual([96, 64]);
    expect(tagSize(false, 48, 0)).toEqual([72, 32]);
  });
});

describe('leaderCasing', () => {
  it('drops the first 34 px along the route', () => {
    expect(leaderCasing([[0, 0], [100, 0], [100, 50]])).toEqual([[34, 0], [100, 0], [100, 50]]);
    expect(leaderCasing([[0, 0], [20, 0], [20, 50]])).toEqual([[20, 14], [20, 50]]);
  });
  it('gives one point for a route 30 px long', () => {
    expect(leaderCasing([[0, 0], [30, 0]])).toHaveLength(1);
  });
  it('does not change the route given', () => {
    const route: [number, number][] = [[0, 0], [20, 0], [20, 50]];
    leaderCasing(route);
    expect(route).toEqual([[0, 0], [20, 0], [20, 50]]);
  });
});

describe('the rule, on every element of the sample', () => {
  it('has the elements to test', () => {
    expect(samples).toHaveLength(139);
  });
  for (const m of models) {
    it(`keeps the tag in the frame and the leader off the bubbles and the tag on the ${m.name} model`, () => {
      const { inputFor } = scene(m);
      let noRoute = 0;
      for (const e of samples) {
        const input = inputFor(e.id);
        const out = sightLayout(input);
        const [tx, ty] = [input.at[0] + out.tag.at[0], input.at[1] + out.tag.at[1] - out.tag.h / 2];
        const box: Rect4 = [tx, ty, tx + out.tag.w, ty + out.tag.h];
        const inside = box[0] >= m.frame[0] && box[2] <= m.frame[2] && box[1] >= m.frame[1] && box[3] <= m.frame[3];
        expect(inside, `${e.id} tag in frame`).toBe(true);
        for (const b of input.bubbles) {
          const on = b.c[0] > box[0] - b.r && b.c[0] < box[2] + b.r && b.c[1] > box[1] - b.r && b.c[1] < box[3] + b.r;
          expect(on, `${e.id} tag on a bubble`).toBe(false);
        }
        if (!out.route) {
          noRoute++;
          continue;
        }
        const r = out.route;
        expect(r.length, `${e.id} corners`).toBeGreaterThanOrEqual(3);
        expect(r[0]).toEqual(input.at);
        expect(r[r.length - 1]).toEqual(input.target);
        // on a phone the last pieces run in the lane between the model's bottom and the entry
        if (m.below) {
          expect(r[r.length - 2]![1], `${e.id} lane`).toBeGreaterThan(m.frame[3]);
          expect(r[r.length - 2]![1], `${e.id} lane`).toBeLessThan(m.target[1]);
        }
        const grown: Rect4 = [box[0] - 5, box[1] - 5, box[2] + 5, box[3] + 5];
        for (let i = 0; i < r.length - 1; i++) {
          for (const b of input.bubbles) expect(distToSeg(r[i]!, r[i + 1]!, b.c), `${e.id} bubble`).toBeGreaterThanOrEqual(b.r - LANE_SQUEEZE);
          expect(hitsRect(r[i]!, r[i + 1]!, grown), `${e.id} tag`).toBe(false);
        }
      }
      // an element with no clear lane is drawn with its tag and no leader; most have one
      expect(noRoute).toBeLessThan(samples.length / 4);
    });
  }
});

describe('the first element', () => {
  it('has a route on the laptop model', () => {
    const m = models.find((x) => x.name === 'laptop')!;
    const out = sightLayout(scene(m).inputFor('COL-S2-B3'));
    expect(out.route).toBeDefined();
    expect(out.route![out.route!.length - 1]).toEqual(m.target);
  });
  it('has a tag, and a leader that comes onto the target from the lane when one is clear, on the phone model', () => {
    const m = models[0]!;
    const out = sightLayout(scene(m).inputFor('COL-S2-B3'));
    expect(out.tag.w).toBeGreaterThan(0);
    if (out.route) {
      const a = out.route[out.route.length - 2]!;
      expect(a[1]).toBeGreaterThan(m.frame[3]);
      expect(a[1]).toBeLessThan(m.target[1]);
    }
  });
});

describe('the parts a phone opens on', () => {
  // the part the page opens on after a check, and two that stand low in front: each has a leader to its entry at a 254 x 245 view
  const m = models.find((x) => x.name === 'small phone')!;
  for (const id of ['COL-S2-B3', 'WAL-S0-C2-C3', 'CHJ-S0-C2-C3']) {
    it(`${id} has a route to its entry`, () => {
      const out = sightLayout(scene(m).inputFor(id));
      expect(out.route, id).toBeDefined();
      expect(out.route![out.route!.length - 1]).toEqual(m.target);
    });
  }
});

describe('no way through', () => {
  it('gives a tag and no route, never a straight line', () => {
    const m = models[0]!;
    const { inputFor } = scene(m);
    const input = inputFor('COL-S2-B3');
    const ring: SightInput['bubbles'] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ring.push({ c: [m.target[0] + Math.cos(a) * 30, m.target[1] + Math.sin(a) * 30], r: 30 });
    }
    const out = sightLayout({ ...input, bubbles: [...input.bubbles, ...ring] });
    expect(out.tag.w).toBeGreaterThan(0);
    expect(out.route).toBeUndefined();
  });
});
