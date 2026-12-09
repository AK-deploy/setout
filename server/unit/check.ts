import { randomUUID } from 'node:crypto';
import type { Usage } from '../../shared/api.js';
import type { Decision } from '../../shared/findings.js';
import type { FrameSpec } from '../../shared/frame.js';
import type { AimAt } from '../../shared/place/place.js';
import type { BuyerRecords } from '../../shared/records.js';
import { decideUnit } from '../../shared/unit/compare.js';
import { proposalsFor, withdrawals } from '../../shared/unit/proposals.js';
import type { PlatePart, Proposal, ProposalKind, Pt, UnitCheck } from '../../shared/unit/types.js';
import { ModelCallError, NO_USAGE, type Provider, failureOf } from '../ai/provider.js';
import { toInr } from '../ai/prices.js';
import type { Config } from '../config.js';
import { ImageError } from '../images.js';
import type { Refusal, RefusalReason } from '../photo/locate.js';
import { refuse } from '../photo/locate.js';
import { placeFromPhoto } from '../photo/place.js';
import { jobRecords, loadProject } from '../projects.js';
import type { Store } from '../store.js';
import { readPlateFromStill } from './read.js';
import { sceneOf } from './scene.js';
import { type Still, cropPlate, prepareStill } from './still.js';

/**
 * The longest the plate part may take. An MCP client waits 60 s; the upload, the place and the
 * answer take the rest of that. Chosen, not measured.
 */
export const PLATE_BUDGET_MS = 25_000;

/** A record that has said 'reading' for longer than this is no longer being read (used by whoever hands the record out). */
export const STALE_READING_MS = 35_000;

export interface UnitDeps {
  store: Store;
  provider: Provider;
  config: Config;
  now?: () => Date;
  log?: (message: string, err: unknown) => void;
}

export interface UnitInput {
  session: string;
  projectId: string;
  photo: Buffer;
  anchorId?: string;
  /** The aim point as fractions of the upright picture, x then y. The centre when left out. */
  aim?: Pt;
  /** 'unit' when left out. */
  aimAt?: AimAt;
  horizontalFovDeg?: number;
  records?: BuyerRecords;
  carry?: string;
  /** Called once, only when a model call is about to be made. A refusal it throws leaves nothing stored. */
  spend?: () => Promise<void>;
  /**
   * Called once, only when the record is about to be stored without asking a model: a pad was asked about, or no
   * model is connected. A refusal it throws leaves nothing stored. Exactly one of `spend` and `keep` is called for a
   * check that is stored; neither for a photo that is refused.
   */
  keep?: () => Promise<void>;
}

/** The refusals of the place, and the one this check adds: the project carries no records and none were sent. */
export type UnitRefusal = Omit<Refusal, 'reason'> & { reason: RefusalReason | 'no_records' };

export type UnitStarted = { ok: true; check: UnitCheck; done: Promise<UnitCheck> } | UnitRefusal;

const NO_RECORDS = 'This project has no records. Send the order lines, submittals, deliveries and schedule activities as records.';
const SERVER_ERROR = 'Something went wrong on our side. Try again.';

/** The building's bays, from its grid lines, for the room a planned pad stands in. */
function baysOf(gridX: number[], gridZ: number[]): Pick<FrameSpec, 'baysX' | 'baysZ'> {
  const step = (grid: number[]): number[] => grid.slice(1).map((v, i) => v - (grid[i] as number));
  return { baysX: step(gridX), baysZ: step(gridZ) };
}

/**
 * One unit check. The place is stated first, from the photograph alone, and the record is stored
 * and returned at once. The plate part is finished afterwards, under PLATE_BUDGET_MS: read,
 * cannot read, or not assessed with the typed reason the provider gave. `done` resolves with the
 * finished record; a failure of the model is the plate part's status, never an error.
 */
