import { useEffect, useRef, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { WORDS, sentences } from '../../../../shared/words';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { Key, Notice, Pictogram, Plate, Sheet, Stamp, TitleBlock, cx, useWide } from '../kit';
import { EvidencePair } from '../draw/EvidencePair';
import { KeyPlan } from '../draw/KeyPlanView';
import { planGrid, planMarkOf, viewpointOfRun } from '../draw/run';
import { useStatusText } from '../status-words';
import { useEvidenceHeight } from './evidence-size';
import { findingKeys, type FindingKey } from './foot';
import { againPath, findingMode, findingNames, findingPath, issuePath, recordPath, type ResultView } from './model';
import { PlateStrip, plateKind, stripItems } from './PlateStrip';
import { Severity } from './Severity';
import { confirmedStamp, detailsWord, findingMark, nextWord, planName, seenName } from './sheet-words';
import { codeTableText, confirmOnSite, decisionNotSaved, draftTheIssue, reasonText } from './text';
import { useDecide } from './useDecide';
import './s4.css';

/**
 * One finding on one sheet at every width: the strip of plates, the answer on its own line, the severity mark beside the key
 * plan, the site and the drawing side by side, the reason, the standards and the row 'Details'. The title block names the
 * element, its floor and its number. The model, the confidence and the time are on the Details sheet, not here.
 */
export function FindingSheet(props: {
  run: CheckRun;
  finding: Finding;
  project?: Project;
  view: ResultView;
  base: string;
  onRun: (run: CheckRun) => void;
  notice?: ReactNode;
}) {
  const { run, finding: f, project, view, base, onRun, notice } = props;
  const { t, w, lang } = useT();
  const { failure, confirm, falseAlarm, undo } = useDecide(run, onRun);
  const stamp = useRef<HTMLDivElement>(null);
  const verdict = f.decision?.verdict;
  const seen = useRef<{ n: number; verdict: typeof verdict }>({ n: f.n, verdict });

  // When a decision appears, focus goes to its stamp; after Undo, to the main landmark.
  useEffect(() => {
    const before = seen.current;
    seen.current = { n: f.n, verdict };
    if (before.n !== f.n || before.verdict === verdict) return;
    if (verdict) stamp.current?.focus();
    else document.getElementById('main')?.focus();
  }, [f.n, verdict]);

  if (failure !== undefined && !(failure instanceof ApiFailure)) throw failure;

  const statusText = useStatusText();
  const { what, where } = findingNames(f, lang);
  const pass = findingMode(f) === 'pass';
  const cannot = f.status === 'cannot_judge';
  const element = project?.elements.find((e) => e.id === f.elementId);
  const wide = useWide();
  const pair = useEvidenceHeight(wide);
  const hasPicture = run.marks.some((m) => m.n === f.n);
  const viewpoint = viewpointOfRun(run);

  const table = f.why !== '' ? codeTableText(cannot ? (sentences(f.why)[0] ?? f.why) : f.why, lang) : undefined;
  const why = table ?? reasonText(f, lang);
  const refs = f.reference
    .split('; ')
    .filter((x) => x.length > 0)
    .map((x) => x.replace(/\s*\(.*\)$/, ''))
    .join(', ');

  const head = (
    <>
      {view.need.length > 0 ? (
        <PlateStrip
          items={stripItems(view.need, lang, statusText)}
          to={(n) => findingPath(base, n)}
          {...(view.need.some((g) => g.n === f.n) ? { current: f.n } : {})}
        />
      ) : null}
      <div className="f-hd">
        <div className="f-hw">
          <h1 className="t-answer f-h">{statusText(f.status)}</h1>
        </div>
        {f.decision ? (
          <div className="f-stamp" tabIndex={-1} ref={stamp} data-decided={f.decision.verdict}>
            <Stamp>{f.decision.verdict === 'confirmed' ? confirmedStamp(t) : w(WORDS.falseAlarm)}</Stamp>
          </div>
        ) : null}
      </div>
      <div className="f-top" data-outcome={f.status}>
        <div className="f-ans">
          {pass ? (
            <span className="seen" role="img" aria-label={seenName(t)}>
              <Pictogram name="eye" />
            </span>
          ) : f.severity !== 'none' ? (
            <Severity level={f.severity} />
          ) : null}
        </div>
        {project && element ? (
          <KeyPlan
            {...planGrid(project)}
            mark={planMarkOf(element)}
            grid={element.grid}
            size={148}
            label={planName(what, viewpoint ? run.anchorId : undefined, t)}
            {...(viewpoint ? { viewpoint } : {})}
          />
        ) : null}
      </div>
    </>
  );

  const field = (
    <div className="evs-host" ref={pair.ref}>
      {hasPicture && project ? (
        <EvidencePair run={run} n={f.n} what={what} project={project} height={pair.height} {...(f.decision ? {} : { animate: true })} />
      ) : null}
    </div>
  );

  const panel = (
    <div className="f-why">
      {why ? (
        <p className="why" {...(why.lang ? { lang: why.lang } : {})}>
          {why.text}
        </p>
      ) : null}
      {refs ? <p className="ref fig">{refs}</p> : null}
      <Link className="recrow" to={recordPath(base, f.n)}>
        <Pictogram name="doc" />
        <span className="t-label">{detailsWord(t)}</span>
      </Link>
      {f.decision?.verdict === 'confirmed' ? (
        <Link className="recrow" to={issuePath(base, f.n)}>
          <Pictogram name="next" />
          <span className="t-label">{draftTheIssue(t)}</span>
        </Link>
      ) : null}
      {failure instanceof ApiFailure ? (
        <Notice alert>
          {decisionNotSaved(t)}
          {failure.status > 0 ? <span lang="en"> {failure.message}</span> : null}
        </Notice>
      ) : null}
      {notice}
    </div>
  );

  const keys = findingKeys(f, view);
  const alone = keys.other === undefined;
  const key = (k: FindingKey, role: 'main' | 'other'): ReactNode => {
    const ink = role === 'main' ? ({ kind: 'ink' } as const) : {};
    switch (k.kind) {
      case 'confirm':
        return (
          <Key {...ink} onClick={() => confirm(f.n)}>
            {w(WORDS.confirm)}
          </Key>
        );
      case 'falseAlarm':
        return <Key onClick={() => falseAlarm(f.n)}>{w(WORDS.falseAlarm)}</Key>;
      case 'confirmOnSite':
        return (
          <Key {...ink} onClick={() => confirm(f.n)}>
            {confirmOnSite(t)}
          </Key>
        );
      case 'again':
        return (
          <Key {...ink} to={againPath(run)} {...(alone ? { pictogram: run.source === 'virtual' ? ('station' as const) : ('camera' as const) } : {})}>
            {w(WORDS.checkAgain)}
          </Key>
        );
      case 'undo':
        return (
          <Key onClick={() => undo(f.n)} {...(alone ? { pictogram: 'undo' as const } : {})}>
            {w(WORDS.undo)}
          </Key>
        );
      case 'next':
        return (
          <Key {...ink} to={findingPath(base, k.n)} after={<Plate n={k.n} kind={plateKind(view.need.find((g) => g.n === k.n)!)} />}>
            {nextWord(t)}
          </Key>
        );
    }
  };
  // A pass has neither key: the title block gets no children, so no action row is drawn.
  const acts =
    keys.other || keys.main ? (
      <>
        {keys.other ? key(keys.other, 'other') : null}
        {keys.main ? key(keys.main, 'main') : null}
      </>
    ) : undefined;

  const titleBlock = (
    <TitleBlock back={base} title={what} sub={where} mark={f.n} markName={findingMark(f.n, t)}>
      {acts}
    </TitleBlock>
  );

  return (
    <Sheet
      className={cx('s4', f.decision && 'is-done')}
      title={`${statusText(f.status)}, ${what}`}
      head={head}
      field={field}
      panel={panel}
      foot={titleBlock}
    />
  );
}
