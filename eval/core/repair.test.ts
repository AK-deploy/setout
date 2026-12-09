import { describe, expect, it } from 'vitest';
import { DEMO_DEFECTS } from '../../shared/demo.js';
import type { BuildId } from './builds.js';
import { REPAIR_DEFECTS, repairLead, repairRows, shiftMm } from './repair.js';
import type { ResultFile, StructureRow } from './result.js';
import type { DefectRow } from './structure.js';
import { REPAIR_WORDS } from './words.js';

const AT = '2026-12-14T09:00:00.000Z';

function said(defectId: string, over: Partial<DefectRow> = {}): DefectRow {
  const d = DEMO_DEFECTS.find((x) => x.id === defectId)!;
  return {
    defectId,
    elementId: d.elementId,
    defect: d.kind,
    n: 1,
    status: 'as_designed',
    confidence: 0.95,
    secondLook: 'none',
    handoff: false,
    claim: 'everything',
    count: 'passed_wrongly',
    ...over,
  };
}

function row(planted: DefectRow[]): StructureRow {
  return {
    kind: 'structure',
    id: 'S1-P1',
    at: AT,
    seconds: 40,
    view: 'P1',
    runId: 'run-1',
    model: 'model-one',
    calls: 2,
    costInr: 4,
    serverMs: 1000,
    elements: 10,
    sound: 7,
    planted,
    falseAlarms: [],
    plantedNotInCheck: [],
    warnings: 0,
  };
}

function file(build: BuildId, planted: DefectRow[], extra: Partial<ResultFile> = {}): ResultFile {
  return {
    format: 1,
    origin: 'runner',
    build: { id: build, commit: `${build}-commit`, committedAt: '2026-12-01T00:00:00.000Z', dirty: false },
    set: 'S1',
    half: 'open',
    casesSha256: 'a'.repeat(64),
    planned: ['S1-P1'],
    excluded: [],
    canAsk: true,
    sessions: [],
    cases: [row(planted)],
    ...extra,
  };
}

const THREE = ['D02', 'D10', 'D03'];
const round1 = (): ResultFile => file('round1', THREE.map((id) => said(id)));
const final = (): ResultFile => file('final', THREE.map((id) => said(id, { claim: 'presence', count: 'not_checked' })));

describe('the repair rows', () => {
  it('the rows are the planted position and size defects', () => {
    expect(REPAIR_DEFECTS.map((d) => d.id)).toEqual(['D02', 'D10', 'D03']);
    expect(shiftMm(REPAIR_DEFECTS[0]!)).toBe(400);
    expect(shiftMm(REPAIR_DEFECTS[1]!)).toBe(450);
    expect(shiftMm(REPAIR_DEFECTS[2]!)).toBeUndefined();
  });

  it('reads before from Round 1 and after from final', () => {
    const rows = repairRows([round1(), final()], 'P1');
    expect(rows).toHaveLength(3);
    for (const r of rows) {
      expect(r.before).toEqual({ kind: 'said', status: 'as_designed', confidence: 0.95, claim: 'everything', count: 'passed_wrongly' });
      expect(r.after).toMatchObject({ kind: 'said', count: 'not_checked' });
    }
    expect(repairLead(rows)).toEqual({ passed: 3, stopsClaiming: true });
  });

  it('uses the stored record when the runner has not run Round 1 on the view', () => {
    const stored = file('round1', THREE.map((id) => said(id, { confidence: 0.9 })), { origin: 'stored_check', label: 'record-2026-12-08' });
    for (const r of repairRows([stored], 'P1')) expect(r.before).toMatchObject({ kind: 'said', confidence: 0.9 });
    for (const r of repairRows([stored, round1()], 'P1')) expect(r.before).toMatchObject({ kind: 'said', confidence: 0.95 });
  });

  it('says not measured and not in view', () => {
    const rows = repairRows([round1()], 'P1');
    for (const r of rows) expect(r.after).toEqual({ kind: 'not_measured' });
    expect(repairLead(rows)).toEqual({ passed: 3, stopsClaiming: false });
    expect(repairRows([], 'P1').every((r) => r.before.kind === 'not_measured')).toBe(true);
    expect(repairRows([round1()], 'P2').every((r) => r.before.kind === 'not_measured')).toBe(true);
    const without = file('round1', ['D02', 'D10'].map((id) => said(id)));
    expect(repairRows([without], 'P1')[2]!.before).toEqual({ kind: 'not_in_view' });
  });

  it('counts only what the first build passed', () => {
    const planted = [said('D02', { status: 'shifted', count: 'caught' }), said('D10'), said('D03')];
    const rows = repairRows([file('round1', planted), final()], 'P1');
    expect(repairLead(rows).passed).toBe(2);
  });

  it('every planted position or size defect has its sentence', () => {
    for (const d of REPAIR_DEFECTS) expect(REPAIR_WORDS.defect[d.id]).toBeDefined();
  });
});
