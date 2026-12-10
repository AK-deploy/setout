import type { CheckRun } from '../../../../shared/api';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link, paths } from '../../lib/router';
import { hullPoints } from '../draw/picture';
import { useRunImage } from '../draw/useRunImage';
import { Key, Pictogram, Plate, Sheet, TitleBlock, useK } from '../kit';
import { resultOf } from '../result/model';
import { listFacts } from '../result/projects';
import { sendingLinks } from '../sending/links';
import { localDay } from '../sending/when';
import { RuledSchedule } from './RuledSchedule';
import { jobWords } from './jobs';
import './revision.css';

/** The day and the time of a check as two lettered figures: 'Today' / 'आज' on the same local day, else '9 Dec' / '9 दिसंबर'; the time as a 24-hour figure in both languages ('11:13', '15:42'), as the revision block of a drawing writes it. */
export function whenParts(iso: string, lang: 'en' | 'hi', now: Date = new Date()): { day: string; time: string } {
  const d = new Date(iso);
  const same = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  const day = same
    ? lang === 'hi'
      ? 'आज'
      : 'Today'
    : `${d.getDate()} ${d.toLocaleDateString(lang === 'hi' ? 'hi-IN-u-nu-latn' : 'en-IN', { month: lang === 'hi' ? 'long' : 'short' })}`;
  return { day, time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
}

/** A revision triangle with its number; with no number, the column's head. */
export function RevisionMark({ n }: { n?: number }) {
  return (
    <svg className="revt" viewBox="0 0 32 28" aria-hidden="true" focusable="false">
      <path d="M16 2l14 24H2z" />
      {n !== undefined ? (
        <text x="16" y="19">
          {n}
        </text>
      ) : null}
    </svg>
  );
}

/** The check's own picture, 64 by 48: its photograph with the outline of each finding that needs a person, an ink casing under a paper line. Decoration: the row's words name the check. */
export function CheckThumb({ run, need }: { run: CheckRun; need: readonly number[] }) {
  const image = useRunImage(run.images.photo);
  const ref = useK<SVGSVGElement>();
  const hulls = need.flatMap((n) => run.marks.filter((m) => m.n === n).map((m) => ({ key: `${n}`, points: hullPoints(m.hull, run.width, run.height) })));
  return (
    <svg
      ref={ref}
      className="rev-pic keep"
      viewBox={`0 0 ${run.width} ${run.height}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      {image.state === 'ready' ? (
        <>
          <image href={image.url} width={run.width} height={run.height} />
          <g className="ring">
            {hulls.map((h) => (
              <polygon key={`c${h.key}`} className="case" points={h.points} fill="none" />
            ))}
            {hulls.map((h) => (
              <polygon key={`l${h.key}`} className="lite" points={h.points} fill="none" />
            ))}
          </g>
        </>
      ) : null}
    </svg>
  );
}

/** `/checks`: the checks made in this browser as a revision table, most recent first; each row opens its check. */
export function ChecksSheet({ runs }: { runs: CheckRun[] }) {
  const { t, w, lang } = useT();
  const facts = listFacts(runs);
  const several = facts.projects.length > 1;
  const only = facts.projects.length === 1 ? facts.projects[0] : undefined;
  const newest = facts.ordered[0];
  const count = runs.length;
  const title = t('Checks', 'पिछली जाँचें');

  const head = (
    <>
      <th scope="col">
        <RevisionMark />
        <span className="sr">{t('Number', 'क्रम')}</span>
      </th>
      <th scope="col">{t('When', 'कब')}</th>
      <th scope="col">{t('View', 'व्यू')}</th>
      <th scope="col">{t('Result', 'नतीजा')}</th>
    </>
  );

  const rows = facts.ordered.map((run, i) => {
    const view = resultOf(run);
    const when = whenParts(run.createdAt, lang);
    const result =
      run.mode === 'standin' ? (
        <span className="tag tag-none" role="img" aria-label={t('No model: nothing was checked.', 'मॉडल नहीं: कुछ जाँचा नहीं गया।')}>
          <Pictogram name="cross" />
        </span>
      ) : (
        <>
          <Plate n={view.counts.needPerson} kind={view.counts.needPerson > 0 ? 'nb' : 'ok'} />
          <span className="fig rev-of">/ {view.counts.total}</span>
        </>
      );
    return (
      <tr key={run.id}>
        <td>
          <RevisionMark n={count - i} />
          <span className="sr">{count - i}</span>
        </td>
        <td>
          <Link className="rev-go" to={paths.check(run.id)}>
            <CheckThumb run={run} need={view.need.map((f) => f.n)} />
            <span className="rev-when">
              <span className="fig">{when.day}</span>
              <span className="fig">{when.time}</span>
              {several ? <span className="t-min">{jobWords({ id: run.projectId, name: run.projectName, place: '' }, lang).name}</span> : null}
            </span>
          </Link>
        </td>
        <td>
          <span className="tag">{run.anchorId}</span>
        </td>
        <td>{result}</td>
      </tr>
    );
  });

  return (
    <Sheet
      className="mx checks"
      title={title}
      h1={title}
      field={
        <RuledSchedule className="rev" label={title} cols={4} head={head}>
          {rows}
        </RuledSchedule>
      }
      foot={
        <TitleBlock
          back={paths.home}
          title={title}
          {...(only ? { sub: jobWords({ id: only.id, name: only.name, place: '' }, lang).name } : {})}
          mark={count}
          markName={t(`${count} check${count === 1 ? '' : 's'}`, `${count} जाँच`)}
        >
          {newest ? (
            <Key kind="ink" pictogram="record" to={sendingLinks.report(newest.projectId, localDay(new Date(newest.createdAt)))}>
              {t('Day report', 'दिन की रिपोर्ट')}
            </Key>
          ) : (
            <Key kind="ink" pictogram="station" to={paths.site}>
              {w(WORDS.simSite)}
            </Key>
          )}
        </TitleBlock>
      }
    />
  );
}
