import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import type { UnitCheck } from '../../../../shared/unit/types';
import { PadDrawing } from './PadDrawing';
import { padDrawingOf } from './pad';
import { shotPage } from './testing/shot';

const project = jobProject(SAMPLE_JOB);
const equipment = project.equipment!;
const ch01 = equipment.units.find((u) => u.tag === 'CH-01')!;
const ch02 = equipment.units.find((u) => u.tag === 'CH-02')!;
const p1 = equipment.pads.find((p) => p.id === 'P-1')!;

const placed = { status: 'placed', basis: 'placed_by_geometry', sheet: 'F3', level: 3, pad: { id: 'P-1', level: 3 }, spot: { x: 3.45, z: 5.85 }, aimAt: 'unit' };
const make = (over: Record<string, unknown>): UnitCheck => ({ projectId: project.id, outcome: 'right_unit_right_place', place: placed, unit: { tag: 'CH-01', plannedPad: 'P-1', plannedLevel: 3 }, ...over }) as unknown as UnitCheck;

const right = make({});
const elsewhere = make({ outcome: 'right_model_planned_elsewhere', unit: { tag: 'CH-02', plannedPad: 'P-2', plannedLevel: 4 } });
const noOrder = make({ outcome: 'on_no_order', unit: undefined });
const draw = (check: UnitCheck, label = 'Sheet F3') => renderToStaticMarkup(createElement(PadDrawing, { check, project, label }));

describe('padDrawingOf', () => {
  it('right unit, right place: the sheet, the pad, the aim and the unit on the pad', () => {
    const f = padDrawingOf(right, project)!;
    expect(f.anchor.id).toBe('F3');
    expect(f.hot).toBe('P-1');
    expect(f.aim).toEqual([3.45, 5.85]);
    expect(f.unit).toEqual({ x: p1.x, z: p1.z, length: ch01.length, width: ch01.width, away: false });
    expect(f.elsewhere).toBeUndefined();
  });

  it('right model, planned elsewhere: the unit is away and the reference is given', () => {
    const f = padDrawingOf(elsewhere, project)!;
    expect(f.unit).toEqual({ x: p1.x, z: p1.z, length: ch02.length, width: ch02.width, away: true });
    expect(f.elsewhere).toBe('P-2 / F4');
  });

  it('planned elsewhere without a known planned pad or level has no reference', () => {
    expect(padDrawingOf(make({ outcome: 'right_model_planned_elsewhere', unit: { tag: 'CH-02', plannedPad: 'P-2' } }), project)!.elsewhere).toBeUndefined();
    expect(padDrawingOf(make({ outcome: 'right_model_planned_elsewhere', unit: { tag: 'CH-02', plannedLevel: 4 } }), project)!.elsewhere).toBeUndefined();
  });

  it('on no order: the pad and the aim, no unit box, no reference', () => {
    const f = padDrawingOf(noOrder, project)!;
    expect(f.hot).toBe('P-1');
    expect(f.aim).toEqual([3.45, 5.85]);
    expect(f.unit).toBeUndefined();
    expect(f.elsewhere).toBeUndefined();
  });

  it('draws no unit box for a tag the equipment does not hold', () => {
    const f = padDrawingOf(make({ unit: { tag: 'XX-99', plannedPad: 'P-1', plannedLevel: 3 } }), project)!;
    expect(f.unit).toBeUndefined();
    expect(f.hot).toBe('P-1');
  });

  it('a place with no pad: no hot pad, no unit box, the aim still', () => {
    const f = padDrawingOf(make({ place: { ...placed, pad: undefined } }), project)!;
    expect(f.hot).toBeUndefined();
    expect(f.unit).toBeUndefined();
    expect(f.aim).toEqual([3.45, 5.85]);
  });

  it('a pad the equipment does not hold: no unit box', () => {
    const f = padDrawingOf(make({ place: { ...placed, pad: { id: 'P-9', level: 3 } } }), project)!;
    expect(f.hot).toBe('P-9');
    expect(f.unit).toBeUndefined();
  });

  it('a place with no spot: no aim', () => {
    expect(padDrawingOf(make({ place: { ...placed, spot: undefined } }), project)!.aim).toBeUndefined();
  });

  it('is undefined for a check that was not placed, a sheet the project lacks and an upright sheet', () => {
    expect(padDrawingOf(make({ place: { status: 'cannot_place', reason: 'no_code_found' } }), project)).toBeUndefined();
    expect(padDrawingOf(make({ place: { ...placed, sheet: 'F9' } }), project)).toBeUndefined();
    const f3 = project.anchors.find((a) => a.id === 'F3')!;
    const { floor: _floor, ...rest } = f3;
    const upright = { ...project, anchors: [{ ...rest, kind: 'upright' as const }] };
    expect(padDrawingOf(right, upright)).toBeUndefined();
  });
});

describe('PadDrawing markup', () => {
  it('keeps the band for a unit that stands where it is planned', () => {
    const m = draw(right);
    expect(m).toContain('role="img"');
    expect(m).toContain('aria-label="Sheet F3"');
    expect(m).toContain('viewBox="-1 -37 299 284"');
    expect(m.match(/class="fs-pad is-hot"/g)).toHaveLength(1);
    expect(m.match(/class="fs-unit"/g)).toHaveLength(1);
    expect(m.match(/class="fix aim"/g)).toHaveLength(1);
    expect(m).not.toContain('class="far"');
  });

  it('uses the band for a unit planned elsewhere, with the arrow 18 mm in from the unit\'s right end', () => {
    const m = draw(elsewhere, 'Sheet F3, planned at P-2');
    expect(m).toContain('aria-label="Sheet F3, planned at P-2"');
    expect(m).toContain('viewBox="-1 -1 299 284"');
    expect(m).toMatch(/class="fs-paper" x="0" y="0" width="297" height="280"/);
    expect(m.match(/class="fs-pad is-hot"/g)).toHaveLength(1);
    expect(m.match(/class="fs-unit is-away"/g)).toHaveLength(1);
    expect(m.match(/class="fix aim"/g)).toHaveLength(1);
    expect(m).toContain('>P-2 / F4</text>');
  });

  it('on no order draws no unit', () => {
    const m = draw(noOrder);
    expect(m).not.toContain('fs-unit');
    expect(m.match(/class="fs-pad is-hot"/g)).toHaveLength(1);
    expect(m.match(/class="fix aim"/g)).toHaveLength(1);
  });

  it('renders nothing for a check that cannot be placed', () => {
    expect(draw(make({ place: { status: 'cannot_place', reason: 'no_code_found' } }))).toBe('');
  });
});

describe('looking', () => {
  it('writes the drawings when DRAW_SHOT_DIR is set', () => {
    const ground = (inner: string) => `<div style="background:var(--board);padding:16px;width:328px;margin:0 0 16px">${inner}</div>`;
    shotPage('pad', ground(draw(right)) + ground(draw(elsewhere)) + ground(draw(noOrder)), ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/floor.css'], { width: 360 });
  });
});
