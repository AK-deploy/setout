import type { CheckRun } from '../../shared/api.js';
import { DEMO_PROJECT_ID } from '../../shared/demo.js';
import { type Finding, STATUS_LABEL, confidenceBand, isDeviation, reviewOrder } from '../../shared/findings.js';
import { type BuildingElement, ELEMENT_KINDS, type ElementKind, type Project, gridLetter, storeyName } from '../../shared/types.js';
import { dayFacts } from '../text.js';
import type { CheckView, FindingView, HandoffView, Result, Source, StatusItem } from './schemas.js';

/** Turns stored records into what the tools return. Plain functions: no storage, no model. */

/** Most rows a list returns before it says it was cut short. */
export const LIST_CAP = 60;
/** Most unjudged or unreviewed items the site status spells out. The counts are always complete. */
export const STATUS_CAP = 20;

/** Which findings of a check to spell out. The counts cover every finding whichever is chosen. */
export type Show = 'all' | 'attention' | 'none';

export interface Links {
  /** The server's public address, when it knows it. Paths are returned as they are without it. */
  publicUrl: string | undefined;
}

function address(links: Links, path: string): string {
  return links.publicUrl ? `${links.publicUrl}${path}` : path;
}

/** What a printed QR code opens. The web app builds the same link in `web/src/qr/link.ts`. */
export function anchorLink(publicUrl: string, projectId: string, anchorId: string): string {
  return `${publicUrl.replace(/\/+$/, '')}/a/${projectId}/${anchorId}`;
}

export function originOf(projectId: string): 'built_in' | 'stored' {
  return projectId === DEMO_PROJECT_ID ? 'built_in' : 'stored';
}

export function projectSource(projectId: string, links: Links): Source {
  return { type: 'project_record', project_id: projectId, origin: originOf(projectId), record: address(links, `/api/projects/${projectId}`) };
}

export function drawingSource(projectId: string, element: BuildingElement, fields: string[] = Object.keys(element.props), values?: Record<string, string | number>): Source {
  return { type: 'drawing_schedule', project_id: projectId, element_id: element.id, grid: element.grid, fields, ...(values ? { values } : {}) };
}

export function photoSource(run: CheckRun, links: Links, finding?: Finding): Source {
  return { type: 'site_photo', check_id: run.id, image: address(links, run.images.photo), region: finding?.box ?? null, sha256: run.hashes.photo };
}

export function checkSource(run: CheckRun): Source {
  return { type: 'check', check_id: run.id, project_id: run.projectId, anchor_id: run.anchorId, created_at: run.createdAt, mode: run.mode, model: run.model };
}

function checkSources(run: CheckRun, links: Links): Source[] {
  return [
    checkSource(run),
    photoSource(run, links),
    { type: 'design_view', check_id: run.id, image: address(links, run.images.design), sha256: run.hashes.design },
    projectSource(run.projectId, links),
  ];
}

export const STANDIN_NOTICE =
  'No model looked at this photo. The check ran on the offline stand-in, which answers without seeing anything, so every element is reported as not assessed and handed to a person.';

const STANDIN_REASON = 'No model looked at this photo: the check ran on the offline stand-in.';

/**
 * The findings of a check as they may be passed on. A check that ran on the stand-in judged
 * nothing, so its placeholder answers are not passed on: each element is `not_assessed`. The one
 * thing kept is a flag a person confirmed on review, which then rests on that person alone.
 */
export function assessed(run: CheckRun): Finding[] {
  if (run.mode !== 'standin') return run.findings;
  return run.findings.map((f): Finding => {
    const base = { n: f.n, elementId: f.elementId, kind: f.kind, label: f.label, confidence: 0, note: '', secondLook: 'none' as const, ...(f.box ? { box: f.box } : {}) };
    if (f.decision?.verdict === 'confirmed' && isDeviation(f.status)) {
      return {
        ...base,
        status: f.status,
        severity: f.severity,
        why: f.why,
        reference: f.reference,
        decision: f.decision,
        handoff: { reason: `${STANDIN_REASON} This flag rests only on the person who confirmed it.`, ask: `Ask who confirmed ${f.label}, and what they saw.` },
      };
    }
    return {
      ...base,
      status: 'not_assessed',
      severity: 'none',
      why: STANDIN_REASON,
      reference: '',
      handoff: { reason: STANDIN_REASON, ask: `Look at ${f.label} on site, or run the check again with a model connected.` },
      ...(f.decision ? { decision: f.decision } : {}),
    };
  });
}

