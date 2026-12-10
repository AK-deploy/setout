import type { ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { sentences } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { Pictogram, Sheet, TitleBlock, cx, useWide } from '../kit';
import { EvidencePair } from '../draw/EvidencePair';
import { KeyPlan } from '../draw/KeyPlanView';
import { planGrid, planMarkOf, viewpointOfRun } from '../draw/run';
import { useStatusText } from '../status-words';
import { useEvidenceHeight } from './evidence-size';
import { findingMode, findingNames, findingPath, recordPath, type ResultView } from './model';
import { PlateStrip, stripItems } from './PlateStrip';
import { Severity } from './Severity';
import { detailsWord, findingMark, planName, seenName } from './sheet-words';
import { codeTableText, reasonText } from './text';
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
  void onRun;
  const { t, lang } = useT();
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
      {notice}
    </div>
  );

  const titleBlock = <TitleBlock back={base} title={what} sub={where} mark={f.n} markName={findingMark(f.n, t)} />;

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
