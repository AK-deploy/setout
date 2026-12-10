import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import { SiteView } from './SiteView';
import { SCENE, SWAY, TURN_STEP, sceneFit, swayYaw } from './site-view';

describe('sceneFit', () => {
  it('lays the window of the picture over the box', () => {
    const a = sceneFit(1300, 880);
    expect(a).toEqual({ scale: 1, width: 1600, height: 1200, left: -150, top: -40 });
    const b = sceneFit(276, 300);
    expect(b.scale).toBeCloseTo(300 / 880, 9);
    expect(b.width).toBeCloseTo(545.45, 2);
    expect(b.height).toBeCloseTo(409.09, 2);
    expect(b.left).toBeCloseTo(-134.73, 2);
    expect(b.top).toBeCloseTo(-13.64, 2);
  });
  it('covers every box and ends above the QR sheet', () => {
    for (const [w, h] of [[276, 220], [276, 320], [860, 664], [1200, 400]] as const) {
      const f = sceneFit(w, h);
      expect(f.left).toBeLessThanOrEqual(0);
      expect(f.top).toBeLessThanOrEqual(0);
      expect(f.left + f.width).toBeGreaterThanOrEqual(w - 0.01);
      expect(f.top + f.height).toBeGreaterThanOrEqual(h - 0.01);
      expect((h - f.top) / f.scale).toBeLessThanOrEqual(920.5);
    }
    expect(SCENE.y + SCENE.ch).toBe(920);
  });
  it('gives zeros for a box with no size', () => {
    expect(sceneFit(0, 300)).toEqual({ scale: 0, width: 0, height: 0, left: 0, top: 0 });
    expect(sceneFit(300, 0)).toEqual({ scale: 0, width: 0, height: 0, left: 0, top: 0 });
  });
});

describe('swayYaw', () => {
  it('is still outside 500 to 2700 ms', () => {
    for (const ms of [0, 499, 500, 2700, 5000]) expect(swayYaw(ms)).toBe(0);
  });
  it('goes left, right and back', () => {
    expect(swayYaw(1160)).toBeCloseTo(-SWAY.yaw, 9);
    expect(swayYaw(2084)).toBeCloseTo(SWAY.yaw, 9);
    expect(swayYaw(520)).toBeLessThan(0);
    expect(swayYaw(2680)).toBeGreaterThan(0);
    for (let ms = 0; ms <= 3000; ms += 20) expect(Math.abs(swayYaw(ms))).toBeLessThanOrEqual(SWAY.yaw + 1e-9);
  });
  it('is 4 degrees and a step of 0.08', () => {
    expect(SWAY.yaw).toBeCloseTo((4 * Math.PI) / 180, 12);
    expect(TURN_STEP).toBe(0.08);
  });
});

describe('the element', () => {
  it('is one focusable application region with nothing inside', () => {
    const html = renderToStaticMarkup(createElement(SiteView, { project: demoProject(), spot: 'P1', label: 'L', className: 'scene-view' }));
    expect(html).toBe('<div class="scene-view" tabindex="0" role="application" aria-label="L"></div>');
  });
});

describe('a drag turns only', () => {
  const source = readFileSync(new URL('./SiteView.tsx', import.meta.url), 'utf8');
  it('holds the window, the sway, the lens and the reduced-motion rule', () => {
    expect(source).not.toContain('drag.pitch');
    expect(source).toContain('sceneFit(');
    expect(source).toContain('swayYaw(');
    expect(source).toContain('new THREE.PerspectiveCamera(FOV, W / H');
    expect(source).toContain('prefers-reduced-motion');
  });
});