/** The same check with only what may be passed on. */
export function honest(run: CheckRun): CheckRun {
  return run.mode === 'standin' ? { ...run, findings: assessed(run) } : run;
}

const orNull = (text: string | undefined): string | null => (text ? text : null);

/** One finding, with where it came from. `finding` must come from `assessed(run)`. */
export function findingView(run: CheckRun, finding: Finding, project: Project | undefined, links: Links): FindingView {
  const element = project?.elements.find((e) => e.id === finding.elementId);
  return {
    finding_n: finding.n,
    element_id: finding.elementId,
    label: finding.label,
    kind: finding.kind,
    status: finding.status,
    status_label: STATUS_LABEL[finding.status],
    confidence: finding.confidence,
    confidence_band: confidenceBand(finding.confidence),
    severity: finding.severity,
    why: orNull(finding.why),
    reference: orNull(finding.reference),
    second_look: finding.secondLook,
    offset_cm: finding.offsetCm ?? null,
    direction: finding.direction ?? null,
    note: orNull(finding.note),
    handoff: finding.handoff ?? null,
    decision: finding.decision ? { verdict: finding.decision.verdict, at: finding.decision.at, note: finding.decision.note ?? null } : null,
    // The drawing record is named only when it can be read: a source is never made up.
    sources: [photoSource(run, links, finding), ...(element ? [drawingSource(run.projectId, element)] : [])],
  };
}

export function checkView(run: CheckRun, project: Project | undefined, links: Links, show: Show = 'all'): CheckView {
  const findings = assessed(run);
  const shown = show === 'all' ? findings : show === 'attention' ? reviewOrder(findings.filter((f) => f.status !== 'as_designed')) : [];
  const standin = run.mode === 'standin';
  const of = (test: (f: Finding) => boolean) => findings.filter(test).length;
  return {
    check_id: run.id,
    created_at: run.createdAt,
    project_id: run.projectId,
    project_name: run.projectName,
    anchor_id: run.anchorId,
    capture: run.source,
    model_looked_at_photo: !standin,
    notice: standin ? STANDIN_NOTICE : null,
    counts: {
      findings: findings.length,
      as_designed: of((f) => f.status === 'as_designed'),
      deviating: of((f) => isDeviation(f.status)),
      cannot_judge: of((f) => f.status === 'cannot_judge'),
      not_assessed: of((f) => f.status === 'not_assessed'),
      handed_to_person: of((f) => f.handoff !== undefined),
      reviewed_by_person: of((f) => f.decision !== undefined),
    },
    ledger: {
      model: run.model,
      mode: run.mode,
      model_calls: run.usage.calls,
      input_tokens: run.usage.inputTokens,
      output_tokens: run.usage.outputTokens,
      cost_usd: run.costUsd,
      cost_inr: run.costInr,
      seconds: run.durationMs / 1000,
      app_version: run.appVersion,
    },
    // The stand-in's answers are not passed on, so neither are the repairs made to them.
    repairs: standin ? [] : run.warnings,
    findings_shown: show,
    findings: shown.map((f) => findingView(run, f, project, links)),
    sources: checkSources(run, links),
  };
}

export function checkSummary(check: CheckView): string {
  const c = check.counts;
  const head = `Check ${check.check_id} of ${check.project_name}, ${check.created_at}: ${c.findings} element${c.findings === 1 ? '' : 's'} in view.`;
  if (!check.model_looked_at_photo) return `${head} ${STANDIN_NOTICE}`;
  return `${head} ${c.as_designed} ${c.as_designed === 1 ? 'matches' : 'match'} the drawing, ${c.deviating} ${c.deviating === 1 ? 'deviates' : 'deviate'}, ${c.cannot_judge + c.not_assessed} could not be judged. ${c.handed_to_person} handed to a person.`;
}

