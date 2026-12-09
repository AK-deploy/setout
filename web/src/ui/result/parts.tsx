import { Fragment, useState, type ReactNode } from 'react';
import { BRAND } from '../../../../shared/brand';
import type { CheckRun } from '../../../../shared/api';
import { needsPerson, type Finding } from '../../../../shared/findings';
import { isEquipmentKind, type Project } from '../../../../shared/types';
import { kindCount, WORDS } from '../../../../shared/words';
import { api } from '../../lib/api';
import { Link } from '../../lib/router';
import { useT } from '../../lib/i18n';
import { Button, cx, ListRow, More, Plate, QuietLine, rupees, seconds } from '../kit';
import { KeyPlan, limitLines, PictureCaption, planGrid, planMarkOf, RunPicture, scaleOfRun } from '../draw';
import { useStatusText } from '../status-words';
import { repairedLimit, secondLookCell } from '../unit/repair';
import { findingNames, sheetName, type notAssessedWhy, type ResultView } from './model';
import type { JustMade } from './just-made';
import { byKindWords, decidedWords, hiddenNote, leftOutNote, noModelAlt, picAlt } from './text';
import './result.css';

/** Keeps the picture of a check on the device: the stored picture, as a file. A failed load is the caller's to show. */
async function savePhoto(run: CheckRun): Promise<void> {
  const url = await api.image(run.images.photo);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${BRAND.slug}-${run.projectId}-${run.anchorId}.jpg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Saving the picture of a check: the action, and the reason it failed when it did. Phone and laptop share it. */
export function useSavePicture(run: CheckRun): { save: () => void; failure: string | undefined } {
  const [failure, setFailure] = useState<string | undefined>();
  const save = () => {
    setFailure(undefined);
    savePhoto(run).catch((reason: unknown) => {
      if (!(reason instanceof Error)) throw reason;
      setFailure(reason.message);
    });
  };
  return { save, failure };
}

/** One row of the list of a check: the plate, what and where, the outcome, the second look or the decision, and the key plan. */
export function FindingRow(props: { finding: Finding; project?: Project; to: string; current?: boolean }) {
  const { finding: f, project, to, current } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const { what, where } = findingNames(f, lang);
  const plain = !needsPerson(f);
  const element = project?.elements.find((e) => e.id === f.elementId);

  // The right slot: the decision once there is one, else the second look's word ("agree", "disagree"), else nothing.
  let conf: string | undefined;
  if (f.decision) conf = f.decision.verdict === 'dismissed' ? w(WORDS.falseAlarm) : decidedWords(f.decision, t);
  else if (f.status !== 'not_assessed') {
    const word = secondLookCell(f);
    conf = word ? w(word) : undefined;
  }

  return (
    <ListRow
      to={to}
      current={current}
      plate={<Plate n={f.n} cannot={f.status === 'cannot_judge'} plain={plain} />}
      what={what}
      where={where}
      outcome={statusText(f.status)}
      conf={conf}
      plan={project && element ? <KeyPlan {...planGrid(project)} mark={planMarkOf(element)} grid={element.grid} size={44} plain={plain} /> : undefined}
    />
  );
}

/** The model, the time it took and what it cost: the figures stored with this check. */
export function RunLine(props: { run: CheckRun; className?: string }) {
  const { run, className } = props;
  return <QuietLine className={className} items={[run.model, seconds(run.durationMs), rupees(run.costInr)]} />;
}

/** The picture of a check with its caption band, which says what the check may and may not claim. */
export function ResultFigure(props: {
  run: CheckRun;
  need: readonly number[];
  hrefFor?: (n: number) => string;
  phone?: boolean;
  maxH?: number | 'css';
  design?: 'toggle' | 'on' | 'off';
  focus?: readonly number[];
  project?: Project;
  children?: ReactNode;
}) {
  const { run, need, hrefFor, phone, maxH, design, focus, project, children } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const sheet = sheetName(project, run.anchorId, lang);
  const alt = run.mode === 'standin' ? noModelAlt(sheet, t) : picAlt(sheet, need.length, t);
  const checked = run.mode === 'live';
  const lines = limitLines(
    { source: run.source, scale: scaleOfRun(run), codeDistanceM: run.view?.codeDistanceM, checked, extra: checked ? [w(repairedLimit)] : [] },
    t,
  );
  return (
    <figure>
      <RunPicture
        run={run}
        need={need}
        alt={alt}
        labelFor={(f) => `${f.n}, ${findingNames(f, lang).what}, ${statusText(f.status)}`}
        {...(hrefFor ? { hrefFor } : {})}
        {...(phone !== undefined ? { phone } : {})}
        {...(maxH !== undefined ? { maxH } : {})}
        {...(design ? { design } : {})}
        {...(focus ? { focus } : {})}
      />
      <figcaption>
        <PictureCaption lines={lines} />
        {children}
      </figcaption>
    </figure>
  );
}

/** What was not assessed, why, and the way to try again. */
export function NotAssessedLine(props: { why: NonNullable<ReturnType<typeof notAssessedWhy>>; again: string }) {
  const { why, again } = props;
  const { w } = useT();
  const sentence = why.failed !== undefined && why.calls !== undefined ? w(WORDS.notAssessedWhy, { n: why.n, f: why.failed, c: why.calls }) : w(WORDS.notAssessed, { n: why.n });
  return (
    <div className="rg-line gut">
      <p>{sentence}</p>
      {why.reasons.map((reason, i) => (
        <p key={i} className="q" lang="en">
          {reason}
        </p>
      ))}
      <Button kind="paper" to={again}>
        {w(WORDS.checkAgain)}
      </Button>
    </div>
  );
}

/** The findings that need a person: one list, or one list for each outcome when there are several. */
export function OutcomeGroups(props: { view: ResultView; project?: Project; hrefFor: (n: number) => string; current?: number }) {
  const { view, project, hrefFor, current } = props;
  const statusText = useStatusText();
  const rows = (items: readonly Finding[]) => (
    <ol>
      {items.map((f) => (
        <FindingRow key={f.n} finding={f} to={hrefFor(f.n)} current={current === f.n} {...(project ? { project } : {})} />
      ))}
    </ol>
  );
  if (view.groups.length <= 1) return rows(view.need);
  return (
    <>
      {view.groups.map((g) => (
        <Fragment key={g.status}>
          <h2 className="rg-group">
            {statusText(g.status)}
            <span>{g.items.length}</span>
          </h2>
          {rows(g.items)}
        </Fragment>
      ))}
    </>
  );
}

function Links(props: { items: readonly Finding[]; hrefFor: (n: number) => string }) {
  const { lang } = useT();
  return (
    <ul>
      {props.items.map((f) => {
        const { what, where } = findingNames(f, lang);
        return (
          <li key={f.n}>
            <Link to={props.hrefFor(f.n)}>
              {what}
              {where ? <span>{where}</span> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The list behind "39 not assessed": each element, one tap from its own page. */
export function NotAssessedList(props: { items: Finding[]; hrefFor: (n: number) => string }) {
  const { items, hrefFor } = props;
  const { w } = useT();
  if (items.length === 0) return null;
  return (
    <More className="rg-na gut" summary={w(WORDS.notAssessed, { n: items.length })}>
      <Links items={items} hrefFor={hrefFor} />
    </More>
  );
}

/** The list behind "The 70, by kind": each kind opens to its elements, because a pass must be reachable. */
export function SameByKind(props: { view: ResultView; hrefFor: (n: number) => string }) {
  const { view, hrefFor } = props;
  const { w, lang } = useT();
  if (view.same.length === 0) return null;
  const kinds = view.sameByKind.flatMap((g) => (isEquipmentKind(g.kind) ? [] : [{ kind: g.kind, items: g.items }]));
  return (
    <More className="gut" summary={byKindWords(view.same.length, w)}>
      {kinds.map((g) => (
        <More key={g.kind} className={cx('rg-kind', 'rg-na')} summary={kindCount(g.kind, g.items.length, lang)}>
          <Links items={g.items} hrefFor={hrefFor} />
        </More>
      ))}
    </More>
  );
}

/** What a virtual-site check left out of view, as two quiet sentences. */
export function NotJudgedNotes(props: { made?: JustMade }) {
  const { t } = useT();
  const nj = props.made?.notJudged;
  if (!nj) return null;
  return (
    <>
      {nj.hidden > 0 ? <p className="rg-note q gut">{hiddenNote(nj.hidden, t)}</p> : null}
      {nj.leftOut > 0 ? <p className="rg-note q gut">{leftOutNote(nj.leftOut, t)}</p> : null}
    </>
  );
}
