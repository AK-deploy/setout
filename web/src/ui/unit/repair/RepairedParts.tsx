import { Fragment } from 'react';
import type { CheckRun } from '../../../../../shared/api';
import type { Finding } from '../../../../../shared/findings';
import { sentences, WORDS } from '../../../../../shared/words';
import { useT } from '../../../lib/i18n';
import { Said } from '../../kit';
import { secondLookWords } from '../../status-words';
import { basisConfidence, decidedBy, repairedRest, secondLookCell } from './words';

/** The rest sentence of a repaired check: what is counted as seen built, and that position and size were not checked. */
export function RepairedRest({ run }: { run: Pick<CheckRun, 'findings'> }) {
  const { w } = useT();
  return (
    <p className="rest">
      {sentences(w(repairedRest(run))).map((s, i) => (
        <Fragment key={i}>
          {i > 0 ? ' ' : null}
          <span>{s}</span>
        </Fragment>
      ))}
    </p>
  );
}

/** The word in the second-look cell of a row, for the `conf` slot of a list row; nothing when no word is due. */
export function SecondLookCell({ finding }: { finding: Pick<Finding, 'secondLook'> }) {
  const { w } = useT();
  const word = secondLookCell(finding);
  return word ? <>{w(word)}</> : null;
}

/** The confidence line of a finding, the band and "seen by eye", never the number; under it, on its own line, what the second look did. */
export function BasisConfidence({ finding }: { finding: Pick<Finding, 'status' | 'confidence' | 'secondLook'> }) {
  const { t, w } = useT();
  const looks = secondLookWords(finding);
  return (
    <>
      <p className="conf">{w(basisConfidence(finding))}</p>
      {looks ? <p className={finding.secondLook === 'unfinished' || finding.secondLook === 'unsure' ? 'conf conf--wrap' : 'conf'}>{t(looks[0], looks[1])}</p> : null}
    </>
  );
}

/** "Decided by:" and what the finding rests on. */
export function DecidedBy({ finding }: { finding: Pick<Finding, 'status' | 'secondLook'> }) {
  const { w } = useT();
  return <Said who={w(WORDS.decidedBy)}>{w(decidedBy(finding))}</Said>;
}

/**
 * What a pass says after the repair, between the name and the picture: seen built, what was not checked, and, only when
 * the check has an outline error of its own, how small a shift the outline can show.
 */
export function PassRepaired({ run, finding }: { run: Pick<CheckRun, 'view'>; finding: Pick<Finding, 'status' | 'secondLook'> }) {
  const { w } = useT();
  const cm = run.view?.outlineErrorCm;
  return (
    <>
      <p className="outcome">{w(WORDS.seenBuilt)}</p>
      <p className="run">
        {w(WORDS.passSeen)}
        {typeof cm === 'number' ? ` ${w(WORDS.passOutline, { cm: Math.round(cm) })}` : ''}
      </p>
      <DecidedBy finding={finding} />
    </>
  );
}