export function projectView(project: Project, links: Links): Omit<Result<'get_project'>, 'sources'> {
  const counts = Object.fromEntries(ELEMENT_KINDS.map((kind) => [kind, 0])) as Record<ElementKind, number>;
  for (const element of project.elements) counts[element.kind] += 1;
  return {
    project_id: project.id,
    name: project.name,
    place: orNull(project.place),
    summary: project.summary,
    origin: originOf(project.id),
    grid: {
      numbered: project.gridX.map((offset, i) => ({ line: String(i + 1), offset_m: offset })),
      lettered: project.gridZ.map((offset, i) => ({ line: gridLetter(i), offset_m: offset })),
    },
    levels: project.levels.map((level, index) => ({ index, name: index === 0 ? 'plinth' : `${storeyName(index)} level`, level_m: level })),
    anchors: project.anchors.map((a) => ({
      anchor_id: a.id,
      label: a.label,
      kind: a.kind,
      where: a.where,
      scale: `1:${a.scaleDown}`,
      link: links.publicUrl ? anchorLink(links.publicUrl, project.id, a.id) : null,
    })),
    element_counts: counts,
    elements_total: project.elements.length,
  };
}

export function elementView(project: Project, element: BuildingElement): Result<'find_elements'>['elements'][number] {
  return {
    element_id: element.id,
    kind: element.kind,
    label: element.label,
    storey: element.storey,
    storey_name: storeyName(element.storey),
    grid: element.grid,
    size_m: element.size,
    props: element.props,
    sources: [drawingSource(project.id, element)],
  };
}

/** Whether a grid reference names this element: the same reference, or one end of it. */
export function onGrid(element: BuildingElement, grid: string): boolean {
  return element.grid === grid || element.grid.split('-').includes(grid);
}

interface Seen {
  run: CheckRun;
  finding: Finding;
}

const settles = (f: Finding) => f.status === 'as_designed' || isDeviation(f.status);

/**
 * The answer that stands for each element: the latest one. A later look that settled nothing
 * (could not judge, or no model at all) does not wipe out an earlier answer, so a hazard does not
 * drop off the list because the next photo was taken from too far away.
 */
