import type { Defect } from '../../../shared/demo';
import { type Finding, isDeviation } from '../../../shared/findings';

/** How a check did against the defects planted in the virtual site. */
export interface Score {
  /** Planted defects the check flagged. */
  caught: { defect: Defect; finding: Finding }[];
  /** Planted defects the check passed as matching the drawing. */
  missed: { defect: Defect; finding: Finding }[];
  /** Planted defects the check would not judge. */
  unsure: { defect: Defect; finding: Finding }[];
  /** Flags on elements that were built as drawn. */
  falseAlarms: Finding[];
  /** Planted defects that are in view but were not among the numbered elements. */
  notMarked: Defect[];
  /** Elements built as drawn that the check correctly passed. */
  correctPasses: number;
}

export function scoreCheck(findings: Finding[], defects: Defect[], inView: ReadonlySet<string>): Score {
  const planted = new Map(defects.map((d) => [d.elementId, d]));
  const score: Score = { caught: [], missed: [], unsure: [], falseAlarms: [], notMarked: [], correctPasses: 0 };
  const marked = new Set<string>();
  for (const finding of findings) {
    marked.add(finding.elementId);
    const defect = planted.get(finding.elementId);
    if (defect) {
      if (isDeviation(finding.status)) score.caught.push({ defect, finding });
      else if (finding.status === 'as_designed') score.missed.push({ defect, finding });
      else score.unsure.push({ defect, finding });
    } else if (isDeviation(finding.status)) {
      score.falseAlarms.push(finding);
    } else if (finding.status === 'as_designed') {
      score.correctPasses++;
    }
  }
  score.notMarked = defects.filter((d) => inView.has(d.elementId) && !marked.has(d.elementId));
  return score;
}
