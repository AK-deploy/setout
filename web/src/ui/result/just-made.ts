import type { Score } from '../../check/score';

/** What the screen that made a check knows and the stored check does not. Kept in memory only; nothing is written to storage. */
export interface JustMade {
  score?: Score;
  notJudged?: { hidden: number; leftOut: number };
}

const made = new Map<string, JustMade>();

export function rememberJustMade(runId: string, value: JustMade): void {
  made.set(runId, value);
}

export function justMade(runId: string): JustMade | undefined {
  return made.get(runId);
}