export function standing(runs: CheckRun[]): Seen[] {
  const latest = new Map<string, Seen>();
  for (const run of [...runs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    for (const finding of assessed(run)) {
      const before = latest.get(finding.elementId);
      if (before && settles(before.finding) && !settles(finding)) continue;
      latest.set(finding.elementId, { run, finding });
    }
  }
  return [...latest.values()];
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Where the site stands against the drawings, from the checks given. */
export function siteStatus(project: Project, runs: CheckRun[], day: string | null, links: Links): Result<'site_status'> {
  const seen = standing(runs);
  const owner = new Map(seen.map((s) => [s.finding, s.run]));
  const runOf = (finding: Finding): CheckRun => {
    const run = owner.get(finding);
    if (!run) throw new Error('A finding in the site status has no check.');
    return run;
  };
  // The report's own sorting into safety and deviations, so the two can never disagree on what is a hazard.
  const first = seen[0];
  const facts = dayFacts(first ? [{ ...first.run, findings: seen.map((s) => s.finding) }] : []);
  const item = (finding: Finding): StatusItem => {
    const run = runOf(finding);
    return { ...findingView(run, finding, project, links), check_id: run.id, checked_at: run.createdAt };
  };
  const open = seen.filter((s) => s.finding.decision?.verdict !== 'dismissed').map((s) => s.finding);
  const deviating = open.filter((f) => isDeviation(f.status));
  const unjudged = reviewOrder(open.filter((f) => !settles(f)));
  const unreviewed = reviewOrder([...deviating, ...unjudged].filter((f) => !f.decision));
  const judged = open.filter((f) => settles(f) && runOf(f).mode !== 'standin');
  const times = runs.map((r) => r.createdAt).sort();
  const withoutModel = runs.filter((r) => r.mode === 'standin').length;
  const notChecked = Math.max(0, project.elements.length - seen.length);

  const notices: string[] = [];
  if (runs.length === 0) notices.push(day ? `This session has no check of this project on ${day}.` : 'This session has no check of this project.');
  if (withoutModel > 0) notices.push(`${plural(withoutModel, 'check')} ran on the offline stand-in: no model looked at ${withoutModel === 1 ? 'that photo' : 'those photos'}, so ${withoutModel === 1 ? 'it judges' : 'they judge'} nothing.`);
  if (runs.length > 0 && notChecked > 0) notices.push(`${notChecked} of ${plural(project.elements.length, 'element')} on the drawings ${notChecked === 1 ? 'is' : 'are'} in no check. Their state is unknown.`);

  let handoff: HandoffView | null = null;
  if (runs.length === 0) {
    handoff = { reason: 'No photo check to go on, so nothing is known about the site from here.', ask: 'Ask the site engineer, or have a check run from the web app.' };
  } else if (deviating.length > 0 || unjudged.length > 0) {
    const parts = [deviating.length > 0 ? plural(deviating.length, 'open deviation') : '', unjudged.length > 0 ? plural(unjudged.length, 'unjudged element') : ''].filter(Boolean);
    handoff = {
      reason: `${parts.join(' and ')}. A photo check cannot measure, and a flag is a prompt to look, not a finding of fact.`,
      ask: deviating.some((f) => f.severity === 'high')
        ? 'Have the site engineer confirm each open item on site today. High-severity items go to the structural engineer or the safety officer before work continues there.'
        : 'Have the site engineer confirm each open item on site before the next trade starts.',
    };
  }

  const lowest = judged.length > 0 ? Math.min(...judged.map((f) => f.confidence)) : null;
  return {
    project_id: project.id,
    project_name: project.name,
    day,
    checks: { count: runs.length, first_at: times[0] ?? null, last_at: times[times.length - 1] ?? null, without_a_model: withoutModel },
    counts: {
      elements_in_drawings: project.elements.length,
      elements_checked: seen.length,
      matching: facts.matched,
      deviating: deviating.length,
      unjudged: unjudged.length,
      dismissed_by_person: seen.length - open.length,
      not_checked: notChecked,
    },
    safety: reviewOrder(facts.safety).map(item),
    deviations: reviewOrder(facts.deviations).map(item),
    unjudged: { count: unjudged.length, capped: unjudged.length > STATUS_CAP, items: unjudged.slice(0, STATUS_CAP).map(item) },
    unreviewed: {
      count: unreviewed.length,
      capped: unreviewed.length > STATUS_CAP,
      items: unreviewed.slice(0, STATUS_CAP).map((f) => ({ element_id: f.elementId, label: f.label, status: f.status, severity: f.severity, check_id: runOf(f).id, finding_n: f.n })),
    },
    confidence: lowest,
    confidence_basis: lowest === null ? 'No element has been judged by a model, so there is no confidence to give.' : `The lowest confidence among the ${plural(judged.length, 'element')} a model judged. Each item carries its own.`,
    handoff,
    notice: notices.length > 0 ? notices.join(' ') : null,
    sources: [projectSource(project.id, links), ...[...runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(checkSource)],
  };
}

export function statusSummary(s: Result<'site_status'>): string {
  const c = s.counts;
  if (s.checks.count === 0) return s.notice ?? 'No checks.';
  const lines = [
    `${s.project_name}${s.day ? ` on ${s.day}` : ''}: ${plural(s.checks.count, 'check')} covered ${c.elements_checked} of ${plural(c.elements_in_drawings, 'element')} on the drawings.`,
    `${c.matching} ${c.matching === 1 ? 'matches' : 'match'}, ${c.deviating} ${c.deviating === 1 ? 'deviates' : 'deviate'}, ${c.unjudged} could not be judged, ${c.dismissed_by_person} dismissed by a person, ${c.not_checked} not checked.`,
  ];
  if (s.safety.length > 0) lines.push(`Open safety items: ${s.safety.map((f) => `${f.label} (${f.status_label.toLowerCase()})`).join('; ')}.`);
  if (s.deviations.length > 0) lines.push(`Open deviations: ${s.deviations.map((f) => `${f.label} (${f.status_label.toLowerCase()})`).join('; ')}.`);
  if (s.unreviewed.count > 0) lines.push(`${plural(s.unreviewed.count, 'item')} not yet reviewed by a person.`);
  if (s.checks.without_a_model > 0) lines.push(`${plural(s.checks.without_a_model, 'check')} ran without a model and ${s.checks.without_a_model === 1 ? 'judges' : 'judge'} nothing.`);
  return lines.join(' ');
}