export async function startUnitCheck(deps: UnitDeps, input: UnitInput): Promise<UnitStarted> {
  const { store, provider, config } = deps;
  const startedAt = Date.now();
  const aim: Pt = input.aim ?? [0.5, 0.5];
  const aimAt: AimAt = input.aimAt ?? 'unit';

  const placed = await placeFromPhoto(
    { store, ...(deps.now ? { now: deps.now } : {}) },
    {
      projectId: input.projectId,
      photo: input.photo,
      aim,
      aimAt,
      session: input.session,
      ...(input.anchorId !== undefined ? { anchorId: input.anchorId } : {}),
      ...(input.horizontalFovDeg !== undefined ? { horizontalFovDeg: input.horizontalFovDeg } : {}),
      ...(input.records ? { records: input.records } : {}),
      ...(input.carry !== undefined ? { carry: input.carry } : {}),
    },
  );
  if (!placed.ok) return placed;
  const { answer } = placed;

  const project = await loadProject(store, input.projectId);
  if (!project) return refuse('no_project', 'No project with this id. The link may be mistyped.');
  const equipment = project.equipment;
  if (!equipment) return refuse('no_floor_sheet_in_project', 'This project has no floor sheet, so nothing can be placed by position.');
  const records = input.records ?? jobRecords(project.id);
  if (!records) return { ok: false, reason: 'no_records', message: NO_RECORDS };

  let still: Still;
  try {
    still = await prepareStill(input.photo);
  } catch (err) {
    if (err instanceof ImageError) return refuse('bad_photo', err.message);
    throw err;
  }

  const id = randomUUID().replace(/-/g, '').slice(0, 20);
  const createdAt = (deps.now?.() ?? new Date()).toISOString();

  let scene: UnitCheck['scene'];
  if (placed.located) {
    const level = answer.place.level ?? placed.located.anchor.floor?.level;
    if (level === undefined) throw new Error(`The sheet ${placed.located.anchor.id} is not a floor sheet, so it has no level to draw.`);
    scene = sceneOf(project, level, placed.located.camera, answer.place.status === 'placed' ? answer.place.pad?.id : undefined);
  }

  const check: UnitCheck = {
    id,
    createdAt,
    projectId: answer.projectId,
    projectName: answer.projectName,
    sample: answer.sample,
    aim,
    aimAt,
    ...(input.anchorId !== undefined ? { anchorId: input.anchorId } : {}),
    outcome: null,
    place: answer.place,
    ...(answer.planned ? { planned: answer.planned } : {}),
    ...(answer.pose ? { pose: answer.pose } : {}),
    ...(answer.carry ? { carry: answer.carry } : {}),
    plate: { status: 'reading' },
    candidates: [],
    compared: [],
    nearest: [],
    proposals: [],
    withdrew: [],
    ...(scene ? { scene } : {}),
    recordsFrom: input.records ? 'inline' : 'sample_job',
    mode: provider.mode,
    model: provider.model,
    usage: NO_USAGE,
    durationMs: Date.now() - startedAt,
    appVersion: config.appVersion,
    width: still.width,
    height: still.height,
    hashes: { photo: still.sha256 },
    images: { photo: `/api/unit-checks/${id}/image/photo` },
  };

  // No plate part is asked for, or there is no model to ask: stored as it is, nothing left to wait for.
  if (aimAt === 'pad' || provider.mode !== 'live') {
    const stored: UnitCheck = {
      ...check,
      plate: aimAt === 'pad' ? { status: 'not_asked' } : { status: 'not_assessed', reason: 'no_model' },
      durationMs: Date.now() - startedAt,
    };
    await input.keep?.();
    await store.saveUnitCheck(input.session, stored, { photo: still.jpeg });
    return { ok: true, check: stored, done: Promise.resolve(stored) };
  }

  await input.spend?.();
  await store.saveUnitCheck(input.session, check, { photo: still.jpeg });

  const spec = baysOf(project.gridX, project.gridZ);

  const finishPlate = async (): Promise<UnitCheck> => {
    let plate: PlatePart;
    let model = provider.model;
    let usage: Usage = NO_USAGE;
    try {
      const read = await readPlateFromStill(provider, still, aim, AbortSignal.timeout(PLATE_BUDGET_MS));
      plate = read.plate;
      model = read.model;
      usage = read.usage;
    } catch (err) {
      const failure = failureOf(err);
      if (failure && err instanceof ModelCallError) {
        plate = { status: 'not_assessed', reason: failure.outcome, failure };
        if (err.detail.usage) usage = err.detail.usage;
      } else {
        deps.log?.(`unit check ${id}: the plate read failed`, err);
        plate = { status: 'not_assessed', reason: 'server_error', failure: { outcome: 'invalid', message: SERVER_ERROR } };
      }
    }
    return finish(plate, model, usage);
  };

  const finish = async (plate: PlatePart, model: string, usage: Usage): Promise<UnitCheck> => {
    const decided = decideUnit({ place: check.place, plate, planned: check.planned, records, equipment, spec });
    const finished: UnitCheck = {
      ...check,
      plate: decided.compared.length > 0 ? { ...plate, basis: 'text_matched_exactly' } : plate,
      model,
      usage,
      outcome: decided.outcome,
      candidates: decided.candidates,
      compared: decided.compared,
      nearest: decided.nearest,
      images: { ...check.images },
      durationMs: Date.now() - startedAt,
    };
    if (decided.why !== undefined) finished.why = decided.why;
    if (decided.unit !== undefined) finished.unit = decided.unit;
    if (decided.unitRecords !== undefined) finished.unitRecords = decided.unitRecords;
    if (decided.submittalApproved !== undefined) finished.submittalApproved = decided.submittalApproved;
    if (usage.costUsd !== undefined) {
      finished.costUsd = usage.costUsd;
      finished.costInr = toInr(usage.costUsd, config.usdInr);
    }
    let crop: Buffer | undefined;
    if (plate.box) {
      crop = await cropPlate(still, plate.box);
      finished.images.plate = `/api/unit-checks/${id}/image/plate`;
    }
    // The proposals of this answer, each a draft; and the earlier proposals this photograph withdraws.
    const earlier = (await store.listUnitChecks(input.session)).filter((e) => e.projectId === finished.projectId && e.id !== id && e.createdAt < createdAt);
    finished.proposals = proposalsFor(finished, records, equipment, earlier);
    finished.withdrew = withdrawals(finished, earlier);
    await store.updateUnitCheck(input.session, id, () => finished, crop ? { plate: crop } : undefined);
    for (const w of finished.withdrew) {
      await store.updateUnitCheck(input.session, w.check, (c) => ({
        ...c,
        proposals: c.proposals.map((p) =>
          p.kind === 'drop_off_not_free' && p.sameAs === undefined && p.withdrawn === undefined && p.pad === w.pad ? { ...p, withdrawn: { at: w.at, by: id } } : p,
        ),
      }));
    }
    return finished;
  };

  const done = finishPlate();
  // A caller that does not wait must not take the process down; one that waits still sees the failure.
  done.catch((err) => deps.log?.(`unit check ${id}: the record could not be finished`, err));
  return { ok: true, check, done };
}

