import { randomUUID } from 'node:crypto';
import type { CheckMeta, CheckRun, ModelFailureCount, Usage } from '../shared/api.js';
import type { Finding, SecondLook } from '../shared/findings.js';
import { FINDING_BASIS, type Judgement, type MarkedElement, readJudgements, toFinding } from '../shared/repair.js';
import type { Project } from '../shared/types.js';
import { type LookItem, NO_USAGE, type Provider, addUsage, failureOf } from './ai/provider.js';
import { toInr } from './ai/prices.js';
import type { Config } from './config.js';
import { type Picture, strip } from './images.js';
import { type SecondResult, type View, cropRegion, mergeLooks, planSecondLooks } from './verify.js';

export class CheckError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

/** Match each mark to an element of the project. Unknown or repeated references are refused. */
export function matchMarks(project: Project, meta: CheckMeta): MarkedElement[] {
  const byId = new Map(project.elements.map((e) => [e.id, e]));
  const seenN = new Set<number>();
  const seenEl = new Set<string>();
  return meta.marks.map((mark) => {
    const element = byId.get(mark.elementId);
    if (!element) throw new CheckError('unknown_element', `Mark ${mark.n} names an element that is not in this project.`);
    if (seenN.has(mark.n) || seenEl.has(mark.elementId)) throw new CheckError('duplicate_mark', 'Each mark and each element may appear once.');
    if (mark.box[2] <= mark.box[0] || mark.box[3] <= mark.box[1]) throw new CheckError('bad_box', `Mark ${mark.n} has an empty box.`);
    if (mark.hull.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) throw new CheckError('bad_box', `Mark ${mark.n} has a broken outline.`);
    seenN.add(mark.n);
    seenEl.add(mark.elementId);
    return { mark, element };
  });
}

export function costUsd(usage: Usage, config: Pick<Config, 'priceInPerM' | 'priceOutPerM'>): number {
  return (usage.inputTokens * config.priceInPerM + usage.outputTokens * config.priceOutPerM) / 1_000_000;
}

export interface Pictures {
  photo: Picture;
  design: Picture;
}

interface Deps {
  provider: Provider;
  config: Config;
  now?: () => Date;
}

