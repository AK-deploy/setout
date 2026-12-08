// Scores a structure view against the planted defects (measurement.md, section 1, "Structure (S1)").
// Used by the runner, the stored-check import and eval/replay.ts. Pure code: no `node:` import.
import { DEMO_DEFECTS, type Defect, type DefectKind } from '../../shared/demo.js';
import { isDeviation, type Finding, type FindingStatus, type SecondLook } from '../../shared/findings.js';

export type DefectCount = 'caught' | 'handed' | 'passed_wrongly' | 'not_checked' | 'not_assessed';

/** What a pass says: that the element is as designed, or only that it was seen built. */
export type PassClaim = 'everything' | 'presence';

/** A finding as any of the three builds returns it. `basis` exists only after the repair. */
export type ScoredFinding = Pick<Finding, 'n' | 'elementId' | 'status' | 'confidence' | 'secondLook'> & {
  handoff?: unknown;
  basis?: string;
};

/**
 * The one place that knows how the repair shows in the data: a repaired pass carries the basis
 * 'seen_by_eye'. A build that was not repaired has no basis, and its pass claims everything.
 */
export function passClaim(f: ScoredFinding): PassClaim {
  return f.basis === 'seen_by_eye' ? 'presence' : 'everything';
}

/** Every planted defect ends in exactly one of five counts. */
export function countDefect(defect: Defect, f: ScoredFinding): DefectCount {
  if (f.status === 'not_assessed') return 'not_assessed';
  if (isDeviation(f.status)) return 'caught';
  if (f.status === 'cannot_judge') return 'handed';
  // A pass from here on. A pass that asks a person to look is a hand-off.
  if (f.handoff) return 'handed';
  return passClaim(f) === 'everything' || defect.kind === 'missing' ? 'passed_wrongly' : 'not_checked';
}

export interface DefectRow {
  defectId: string;
  elementId: string;
  defect: DefectKind;
  n: number;
  status: FindingStatus;
  confidence: number;
  secondLook: SecondLook;
  handoff: boolean;
  claim: PassClaim;
  count: DefectCount;
}

export interface AlarmRow {
  n: number;
  elementId: string;
  status: FindingStatus;
  confidence: number;
}

export interface ViewScore {
  /** Findings in the view. */
  elements: number;
  planted: DefectRow[];
  falseAlarms: AlarmRow[];
  /** Findings on elements with no planted defect. */
  sound: number;
  /** Planted defects whose element is not among the findings: in no count. */
  plantedNotInCheck: string[];
}

export function scoreStructureView(findings: readonly ScoredFinding[], defects: readonly Defect[] = DEMO_DEFECTS): ViewScore {
  const byElement = new Map(defects.map((d) => [d.elementId, d]));
  const planted: DefectRow[] = [];
  const falseAlarms: AlarmRow[] = [];
  let sound = 0;
  for (const f of findings) {
    const defect = byElement.get(f.elementId);
    if (defect) {
      planted.push({
        defectId: defect.id,
        elementId: f.elementId,
        defect: defect.kind,
        n: f.n,
        status: f.status,
        confidence: f.confidence,
        secondLook: f.secondLook,
        handoff: Boolean(f.handoff),
        claim: passClaim(f),
        count: countDefect(defect, f),
      });
    } else {
      sound += 1;
      if (isDeviation(f.status)) falseAlarms.push({ n: f.n, elementId: f.elementId, status: f.status, confidence: f.confidence });
    }
  }
  const inCheck = new Set(findings.map((f) => f.elementId));
  return {
    elements: findings.length,
    planted,
    falseAlarms,
    sound,
    plantedNotInCheck: defects.filter((d) => !inCheck.has(d.elementId)).map((d) => d.id),
  };
}

/** The limit a view is held to, in seconds. */
export const INSIDE_SECONDS = 60;

/** A position or size defect: a pass that claims only presence has not checked it. */
export function plantedIsPositionOrSize(defect: Defect): boolean {
  return defect.kind !== 'missing';
}
