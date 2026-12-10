import type { CheckRun } from '../../../../shared/api';
import { countFindings, reviewList, type Finding } from '../../../../shared/findings';
import type { Project } from '../../../../shared/types';
import { WORDS, elementName, needLine, plain, splitLabel, whereText } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { RunPicture } from '../draw';
import { Plate, rupees, seconds } from '../kit';
import { picAlt } from '../result/text';
import { useStatusText } from '../status-words';
import { secondLookCell } from '../unit/repair';
import './print.css';
import './record-print.css';
import { MADE, decisionWords, hashMid, placementLine, shortId, whenWords } from './record';
import { atWords } from './sheet';

/** What the virtual site planted in the view and what the check made of it. Only the caller that has just made the check holds it; a stored check does not. */
export interface Scorecard {
  planted: number;
  caught: number;
  missed: number;
  falseAlarms: number;
}

/** The width of an A4 page less its 48 px sides, in pixels: the picture is laid out at this width whether or not the page is on screen. */
const PICTURE_WIDTH = 698;

/** The record of one stored check on A4: what was checked and how, the picture, the count, the findings a person must look at with what was decided, the model, the time and cost, and the two hashes. */
export function CheckRecord(props: { run: CheckRun; project?: Project; scorecard?: Scorecard }) {
  const { run, project, scorecard } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  const two = (pair: readonly [string, string]) => t(pair[0], pair[1]);

  const noModel = run.mode === 'standin';
  const counts = countFindings(run.findings);
  const list = noModel ? [] : reviewList(run.findings);
  const need = list.map((f) => f.n);
  const placement = placementLine(run);
  const label = (f: Finding) => `${f.n}, ${plain(f.label)}, ${statusText(f.status)}`;

  const anchor = project?.anchors.find((a) => a.id === run.anchorId);
  const at = anchor ? atWords(anchor) : undefined;
  const atText = at ? (lang === 'hi' && at[1] !== undefined ? at[1] : at[0]) : undefined;
  const sheet = anchor && atText !== undefined ? `${anchor.id}, ${atText}` : run.anchorId;
  const view = anchor && atText !== undefined ? `${anchor.id} ${atText}` : run.anchorId;

  return (
    <section className="a4 ck" data-sheet="record">
      <div className="ck-top">
        <div>
          <p className="ck-proj">{plain(project?.name ?? run.projectName)}</p>
          {project?.place ? <p className="ck-place">{project.place}</p> : null}
        </div>
        <h1 className="ck-title">{t('Record of one check', 'एक जाँच का रिकॉर्ड')}</h1>
      </div>
      <dl className="ck-facts">
        <dt>{t('Sheet', 'शीट')}</dt>
        <dd>{sheet}</dd>
        <dt>{t('Checked', 'जाँच हुई')}</dt>
        <dd>{two(whenWords(run.createdAt))}</dd>
        <dt>{t('Made', 'कैसे हुई')}</dt>
        <dd>{two(MADE[run.source])}</dd>
        <dt>{t('Check', 'जाँच')}</dt>
        <dd>{shortId(run.id)}</dd>
        {placement ? (
          <>
            <dt>{t('Placement', 'जगह का अनुमान')}</dt>
            <dd>{two(placement)}</dd>
          </>
        ) : null}
      </dl>

      {noModel ? (
        <>
          <p className="ck-answer">{w(WORDS.noModelHead)}</p>
          <p className="ck-rest">{w(WORDS.noModelRest)}</p>
        </>
      ) : (
        <>
          <p className="ck-answer">{needLine(counts.needPerson, counts.total, lang)}</p>
          <p className="ck-rest">{w(WORDS.restRepaired, { n: counts.noDifference })}</p>
          {counts.notAssessed > 0 ? <p className="ck-rest">{w(WORDS.notAssessed, { n: counts.notAssessed })}</p> : null}
        </>
      )}

      <figure>
        <RunPicture run={run} need={need} labelFor={label} alt={picAlt(view, need.length, t)} maxH={330} width={PICTURE_WIDTH} design="off" />
      </figure>

      {need.length > 0 ? (
        <table className="ck-tbl">
          <colgroup>
            <col className="ck-c-n" />
            <col />
            <col className="ck-c-out" />
            <col className="ck-c-look" />
            <col className="ck-c-dec" />
          </colgroup>
          <thead>
            <tr>
              <th>{t('No.', 'नं.')}</th>
              <th>{t('Element and where', 'एलिमेंट और जगह')}</th>
              <th>{t('Outcome', 'नतीजा')}</th>
              <th>{w(WORDS.secondLook)}</th>
              <th>{t('A person decided', 'इंसान का फ़ैसला')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((f) => {
              const parts = splitLabel(f.label);
              const place = whereText(parts.where, lang);
              const look = secondLookCell(f);
              return (
                <tr key={f.n}>
                  <td>
                    <Plate n={f.n} kind={f.status === 'cannot_judge' ? 'cj' : 'nb'} />
                  </td>
                  <th scope="row">
                    {elementName(f.kind, parts.what, lang)}
                    {place !== '' ? <span>{place}</span> : null}
                  </th>
                  <td>{statusText(f.status)}</td>
                  <td>{look ? w(look) : null}</td>
                  <td>{two(decisionWords(f))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}

      <div className="ck-tail">
        {scorecard ? (
          <p className="ck-score">
            {t(
              `Scorecard: ${scorecard.planted} defects were planted in this view. ${scorecard.caught} caught, ${scorecard.missed} missed, ${scorecard.falseAlarms} false alarms.`,
              `स्कोरकार्ड: इस व्यू में ${scorecard.planted} गड़बड़ियाँ रखी गई थीं। ${scorecard.caught} पकड़ी गईं, ${scorecard.missed} छूटीं, ${scorecard.falseAlarms} ग़लत चेतावनी।`,
            )}
          </p>
        ) : null}
        {noModel ? null : (
          <dl className="ck-run">
            <dt>{t('Model', 'मॉडल')}</dt>
            <dd>{run.model}</dd>
            <dt>{t('Time', 'समय')}</dt>
            <dd>{seconds(run.durationMs)}</dd>
            <dt>{t('Model calls', 'मॉडल कॉल')}</dt>
            <dd>{run.usage.calls}</dd>
            <dt>{t('Cost', 'ख़र्च')}</dt>
            <dd>{rupees(run.costInr)}</dd>
          </dl>
        )}
        <dl className="ck-hash">
          <dt>{t('Picture, SHA-256', 'तस्वीर, SHA-256')}</dt>
          <dd>{hashMid(run.hashes.photo)}</dd>
          <dt>{t('Drawing, SHA-256', 'ड्रॉइंग, SHA-256')}</dt>
          <dd>{hashMid(run.hashes.design)}</dd>
        </dl>
      </div>
    </section>
  );
}