function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Run one as-built check: a close look at every element, a wider second look at anything flagged, repairs, severity. */
export async function runCheck(deps: Deps, project: Project, meta: CheckMeta, pictures: Pictures): Promise<CheckRun> {
  const { provider, config } = deps;
  const started = Date.now();
  const marked = matchMarks(project, meta);
  const warnings: string[] = [];
  const id = randomUUID().replace(/-/g, '').slice(0, 20);
  const record = (): Omit<CheckRun, 'durationMs' | 'usage' | 'costUsd' | 'costInr' | 'findings' | 'warnings' | 'model'> => ({
    id,
    createdAt: (deps.now?.() ?? new Date()).toISOString(),
    projectId: project.id,
    projectName: project.name,
    anchorId: meta.anchorId,
    source: meta.source,
    mode: provider.mode,
    appVersion: config.appVersion,
    width: pictures.photo.width,
    height: pictures.photo.height,
    marks: meta.marks,
    hashes: { photo: pictures.photo.sha256, design: pictures.design.sha256 },
    images: { photo: `/api/checks/${id}/image/photo`, design: `/api/checks/${id}/image/design` },
    ...(meta.view ? { view: meta.view } : {}),
  });

  // No model connected: nothing is asked and nothing is judged. The record keeps the two pictures and holds no findings.
  if (provider.mode !== 'live') {
    return { ...record(), model: provider.model, durationMs: Date.now() - started, usage: NO_USAGE, costUsd: 0, costInr: 0, findings: [], warnings: [] };
  }

  const budget = AbortSignal.timeout(config.checkBudgetMs);
  const failures = new Map<string, ModelFailureCount>();
  const noteFailure = (reason: unknown, elements: number) => {
    const failure = failureOf(reason);
    if (!failure) return;
    const known = failures.get(failure.outcome);
    if (known) {
      known.calls++;
      known.elements += elements;
    } else failures.set(failure.outcome, { ...failure, calls: 1, elements });
  };
  let usage: Usage = NO_USAGE;
  let model = provider.model;

  const itemFor = async (target: MarkedElement, view: View): Promise<LookItem> => ({
    target,
    strip: await strip(pictures.photo, pictures.design, cropRegion(target.mark.box, view), target.mark.hull),
  });

  // First look: every element on a close-up of its own patch, a few elements to a call.
  const judgements = new Map<number, Judgement>();
  const firstGroups = chunks(marked, config.lookBatch);
  const firstLooks = await Promise.allSettled(
    firstGroups.map(async (group) => {
      const reply = await provider.look(await Promise.all(group.map((t) => itemFor(t, 'close'))), budget, 'first_look');
      return { reply, group };
    }),
  );
  let failedCalls = 0;
  let lastError: unknown;
  let onlyBudgetOrTime = true;
  firstLooks.forEach((result, i) => {
    if (result.status === 'rejected') {
      failedCalls++;
      lastError = result.reason;
      const failure = failureOf(result.reason);
      if (!failure || (failure.outcome !== 'budget_reached' && failure.outcome !== 'timeout')) onlyBudgetOrTime = false;
      noteFailure(result.reason, firstGroups[i]?.length ?? 0);
      return;
    }
    const { reply, group } = result.value;
    usage = addUsage(usage, reply.usage);
    model = reply.model;
    for (const [n, j] of readJudgements(reply.raw, new Set(group.map((m) => m.mark.n)), warnings)) judgements.set(n, j);
  });
  // Nothing came back at all. Out of budget or out of time, every element is "Not assessed" and says why;
  // any other reason is a failed check, not a check with no findings.
  if (failedCalls === firstLooks.length && !onlyBudgetOrTime) throw lastError instanceof Error ? lastError : new Error('The model call failed.');
  if (failedCalls > 0) warnings.push(`The model did not answer ${failedCalls} of ${firstLooks.length} calls; the elements in ${failedCalls === 1 ? 'it' : 'them'} are shown as “Not assessed”.`);

  // Second look: anything flagged or unjudged, on a wider view of the same place.
  const looks = new Map<number, SecondLook>();
  if (config.secondLook && judgements.size > 0) {
    const targets = planSecondLooks(marked, judgements);
    const answers = new Map<number, Judgement>();
    await Promise.all(
      chunks(targets, config.secondLookBatch).map(async (group) => {
        try {
          const reply = await provider.look(await Promise.all(group.map((t) => itemFor(t, 'wide'))), budget, 'second_look');
          usage = addUsage(usage, reply.usage);
          const scratch: string[] = [];
          for (const [n, j] of readJudgements(reply.raw, new Set(group.map((t) => t.mark.n)), scratch)) answers.set(n, j);
        } catch (err) {
          // A second look that fails leaves its elements without an answer; the merge treats that as "failed".
          noteFailure(err, group.length);
        }
      }),
    );
    const results: SecondResult[] = targets.map((t) => answers.get(t.mark.n) ?? 'failed');
    let failed = 0;
    targets.forEach((target, i) => {
      const n = target.mark.n;
      const first = judgements.get(n);
      const second = results[i];
      if (!first || second === undefined) return;
      if (second === 'failed') failed++;
      const merged = mergeLooks(first, second);
      judgements.set(n, merged.judgement);
      looks.set(n, merged.secondLook);
    });
    if (failed > 0) warnings.push(`${failed} second look${failed === 1 ? '' : 's'} did not finish; any flag that depended on ${failed === 1 ? 'it' : 'them'} is shown as “Cannot judge”.`);
  }

  const findings: Finding[] = marked.map((me) => {
    const finding = toFinding(me, judgements.get(me.mark.n), looks.get(me.mark.n) ?? 'none');
    // An element no model answered about was not seen by eye: it carries no basis.
    return finding.status === 'not_assessed' ? finding : { ...finding, basis: FINDING_BASIS };
  });
  const unanswered = findings.filter((f) => f.status === 'not_assessed').length;
  if (unanswered > 0) warnings.push(`${unanswered} element${unanswered === 1 ? ' was' : 's were'} not answered and ${unanswered === 1 ? 'is' : 'are'} shown as “not assessed”.`);

  const usd = usage.costUsd ?? costUsd(usage, config);
  const modelFailures = [...failures.values()];
  return {
    ...record(),
    model,
    durationMs: Date.now() - started,
    usage,
    costUsd: Math.round(usd * 100000) / 100000,
    costInr: toInr(usd, config.usdInr),
    findings,
    warnings,
    ...(modelFailures.length > 0 ? { modelFailures } : {}),
    firstLooks: { calls: firstLooks.length, failed: failedCalls },
  };
}
