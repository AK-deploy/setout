import type { ElementKind } from './types.js';

export const FINDING_STATUSES = ['as_designed', 'missing', 'shifted', 'different', 'cannot_judge', 'not_assessed'] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

/** Statuses the model may answer with. `not_assessed` is set only by our own code. */
export const MODEL_STATUSES = ['as_designed', 'missing', 'shifted', 'different', 'cannot_judge'] as const;
export type ModelStatus = (typeof MODEL_STATUSES)[number];

export const DEVIATIONS: readonly FindingStatus[] = ['missing', 'shifted', 'different'];

export function isDeviation(status: FindingStatus): boolean {
  return DEVIATIONS.includes(status);
}

export type Severity = 'high' | 'medium' | 'low' | 'none';

export const DIRECTIONS = ['left', 'right', 'up', 'down', 'nearer', 'farther'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** Normalised image box, each value 0 to 1: left, top, right, bottom. */
export type Box = [number, number, number, number];

export type SecondLook = 'none' | 'agreed' | 'cleared' | 'unsure' | 'raised';

export interface Decision {
  verdict: 'confirmed' | 'dismissed';
  /** Server time, ISO 8601. */
  at: string;
  note?: string;
}

export interface Finding {
  /** The numbered mark on the design render. */
  n: number;
  elementId: string;
  kind: ElementKind;
  label: string;
  status: FindingStatus;
  /** 0 to 1, as reported by the model after our repairs. 0 when not assessed. */
  confidence: number;
  /** Where on the photo to look: the element's design position. */
  box?: Box;
  /** Rough offset for `shifted`, always a multiple of 10 cm. */
  offsetCm?: number;
  direction?: Direction;
  /** The model's one-line reason. Untrusted text: show as plain text only. */
  note: string;
  /** Set by code from the element kind, never by the model. */
  severity: Severity;
  why: string;
  reference: string;
  secondLook: SecondLook;
  /** Set by code when the answer should not be acted on without a person looking. */
  handoff?: Handoff;
  decision?: Decision;
}

/** Why a finding is handed to a person, and what that person should do. */
export interface Handoff {
  reason: string;
  ask: string;
}

/**
 * Decide whether a finding needs a person before anyone acts on it. Unsure answers always do.
 * So does any deviation: the model's flag is a prompt to look, never an instruction to break out concrete.
 */
export function handoffFor(f: Pick<Finding, 'status' | 'confidence' | 'secondLook' | 'label' | 'severity'>): Handoff | undefined {
  if (f.status === 'as_designed') {
    // A pass the model was barely sure of is not a pass to rely on.
    if (confidenceBand(f.confidence) !== 'low') return undefined;
    return { reason: 'The check passed this element, but with low confidence.', ask: `Glance at ${f.label} on site to confirm it matches the drawing.` };
  }
  if (f.status === 'not_assessed') return { reason: 'The model gave no answer for this element.', ask: `Look at ${f.label} on site and record whether it matches the drawing.` };
  if (f.status === 'cannot_judge') {
    return {
      reason: f.secondLook === 'unsure' ? 'One look saw a deviation and the other did not, so no flag is raised and no pass is given.' : 'The photo does not show this element clearly enough to judge.',
      ask: `Check ${f.label} on site, or photograph it from closer or from another side and check again.`,
    };
  }
  const sure = confidenceBand(f.confidence) === 'high';
  return {
    reason: sure ? 'Both looks see a deviation. A photo check cannot measure it.' : 'Both looks see a deviation, but not with high confidence.',
    ask: f.severity === 'high' ? `Confirm ${f.label} on site today, then take it to the structural engineer or safety officer.` : `Confirm ${f.label} on site before the next trade starts.`,
  };
}

export const STATUS_LABEL: Record<FindingStatus, string> = {
  as_designed: 'Matches the drawing',
  missing: 'Not built',
  shifted: 'Out of position',
  different: 'Differs from the drawing',
  cannot_judge: 'Can’t judge from this photo',
  not_assessed: 'Not assessed',
};

/** Confidence bands. One place, so the wording and the thresholds cannot drift apart. */
export const CONFIDENCE = { high: 0.85, medium: 0.6, floor: 0.5 } as const;

export type ConfidenceBand = 'high' | 'medium' | 'low';

export function confidenceBand(confidence: number): ConfidenceBand {
  if (confidence >= CONFIDENCE.high) return 'high';
  if (confidence >= CONFIDENCE.medium) return 'medium';
  return 'low';
}

export function confidenceText(confidence: number): string {
  const band = confidenceBand(confidence);
  const n = confidence.toFixed(2);
  if (band === 'high') return `High · ${n}`;
  if (band === 'medium') return `Medium · ${n}`;
  return `Low · ${n} — take a closer look`;
}

const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2, none: 3 };

/** Review order: deviations first, most severe first, then the ones the model was least sure of. */
export function reviewOrder(findings: Finding[]): Finding[] {
  const group = (f: Finding) => (isDeviation(f.status) ? 0 : f.status === 'cannot_judge' ? 1 : f.status === 'not_assessed' ? 2 : 3);
  return [...findings].sort(
    (a, b) =>
      group(a) - group(b) ||
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      a.confidence - b.confidence ||
      a.n - b.n,
  );
}
