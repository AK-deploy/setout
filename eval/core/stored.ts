// Files a check that the server stored as a result file, scored by the same function as a live run
// (eval/core/structure.ts). The file is marked as a stored record, so it never fills a cell of the table.
// Pure code: no `node:` import.
import type { CheckRun } from '../../shared/api.js';
import { DEMO_PROJECT_ID } from '../../shared/demo.js';
import { VIEW_IDS, halfOf, type ViewId } from './case.js';
import type { BuildStamp, ResultFile, StructureRow } from './result.js';
import { scoreStructureView } from './structure.js';

function isViewId(id: string): id is ViewId {
  return (VIEW_IDS as readonly string[]).includes(id);
}

/** Throws an Error with one sentence when the check is not a measured run of an open view of the sample job. */
export function resultFromStoredCheck(run: CheckRun, stamp: BuildStamp): ResultFile {
  if (run.projectId !== DEMO_PROJECT_ID) throw new Error('This check is of another project.');
  if (!isViewId(run.anchorId)) throw new Error('This check is not of one of the four views.');
  if (run.mode !== 'live') throw new Error('This check was answered with no model. It is not a measured run.');
  const id = `S1-${run.anchorId}`;
  if (halfOf(id) === 'sealed') throw new Error(`${id} is sealed. A stored check of a sealed view is not filed.`);

  const score = scoreStructureView(run.findings);
  const row: StructureRow = {
    id,
    at: run.createdAt,
    // The server's own time for the check: a stored check has no wall clock of a request.
    seconds: Math.round(run.durationMs / 100) / 10,
    kind: 'structure',
    view: run.anchorId,
    runId: run.id,
    model: run.model,
    calls: run.usage.calls,
    costInr: run.costInr,
    serverMs: run.durationMs,
    elements: run.findings.length,
    sound: score.sound,
    planted: score.planted,
    falseAlarms: score.falseAlarms,
    plantedNotInCheck: score.plantedNotInCheck,
    warnings: run.warnings.length,
  };
  return {
    format: 1,
    origin: 'stored_check',
    build: stamp,
    set: 'S1',
    half: 'open',
    label: `record-${run.createdAt.slice(0, 10)}`,
    casesSha256: '',
    planned: [id],
    excluded: [],
    canAsk: true,
    sessions: [],
    cases: [row],
  };
}
