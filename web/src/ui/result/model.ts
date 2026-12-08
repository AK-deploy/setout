import type { CheckRun } from '../../../../shared/api';
import {
  countFindings,
  handoffReasonKey,
  isDeviation,
  needsPerson,
  reviewList,
  type Finding,
  type FindingCounts,
  type FindingStatus,
} from '../../../../shared/findings';
import { ELEMENT_KINDS, type ElementKind, type Project } from '../../../../shared/types';
import { elementName, splitLabel, whereText, type Lang } from '../../../../shared/words';
import { paths, withQuery } from '../../lib/router';

export type ResultState = 'no_model' | 'none' | 'review';

export interface ResultView {
  state: ResultState;
  counts: FindingCounts;
  need: Finding[];
  groups: { status: FindingStatus; items: Finding[] }[];
  notAssessed: Finding[];
  same: Finding[];
  sameByKind: { kind: ElementKind; items: Finding[] }[];
  undecided: Finding[];
}

export type FindingMode = 'decide' | 'cannot' | 'pass' | 'not_assessed';

/** What a finding offers a person: a decision, a call to look closer, a glance at a pass, or nothing. */
export function findingMode(f: Pick<Finding, 'status'>): FindingMode {
  if (isDeviation(f.status)) return 'decide';
  if (f.status === 'cannot_judge') return 'cannot';
  if (f.status === 'as_designed') return 'pass';
  return 'not_assessed';
}

const byN = (a: Finding, b: Finding) => a.n - b.n;

/** Everything a screen shows of a check, worked out once. With no model the findings are not read. */
export function resultOf(run: Pick<CheckRun, 'mode' | 'findings'>): ResultView {
  if (run.mode === 'standin') {
    return { state: 'no_model', counts: countFindings([]), need: [], groups: [], notAssessed: [], same: [], sameByKind: [], undecided: [] };
  }
  const counts = countFindings(run.findings);
  const need = reviewList(run.findings);
  const groups: { status: FindingStatus; items: Finding[] }[] = [];
  for (const f of need) {
    const last = groups.find((g) => g.status === f.status);
    if (last) last.items.push(f);
    else groups.push({ status: f.status, items: [f] });
  }
  const notAssessed = run.findings.filter((f) => f.status === 'not_assessed').sort(byN);
  const same = run.findings.filter((f) => f.status === 'as_designed' && !needsPerson(f)).sort(byN);
  const kinds = new Map<ElementKind, Finding[]>();
  for (const f of same) kinds.set(f.kind, [...(kinds.get(f.kind) ?? []), f]);
  const sameByKind = [...kinds.entries()]
    .map(([kind, items]) => ({ kind, items }))
    .sort((a, b) => b.items.length - a.items.length || ELEMENT_KINDS.indexOf(a.kind) - ELEMENT_KINDS.indexOf(b.kind));
  const undecided = need.filter((f) => {
    const mode = findingMode(f);
    return (mode === 'decide' || mode === 'cannot') && !f.decision;
  });
  return { state: need.length > 0 ? 'review' : 'none', counts, need, groups, notAssessed, same, sameByKind, undecided };
}

/** The key in WORDS of the sentence that tells a person what to do about a finding. */
export function askKey(f: Pick<Finding, 'status' | 'severity'>): 'personAsk' | 'personAskMedium' | 'personAskCannot' | undefined {
  if (f.status === 'cannot_judge') return 'personAskCannot';
  if (isDeviation(f.status)) return f.severity === 'high' ? 'personAsk' : 'personAskMedium';
  return undefined;
}

/** Whether the reason line is shown: only where the confidence line and the second-look line do not already say it. */
export function showsReason(f: Pick<Finding, 'status' | 'confidence' | 'secondLook'>): boolean {
  const key = handoffReasonKey(f);
  return key === 'looks_not_settled' || key === 'not_clear' || key === 'pass_low_confidence' || key === 'not_assessed' || key === 'second_look_only';
}

/** The next finding to decide: the first after `after` in review order, else the first that is not `after`. */
export function nextToDecide(view: ResultView, after?: number): Finding | undefined {
  if (after === undefined) return view.undecided[0];
  const at = view.need.findIndex((f) => f.n === after);
  const later = view.undecided.find((f) => view.need.findIndex((g) => g.n === f.n) > at);
  return later ?? view.undecided.find((f) => f.n !== after);
}

export type MainStep = { kind: 'start'; n: number } | { kind: 'next'; n: number } | { kind: 'report' } | { kind: 'another' } | { kind: 'save' };

/** The one step the page offers as its main button. */
export function mainStep(view: ResultView): MainStep {
  if (view.state === 'no_model') return { kind: 'save' };
  if (view.state === 'none') return { kind: 'another' };
  const first = view.need[0];
  if (!first) return { kind: 'another' };
  if (!view.need.some((f) => f.decision)) return { kind: 'start', n: first.n };
  const next = nextToDecide(view);
  return next ? { kind: 'next', n: next.n } : { kind: 'report' };
}

/** Why some elements were not assessed, from what the check stored. Nothing is read out of its warnings. */
export function notAssessedWhy(run: {
  findings: readonly Pick<Finding, 'status'>[];
  modelFailures?: readonly { message: string }[];
  firstLooks?: { calls: number; failed: number };
}): { n: number; failed?: number; calls?: number; reasons: string[] } | undefined {
  const n = run.findings.filter((f) => f.status === 'not_assessed').length;
  if (n === 0) return undefined;
  const why: { n: number; failed?: number; calls?: number; reasons: string[] } = { n, reasons: [...new Set((run.modelFailures ?? []).map((m) => m.message))] };
  if (run.firstLooks && run.firstLooks.failed > 0) {
    why.failed = run.firstLooks.failed;
    why.calls = run.firstLooks.calls;
  }
  return why;
}

export function findingNames(f: Pick<Finding, 'kind' | 'label'>, lang: Lang): { what: string; where: string } {
  const s = splitLabel(f.label);
  return { what: elementName(f.kind, s.what, lang), where: whereText(s.where, lang) };
}

/** The name of a camera position: "P1 front, left corner". The id alone when the sheet is not known. */
export function sheetName(project: Project | undefined, anchorId: string, lang: Lang): string {
  const anchor = project?.anchors.find((a) => a.id === anchorId);
  if (!anchor) return anchorId;
  return `${anchor.id} ${whereText(splitLabel(anchor.label).where, lang)}`.trim();
}

export const findingPath = (base: string, n: number): string => withQuery(base, { n });
export const recordPath = (base: string, n: number): string => withQuery(base, { n, view: 'record' });
export const issuePath = (base: string, n: number): string => withQuery(base, { n, issue: 1 });
export const reportPath = (projectId: string): string => withQuery(paths.checks, { report: projectId });
export const againPath = (run: Pick<CheckRun, 'source' | 'projectId' | 'anchorId'>): string =>
  run.source === 'virtual' ? paths.site : paths.live(run.projectId, run.anchorId);
