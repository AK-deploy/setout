import { useState, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { jobWords } from '../start/jobs';
import { withQuery } from '../../lib/router';
import { Cut, Key, Notice, Plate, Sheet, TitleBlock, cx, useWide } from '../kit';
import { RunPicture } from '../draw/RunPicture';
import { storeyGroups } from '../draw/run';
import { useStatusText } from '../status-words';
import { againPath, findingNames, findingPath, mainStep, notAssessedWhy, reportPath, resultOf, sheetName } from './model';
import type { JustMade } from './just-made';
import { plateKind } from './PlateStrip';
import { Count, DetailsRow, FindingList, NotAssessedRow, SeenRow } from './ResultParts';
import { useSavePicture } from './save-picture';
import { needParts, nextWord, pictureLabel, plateName, startWith, viewMark } from './sheet-words';
import { checkAnother, dayReport, noModelAlt, picAlt, savePicture } from './text';
import './s3.css';

/**
 * The result of one check on one sheet at every width: the picture edge to edge with a ring and a plate for each finding that
 * needs a person, the switch between the site and the drawing hung under its edge, the count, the list worst first, and a title
 * block with one inked key. The model, the seconds and the scorecard are on the Details sheet, not here (`made` is taken for the
 * callers' sake and not read).
 */
export function ResultSheet(props: { run: CheckRun; project?: Project; base: string; made?: JustMade; notice?: ReactNode }) {
  const { run, project, base, notice } = props;
  const { t, w, lang } = useT();
  const job = jobWords({ id: project?.id ?? run.projectId, name: project?.name ?? run.projectName, place: project?.place ?? '' }, lang);
  const statusText = useStatusText();
  const view = resultOf(run);
  const noModel = view.state === 'no_model';
  const step = mainStep(view);
  const hrefFor = (n: number) => findingPath(base, n);
  const sheet = sheetName(project, run.anchorId, lang);
  const why = notAssessedWhy(run);
  const need = view.need.map((f) => f.n);
  const wide = useWide();
  const [shown, setShown] = useState<'site' | 'drawing'>('site');
  const { save, failure: saveFailure } = useSavePicture(run);
  const switchable = !noModel && storeyGroups(run, project, need).ok;
  const headline = noModel ? w(WORDS.noModelHead) : needParts(view.counts.needPerson, view.counts.total, t).name;
  const detailsTo = withQuery(base, { view: 'record' });

  const head = (
    <div className="r-top">
      <div className="r-pic">
        <RunPicture
          run={run}
          need={need}
          hrefFor={hrefFor}
          labelFor={(f) => {
            const names = findingNames(f, lang);
            return plateName(f.n, names.what, names.where, statusText(f.status), lang);
          }}
          alt={noModel ? noModelAlt(sheet, t) : picAlt(sheet, need.length, t)}
          phone={!wide}
          maxH="css"
          design={noModel ? 'on' : 'toggle'}
          shown={shown === 'drawing'}
          animate
          {...(project ? { project } : {})}
        />
      </div>
      {switchable ? (
        <Cut
          className="sd"
          label={pictureLabel(t)}
          options={[
            { value: 'site', label: w(run.source === 'virtual' ? WORDS.simSite : WORDS.site) },
            { value: 'drawing', label: w(WORDS.drawing) },
          ]}
          value={shown}
          onChange={setShown}
        />
      ) : null}
    </div>
  );

  const rest = (
    <>
      {saveFailure ? (
        <Notice alert className="r-note">
          {saveFailure}
        </Notice>
      ) : null}
      {notice}
    </>
  );

  const field = noModel ? (
    <>
      <section className="state r-state" role="status">
        <h1 className="state-what">{w(WORDS.noModelHead)}</h1>
        <p>{w(WORDS.noModelRest)}</p>
      </section>
      <DetailsRow to={detailsTo} />
      {rest}
    </>
  ) : (
    <>
      <div className="r-head">
        <Count n={view.counts.needPerson} total={view.counts.total} />
        <NotAssessedRow items={view.notAssessed} again={againPath(run)} hrefFor={hrefFor} {...(why ? { why } : {})} />
        <SeenRow view={view} hrefFor={hrefFor} />
      </div>
      <FindingList view={view} hrefFor={hrefFor} {...(project ? { project } : {})} />
      <DetailsRow to={detailsTo} />
      {rest}
    </>
  );

  let key: ReactNode;
  if (step.kind === 'start') {
    key = (
      <Key kind="ink" to={hrefFor(step.n)} after={<Plate n={step.n} kind={plateKind(view.need[0]!)} />}>
        {startWith(t)}
      </Key>
    );
  } else if (step.kind === 'next') {
    const n = step.n;
    key = (
      <Key kind="ink" to={hrefFor(n)} after={<Plate n={n} kind={plateKind(view.need.find((f) => f.n === n)!)} />}>
        {nextWord(t)}
      </Key>
    );
  } else if (step.kind === 'report') {
    key = (
      <Key kind="ink" pictogram="record" to={reportPath(run.projectId)}>
        {dayReport(t)}
      </Key>
    );
  } else if (step.kind === 'another') {
    key = (
      <Key kind="ink" pictogram={run.source === 'virtual' ? 'station' : 'camera'} to={againPath(run)}>
        {checkAnother(t)}
      </Key>
    );
  } else {
    key = (
      <Key kind="ink" pictogram="camera" onClick={save}>
        {savePicture(t)}
      </Key>
    );
  }

  const titleBlock = (
    <TitleBlock
      back={againPath(run)}
      title={job.name}
      {...(job.place ? { sub: job.place } : {})}
      mark={run.anchorId}
      markName={viewMark(run.anchorId, t)}
    >
      {key}
    </TitleBlock>
  );

  return <Sheet className={cx('s3', view.state === 'none' && 's3--none', noModel && 's3--no-model')} title={headline} head={head} field={field} foot={titleBlock} />;
}
