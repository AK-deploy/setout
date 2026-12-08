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

/** 'unsure' is only read from checks stored earlier; new checks say 'disagreed' or 'unfinished' instead. */
export type SecondLook = 'none' | 'agreed' | 'cleared' | 'unsure' | 'raised' | 'disagreed' | 'unfinished';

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
  /** Set on every finding since the repair: a model looked at the photo; nothing was measured. Absent on checks stored earlier. */
  basis?: 'seen_by_eye';
  /** Set by code when the answer should not be acted on without a person looking. */
  handoff?: Handoff;
  decision?: Decision;
}

/** Why a finding is handed to a person, and what that person should do. */
export interface Handoff {
  reason: string;
  ask: string;
}

export type HandoffReasonKey =
  | 'pass_low_confidence'
  | 'not_assessed'
  | 'looks_not_settled'
  | 'not_clear'
  | 'two_looks_sure'
  | 'two_looks_unsure'
  | 'one_look_sure'
  | 'one_look_unsure'
  | 'second_look_only';

/** The reason a finding is handed to a person, one sentence per key. */
export const HANDOFF_REASON: Record<HandoffReasonKey, string> = {
  pass_low_confidence: 'The check passed this element, but with low confidence.',
  not_assessed: 'The model gave no answer for this element.',
  looks_not_settled: 'The two looks did not both see a deviation, so no flag is raised and no pass is given.',
  not_clear: 'The photo does not show this element clearly enough to judge.',
  two_looks_sure: 'Both looks see a deviation. A photo check cannot measure it.',
  two_looks_unsure: 'Both looks see a deviation, but not with high confidence.',
  one_look_sure: 'One look sees a deviation. There was no second look. A photo check cannot measure it.',
  one_look_unsure: 'One look sees a deviation, but not with high confidence. There was no second look.',
  second_look_only: 'The first look could not judge. The second look sees a deviation, but not with high confidence.',
};

/** Which reason fits what happened. Undefined only for a pass that is not at low confidence. */
export function handoffReasonKey(f: Pick<Finding, 'status' | 'confidence' | 'secondLook'>): HandoffReasonKey | undefined {
  if (f.status === 'as_designed') return confidenceBand(f.confidence) === 'low' ? 'pass_low_confidence' : undefined;
  if (f.status === 'not_assessed') return 'not_assessed';
  if (f.status === 'cannot_judge') return f.secondLook === 'unsure' || f.secondLook === 'disagreed' || f.secondLook === 'unfinished' ? 'looks_not_settled' : 'not_clear';
  const sure = confidenceBand(f.confidence) === 'high';
  if (f.secondLook === 'agreed') return sure ? 'two_looks_sure' : 'two_looks_unsure';
  if (f.secondLook === 'raised') return 'second_look_only';
  return sure ? 'one_look_sure' : 'one_look_unsure';
}

/**
 * Decide whether a finding needs a person before anyone acts on it. Unsure answers always do.
 * So does any deviation: the model's flag is a prompt to look, never an instruction to break out concrete.
 */
export function handoffFor(f: Pick<Finding, 'status' | 'confidence' | 'secondLook' | 'label' | 'severity'>): Handoff | undefined {
  const key = handoffReasonKey(f);
  if (key === undefined) return undefined;
  const reason = HANDOFF_REASON[key];
  if (f.status === 'as_designed') return { reason, ask: `Glance at ${f.label} on site to confirm it matches the drawing.` };
  if (f.status === 'not_assessed') return { reason, ask: `Look at ${f.label} on site and record whether it matches the drawing.` };
  if (f.status === 'cannot_judge') return { reason, ask: `Check ${f.label} on site, or photograph it from closer or from another side and check again.` };
  return {
    reason,
    ask: f.severity === 'high' ? `Confirm ${f.label} on site today, then take it to the structural engineer or safety officer.` : `Confirm ${f.label} on site before the next trade starts.`,
  };
}