/**
 * A record as it may be handed out. One whose plate part still says 'reading' more than
 * STALE_READING_MS after it was made is no longer being read (the server was restarted in the
 * middle): it is finished as not assessed, with the reason 'timeout', and stored so. Any other
 * record is returned as it is. Undefined when the check is gone.
 */
export async function settled(deps: Pick<UnitDeps, 'store' | 'now'>, session: string, check: UnitCheck): Promise<UnitCheck | undefined> {
  if (check.plate.status !== 'reading') return check;
  const age = (deps.now?.() ?? new Date()).getTime() - new Date(check.createdAt).getTime();
  if (age <= STALE_READING_MS) return check;
  // Changed under the store's own writer: a read that finished a moment ago is not overwritten.
  return deps.store.updateUnitCheck(session, check.id, (c) =>
    c.plate.status === 'reading'
      ? { ...c, plate: { status: 'not_assessed', reason: 'timeout', failure: { outcome: 'timeout', message: 'The model did not answer in time.', seconds: PLATE_BUDGET_MS / 1000 } } }
      : c,
  );
}

/** The proposal a person means: 'answer' is the first that is not "drop-off not free". */
function proposalAbout(check: UnitCheck, about: ProposalKind | 'answer'): Proposal | undefined {
  return check.proposals.find((p) => (about === 'answer' ? p.kind !== 'drop_off_not_free' : p.kind === about));
}

/** The same proposal with a person's decision set (with the server's time) or cleared. */
function decided(p: Proposal, verdict: Decision['verdict'] | 'undo', at: string): Proposal {
  const { decision: _old, ...rest } = p;
  return verdict === 'undo' ? rest : { ...rest, decision: { verdict, at } };
}

/**
 * Records a person's decision on one proposal of a check: confirmed or dismissed, with the
 * server's time, or undone. A "drop-off not free" that only points at an earlier check's
 * (`sameAs`) is decided on that check's proposal and on this one, so both records say the same.
 * Undefined when the check or the proposal does not exist, or the proposal was withdrawn: a
 * withdrawn proposal takes no decision. Returns the record of `id`.
 */
export async function decideProposal(
  deps: Pick<UnitDeps, 'store' | 'now'>,
  session: string,
  id: string,
  about: ProposalKind | 'answer',
  verdict: Decision['verdict'] | 'undo',
): Promise<UnitCheck | undefined> {
  const { store } = deps;
  const check = await store.getUnitCheck(session, id);
  if (!check) return undefined;
  const proposal = proposalAbout(check, about);
  if (!proposal || proposal.withdrawn) return undefined;
  const at = (deps.now?.() ?? new Date()).toISOString();

  if (proposal.sameAs !== undefined) {
    const origin = await store.getUnitCheck(session, proposal.sameAs);
    const held = origin?.proposals.find((p) => p.kind === 'drop_off_not_free' && p.sameAs === undefined);
    if (!origin || !held || held.withdrawn) return undefined;
    await store.updateUnitCheck(session, origin.id, (c) => ({
      ...c,
      proposals: c.proposals.map((p) => (p.kind === 'drop_off_not_free' && p.sameAs === undefined ? decided(p, verdict, at) : p)),
    }));
  }
  return store.updateUnitCheck(session, id, (c) => ({ ...c, proposals: c.proposals.map((p) => (p.kind === proposal.kind ? decided(p, verdict, at) : p)) }));
}
