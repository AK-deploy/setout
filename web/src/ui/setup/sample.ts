/**
 * Sample values for the development-only parts page; the notes are composed, not a model's. Nothing a real screen
 * may import. The severity, the reason and the standard of each finding come from the code table (assess), so none
 * is typed here.
 */
import type { Finding, FindingStatus, SecondLook } from '../../../../shared/findings';
import { assess } from '../../../../shared/severity';
import type { ElementKind } from '../../../../shared/types';

export const SAMPLE_MODEL = 'gemini-3.5-flash';

export const SAMPLE_RUN_LINE = { seconds: 96, inr: 3.97 };

function finding(n: number, elementId: string, kind: ElementKind, label: string, status: FindingStatus, confidence: number, secondLook: SecondLook, note: string): Finding {
  const { severity, why, reference } = assess(kind, status);
  return { n, elementId, kind, label, status, confidence, note, severity, why, reference, secondLook };
}

export function sampleFindings(): Finding[] {
  return [
    finding(51, 'SLB-S1-B2', 'slab', 'Slab bay B2-C3 · second floor', 'missing', 0.9, 'agreed', 'beams on all four sides with open space between them, no slab'),
    finding(2, 'GRD-S1-C1-C2', 'guardrail', 'Edge guardrail C1-C2 · second floor slab', 'missing', 0.93, 'agreed', 'open slab edge here, no posts or rails'),
    finding(19, 'COL-S2-B3', 'column', 'Column B3 · second floor', 'missing', 0.96, 'agreed', 'no column inside the outline, sky and the far guardrail show through'),
    finding(56, 'STB-S2-A1', 'starter_bars', 'Starter bars, column A1 · above second floor', 'cannot_judge', 0.58, 'unsure', ''),
    finding(60, 'COL-S1-A1', 'column', 'Column A1 · first floor', 'not_assessed', 0, 'none', ''),
  ];
}
