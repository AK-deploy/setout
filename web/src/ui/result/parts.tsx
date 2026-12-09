import { Fragment, useState, type ReactNode } from 'react';
import { BRAND } from '../../../../shared/brand';
import type { CheckRun } from '../../../../shared/api';
import { needsPerson, type Finding } from '../../../../shared/findings';
import { isEquipmentKind, type Project } from '../../../../shared/types';
import { kindCount, WORDS, type Pair } from '../../../../shared/words';
import { api } from '../../lib/api';
import { Link } from '../../lib/router';
import { useT } from '../../lib/i18n';
import { cx, ListRow, More, Plate, QuietLine, QuietRow, rupees, seconds, TextControl } from '../kit';
import { hasDepth, KeyPlan, limitLines, PictureCaption, planGrid, planMarkOf, RunPicture, scaleOfRun, viewpointOfRun } from '../draw';
import { secondLookWords, useStatusText } from '../status-words';
import { basisConfidence, repairedLimit, secondLookCell } from '../unit/repair';
import { findingNames, sheetName, type notAssessedWhy, type ResultView } from './model';
import type { JustMade } from './just-made';
import { useTallPicture } from './room';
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
      plan={project && element ? <KeyPlan {...planGrid(project)} mark={planMarkOf(element)} grid={element.grid} size={56} plain={plain} /> : undefined}
      dataN={f.n}
    />
  );
}

/**
 * The open finding's row on the laptop, opened where it stands. Ink is on its first line only (the plate, the element,
 * where); under it, on paper, the outcome, the confidence line, what the second look did and the key plan at 128 px.
 * An element no model answered about has no confidence line.
 */
export function OpenRow(props: { finding: Finding; project?: Project; run: CheckRun; to: string }) {
  const { finding: f, project, run, to } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const { what, where } = findingNames(f, lang);
  const plain = !needsPerson(f);
  const element = project?.elements.find((e) => e.id === f.elementId);
  const looks = secondLookWords(f);
  const viewpoint = viewpointOfRun(run);
  return (
    <li>
      <Link className="row row--open" to={to} aria-current="true" data-n={f.n}>
        <span className="row-head">
          <Plate n={f.n} cannot={f.status === 'cannot_judge'} plain={plain} />
          <span className="row-what">{what}</span>
          <span className="row-where">{where}</span>
        </span>
        <span className="row-body">
          <b>{statusText(f.status)}</b>
          {f.status !== 'not_assessed' ? <span className="row-line">{w(basisConfidence(f))}</span> : null}
          {looks ? <span className="row-line">{t(looks[0], looks[1])}</span> : null}
        </span>
        <span className="row-plan">
          {project && element ? (
            <KeyPlan {...planGrid(project)} mark={planMarkOf(element)} grid={element.grid} size={128} {...(viewpoint ? { viewpoint } : {})} plain={plain} />
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** The model, the time it took and what it cost: the figures stored with this check. */
export function RunLine(props: { run: CheckRun; className?: string }) {
  const { run, className } = props;
  return <QuietLine className={className} items={[run.model, seconds(run.durationMs), rupees(run.costInr)]} />;
}

/** The control under the picture that draws the design over it: the words the reference gives it. */
const SHOW_DRAWING: Pair = { en: 'Show the drawing', hi: 'ड्रॉइंग दिखाएँ' };
const HIDE_DRAWING: Pair = { en: 'Hide the drawing', hi: 'ड्रॉइंग छिपाएँ' };

/**
 * The picture of a check with its caption band, which says what the check may and may not claim, and under the band
 * one quiet line: the model, the seconds, the rupees and the control that draws the design. On the phone (`tall`) the
 * picture takes all the room that leaves two rows of the list above the foot; `end` marks a result with no rows, where
 * the caption itself must stay above the foot. `source` is a first item of the quiet line.
 */
export function ResultFigure(props: {
  run: CheckRun;
  need: readonly number[];
  hrefFor?: (n: number) => string;
  phone?: boolean;
  tall?: boolean;
  end?: boolean;
  maxH?: number | 'css';
  design?: 'toggle' | 'on' | 'off';
  focus?: readonly number[];
  project?: Project;
  source?: ReactNode;
  children?: ReactNode;
}) {
  const { run, need, hrefFor, phone, tall, end, maxH, design, focus, project, source, children } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const [shown, setShown] = useState(false);
  const room = useTallPicture([run.id, lang, need.length, project !== undefined]);
  const sheet = sheetName(project, run.anchorId, lang);
  const alt = run.mode === 'standin' ? noModelAlt(sheet, t) : picAlt(sheet, need.length, t);
  const checked = run.mode === 'live';
  const lines = limitLines(
    {
      source: run.source,
      scale: scaleOfRun(run),
      codeDistanceM: run.view?.codeDistanceM,
      photoErrorCm: run.view?.photoErrorCm,
      checked,
      extra: checked ? [w(repairedLimit)] : [],
    },
    t,
  );
  const drawable = hasDepth(run) && run.marks.length > 0;
  const mode = design ?? 'toggle';
  const height = tall ? room : maxH;
  return (
    <figure>
      <RunPicture
        run={run}
        need={need}
        alt={alt}
        labelFor={(f) => `${f.n}, ${findingNames(f, lang).what}, ${statusText(f.status)}`}
        shown={shown}
        {...(hrefFor ? { hrefFor } : {})}
        {...(phone !== undefined ? { phone } : {})}
        {...(height !== undefined ? { maxH: height } : {})}
        {...(tall ? { minH: 250, className: 'pic--tall' } : {})}
        {...(design ? { design } : {})}
        {...(focus ? { focus } : {})}
        {...(project ? { project } : {})}
      />
      <figcaption {...(end ? { 'data-room-end': '' } : {})}>
        <PictureCaption tight sim={run.source === 'virtual'} lines={lines} />
        {checked && mode === 'toggle' ? (
          <QuietRow
            items={[...(source ? [source] : []), run.model, seconds(run.durationMs), rupees(run.costInr)]}
            {...(drawable
              ? {
                  control: (
                    <TextControl pressed={shown} onClick={() => setShown((v) => !v)}>
                      {w(shown ? HIDE_DRAWING : SHOW_DRAWING)}
                    </TextControl>
                  ),
                }
              : {})}
          />
        ) : null}
        {children}
      </figcaption>
    </figure>
  );
}

/** What was not assessed, and the way to try again, on one line. The reason stands in the list behind it. */
export function NotAssessedLine(props: { why: NonNullable<ReturnType<typeof notAssessedWhy>>; again: string }) {
  const { why, again } = props;
  const { w } = useT();
  return (
    <div className="rg-line gut">
      <p>{w(WORDS.notAssessedStop, { n: why.n })}</p>
      <TextControl to={again}>{w(WORDS.checkAgain)}</TextControl>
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

/** The list behind "39 not assessed": the reason first, then each element, one tap from its own page. */
export function NotAssessedList(props: { items: Finding[]; hrefFor: (n: number) => string; why?: NonNullable<ReturnType<typeof notAssessedWhy>> }) {
  const { items, hrefFor, why } = props;
  const { w } = useT();
  if (items.length === 0) return null;
  return (
    <More className="rg-na gut" summary={why ? w(WORDS.notAssessedWhich, { n: items.length }) : w(WORDS.notAssessed, { n: items.length })}>
      {why?.failed !== undefined && why.calls !== undefined ? <p className="q">{w(WORDS.notAssessedCalls, { f: why.failed, c: why.calls })}</p> : null}
      {why?.reasons.map((reason, i) => (
        <p key={i} className="q" lang="en">
          {reason}
        </p>
      ))}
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
