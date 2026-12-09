import type { Finding } from '../../../../shared/findings';
import type { Defect } from '../../../../shared/demo';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import type { Score } from '../../check/score';
import { More, Plate } from '../kit';
import { basisConfidence } from '../unit/repair';
import { findingNames } from './model';
import { caughtWords, missedWords, notCovered, scoreHead, scoreLine, scoreRows, storyText, type ScoreTally } from './text';

/**
 * The counts of a scorecard. Caught, missed and not judged add up to the planted defects this check judged; planted
 * defects in view that it did not cover are counted apart (`outside`) and never folded in.
 */
export function tally(score: Score): ScoreTally & { outside: number } {
  const caught = score.caught.length;
  const missed = score.missed.length;
  const nj = score.unsure.length;
  return { planted: caught + missed + nj, caught, missed, nj, fa: score.falseAlarms.length, outside: score.notMarked.length };
}

type Planted = { defect: Defect; finding: Finding };

/** The named list of planted defects: what the element is and where, then what happened to it. */
function Named(props: { items: readonly Planted[]; hrefFor?: (n: number) => string }) {
  const { lang } = useT();
  return (
    <ul>
      {props.items.map(({ defect, finding }) => {
        const names = findingNames(finding, lang);
        const s = storyText(defect, lang);
        const name = `${names.what}, ${names.where}`;
        return (
          <li key={defect.id}>
            <b>{props.hrefFor ? <Link to={props.hrefFor(finding.n)}>{name}</Link> : name}</b>
            <span lang={s.lang}>{s.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * How a check on the virtual site did against what was planted, on a phone: one sentence with its denominator, the
 * misses named and open at the same weight as the catches. Counts and names only.
 */
export function ScorePhone(props: { score: Score; hrefFor: (n: number) => string }) {
  const { score, hrefFor } = props;
  const { t, lang } = useT();
  const c = tally(score);
  return (
    <section className="rg-score gut">
      <p>{scoreLine(c, t)}</p>
      {c.missed > 0 ? (
        <More open summary={missedWords(c.missed, t)}>
          <Named items={score.missed} hrefFor={hrefFor} />
        </More>
      ) : null}
      {c.caught > 0 ? (
        <More summary={caughtWords(c.caught, t)}>
          <Named items={score.caught} hrefFor={hrefFor} />
        </More>
      ) : null}
      {c.nj > 0 ? (
        <More summary={t(`${c.nj} not judged`, `${c.nj} तय नहीं हुईं`)}>
          <Named items={score.unsure} hrefFor={hrefFor} />
        </More>
      ) : null}
      {c.fa > 0 ? (
        <More summary={t(`${c.fa} false alarms`, `${c.fa} ग़लत चेतावनियाँ`)}>
          <ul>
            {score.falseAlarms.map((f) => {
              const names = findingNames(f, lang);
              return (
                <li key={f.n}>
                  <b>
                    <Link to={hrefFor(f.n)}>{`${names.what}, ${names.where}`}</Link>
                  </b>
                </li>
              );
            })}
          </ul>
        </More>
      ) : null}
      {c.outside > 0 ? <p className="q">{notCovered(c.outside, t)}</p> : null}
    </section>
  );
}

/** The same scorecard as a ruled table, for the wide layout. */
export function ScoreTable(props: { score: Score }) {
  const { score } = props;
  const { t, w, lang } = useT();
  const c = tally(score);
  const rows = scoreRows(t);
  return (
    <section className="wx-score">
      <h2>{scoreHead(t)}</h2>
      <table className="tbl">
        <tbody>
          <tr>
            <th scope="row">{rows.planted}</th>
            <td className="n">{c.planted}</td>
          </tr>
          <tr>
            <th scope="row">
              {rows.caught}
              {score.caught.map((x) => (
                <Plate key={x.finding.n} n={x.finding.n} />
              ))}
            </th>
            <td className="n">{c.caught}</td>
          </tr>
          <tr>
            <th scope="row">{rows.missed}</th>
            <td className="n">{c.missed}</td>
          </tr>
          {c.missed > 0 ? (
            <tr className="note">
              <td colSpan={2}>
                <ul>
                  {score.missed.map((m) => {
                    const s = storyText(m.defect, lang);
                    return (
                      <li key={m.defect.id}>
                        <b lang={s.lang}>{s.text}</b> {w(basisConfidence(m.finding))}
                      </li>
                    );
                  })}
                </ul>
              </td>
            </tr>
          ) : null}
          <tr>
            <th scope="row">{rows.notJudged}</th>
            <td className="n">{c.nj}</td>
          </tr>
          <tr>
            <th scope="row">
              {rows.falseAlarms}
              {score.falseAlarms.map((f) => (
                <Plate key={f.n} n={f.n} />
              ))}
            </th>
            <td className="n">{c.fa}</td>
          </tr>
        </tbody>
      </table>
      {c.outside > 0 ? <p className="q">{notCovered(c.outside, t)}</p> : null}
    </section>
  );
}
