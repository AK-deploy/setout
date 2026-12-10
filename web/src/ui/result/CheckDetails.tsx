import type { Defect } from '../../../../shared/demo';
import type { Finding } from '../../../../shared/findings';
import type { Score } from '../../check/score';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { FoldRow, Pictogram, Rows } from '../kit';
import type { JustMade } from './just-made';
import { findingNames } from './model';
import { tally } from './tally';
import { caughtWords, hiddenNote, leftOutNote, missedWords, notCovered, scoreLine, storyText } from './text';

type Planted = { defect: Defect; finding: Finding };

/** The named list of planted defects: what the element is and where, then what happened to it. */
function Named(props: { items: readonly Planted[]; hrefFor?: (n: number) => string }) {
  const { lang } = useT();
  return (
    <ul className="rec-named">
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

/** How a check on the virtual site did against what was planted: one peg a defect it judged. A tick: caught. A broken peg: it would not judge. A cross: missed. One image, named by the product's sentence. */
export function Pegs({ score }: { score: Score }) {
  const { t } = useT();
  const c = tally(score);
  return (
    <ul className="pegs" role="img" aria-label={scoreLine(c, t)}>
      {score.caught.map((x) => (
        <li key={x.defect.id} className="peg is-hit">
          <Pictogram name="tick" />
        </li>
      ))}
      {score.unsure.map((x) => (
        <li key={x.defect.id} className="peg is-cj" />
      ))}
      {score.missed.map((x) => (
        <li key={x.defect.id} className="peg is-miss">
          <Pictogram name="cross" />
        </li>
      ))}
    </ul>
  );
}

/** What the Details of a whole check adds under its rows: the notes of a virtual-site check and its scorecard, when the page that made the check handed them over. Nothing when it did not: a stored check does not hold them. */
export function CheckDetails(props: { made?: JustMade; hrefFor: (n: number) => string }) {
  const { made, hrefFor } = props;
  const { t, lang } = useT();
  const nj = made?.notJudged;
  const score = made?.score;
  const c = score ? tally(score) : undefined;
  return (
    <>
      {nj && nj.hidden > 0 ? <p className="rec-note">{hiddenNote(nj.hidden, t)}</p> : null}
      {nj && nj.leftOut > 0 ? <p className="rec-note">{leftOutNote(nj.leftOut, t)}</p> : null}
      {score && c ? (
        <section className="rec-score">
          <Pegs score={score} />
          <Rows>
            {c.missed > 0 ? (
              <FoldRow open summary={missedWords(c.missed, t)}>
                <Named items={score.missed} hrefFor={hrefFor} />
              </FoldRow>
            ) : null}
            {c.caught > 0 ? (
              <FoldRow summary={caughtWords(c.caught, t)}>
                <Named items={score.caught} hrefFor={hrefFor} />
              </FoldRow>
            ) : null}
            {c.nj > 0 ? (
              <FoldRow summary={t(`${c.nj} not judged`, `${c.nj} तय नहीं हुईं`)}>
                <Named items={score.unsure} hrefFor={hrefFor} />
              </FoldRow>
            ) : null}
            {c.fa > 0 ? (
              <FoldRow summary={t(`${c.fa} false alarms`, `${c.fa} ग़लत चेतावनियाँ`)}>
                <ul className="rec-named">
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
              </FoldRow>
            ) : null}
          </Rows>
          {c.outside > 0 ? <p className="rec-note">{notCovered(c.outside, t)}</p> : null}
        </section>
      ) : null}
    </>
  );
}
