import type { CheckMeta, CheckRun } from '../../../shared/api';
import { api } from '../lib/api';
import { remember } from '../lib/session';
import { type Capture, toJpeg } from './capture';
import { CheckStopped } from './problem';

export type Stage = 'pictures' | 'upload' | 'done';

/** Send a captured check to the server and remember it as this browser's latest. */
export async function sendCheck(
  capture: Capture,
  about: { projectId: string; anchorId: string; source: CheckMeta['source'] },
  signal?: AbortSignal,
  onStage?: (stage: Stage) => void,
): Promise<CheckRun> {
  onStage?.('pictures');
  const [photo, design] = await Promise.all([toJpeg(capture.photo), toJpeg(capture.design)]);
  onStage?.('upload');
  const meta: CheckMeta = {
    ...about,
    width: capture.width,
    height: capture.height,
    marks: capture.marks.map((m) => ({ n: m.n, elementId: m.element.id, box: m.box, area: m.area, depth: m.depth, hull: m.hull.map(([x, y]) => [Math.min(2, Math.max(-1, x)), Math.min(2, Math.max(-1, y))] as [number, number]) })),
    ...(capture.view ? { view: capture.view } : {}),
  };
  let run: CheckRun;
  try {
    run = await api.check(meta, { photo, design }, signal);
  } catch (e) {
    // web/src/lib/api.ts reports an aborted request as 'offline', and a person who pressed Stop waiting is not offline.
    if (signal?.aborted) throw new CheckStopped();
    throw e;
  }
  remember('lastRun', { id: run.id, projectId: run.projectId });
  onStage?.('done');
  return run;
}