/** The finding with its handoff worked out again from its stored facts, and without the property when none is due. */
export function withHandoff(f: Finding): Finding {
  const { handoff: _stale, ...rest } = f;
  const handoff = handoffFor(f);
  return handoff ? { ...rest, handoff } : rest;
}

/** What a screen or a tool says when no AI model is connected. The same two sentences are in WORDS.noModelHead and WORDS.noModelRest. */
export const NO_MODEL = { head: 'No AI model is connected.', rest: 'Nothing looked at this picture.' } as const;

/**
 * A check as it leaves the server. With no model (`mode` 'standin') no finding leaves, whatever the stored file holds: a check
 * stored by an earlier build may hold placeholder answers, and those and the repairs made to them are not shown. A run with no
 * model and no findings is as it is: its warnings may hold the placement note of an uploaded photo. A live run's findings have
 * their handoff worked out again from their stored facts.
 */
export function shownRun<T extends { mode: 'live' | 'standin'; findings: Finding[]; warnings: string[] }>(run: T): T {
  if (run.mode === 'standin') return run.findings.length === 0 ? run : { ...run, findings: [], warnings: [] };
  return { ...run, findings: run.findings.map(withHandoff) };
}

export const STATUS_LABEL: Record<FindingStatus, string> = {
  as_designed: 'No difference seen',
  missing: 'Not built',
  shifted: 'Out of position',
  different: 'Differs from the drawing',
  cannot_judge: 'Cannot judge',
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

/**
 * Whether a finding is one the check hands to a person. Decided from the status and the confidence alone, never from a stored
 * `handoff`, which may be stale and is set for the not assessed too. A deviation, a finding that cannot be judged and a pass at
 * low confidence need a person; the not assessed are counted on their own; a pass at medium or high confidence shows no difference.
 */
export function needsPerson(f: Pick<Finding, 'status' | 'confidence'>): boolean {
  if (f.status === 'not_assessed') return false;
  if (f.status === 'as_designed') return confidenceBand(f.confidence) === 'low';
  return true;
}

export interface FindingCounts {
  /** Every finding of the check. */
  total: number;
  /** differ + cannotJudge + lowConfidencePass. */
  needPerson: number;
  /** Missing, shifted or different. */
  differ: number;
  cannotJudge: number;
  /** Passes at low confidence. */
  lowConfidencePass: number;
  /** Elements the check did not assess. Not part of needPerson. */
  notAssessed: number;
  /** Passes that are not at low confidence. Not a sign-off. */
  noDifference: number;
  /** Findings that need a person and already carry that person's decision. Counted beside needPerson, never taken from it. */
  decided: number;
}

/**
 * The one counting rule: needPerson + notAssessed + noDifference === total.
 * Other fields still count the old way, for the first build's clients: `handed_to_person` and `as_designed` in a check's
 * `counts`, `matching` and `unjudged` in `site_status`, `matched` and `unsure` in the report's `facts`.
 */
export function countFindings(findings: readonly Finding[]): FindingCounts {
  const counts: FindingCounts = { total: findings.length, needPerson: 0, differ: 0, cannotJudge: 0, lowConfidencePass: 0, notAssessed: 0, noDifference: 0, decided: 0 };
  for (const f of findings) {
    if (f.status === 'not_assessed') counts.notAssessed += 1;
    else if (isDeviation(f.status)) counts.differ += 1;
    else if (f.status === 'cannot_judge') counts.cannotJudge += 1;
    else if (needsPerson(f)) counts.lowConfidencePass += 1;
    else counts.noDifference += 1;
    if (needsPerson(f) && f.decision) counts.decided += 1;
  }
  counts.needPerson = counts.differ + counts.cannotJudge + counts.lowConfidencePass;
  return counts;
}

/** The findings a person should look at, in review order. */
export function reviewList(findings: Finding[]): Finding[] {
  return reviewOrder(findings.filter(needsPerson));
}
