import { WORDS } from '../../../../shared/words';
import type { CheckProblem } from '../../check/problem';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { Key, TitleBlock } from '../kit';
import { CAP, problemMain, problemWords, showsChecks, tell, type Line, type T } from './words';

/** A line as text and the language mark it needs: a sentence that exists in English only is marked. */
function said(line: Line, t: T): { text: string; lang?: 'en' } {
  return 'en' in line ? { text: line.en, lang: 'en' } : { text: tell(t, line.pair, line.vars) };
}

/**
 * What stopped a check and what to do, as the field of a sheet: what happened is the page's one heading, then one line
 * for each thing to do; a sentence the server or the model provider wrote is shown as it is and marked as English.
 */
export function ProblemBody(props: { problem: CheckProblem; at: 'live' | 'site' | 'photo' }) {
  const { problem, at } = props;
  const { t } = useT();
  const words = problemWords(problem, at);
  const head = said(words.head, t);
  return (
    <div className="state-page">
      <section className="state" role="alert">
        <h1 className="state-what" lang={head.lang}>
          {head.text}
        </h1>
        {words.todo.map((line, i) => {
          const todo = said(line, t);
          return (
            <p key={i} lang={todo.lang}>
              {todo.text}
            </p>
          );
        })}
      </section>
    </div>
  );
}

/** The keys of a problem: a second key only when there is something else to do, then the main key, inked and last. For the action row of a title block. */
export function ProblemKeys(props: { problem: CheckProblem; at: 'live' | 'site' | 'photo'; onMain: () => void; onExample?: () => void }) {
  const { problem, at, onMain, onExample } = props;
  const { t, w } = useT();
  const main = problemMain(problem, at);
  const label = main === 'again' ? w(WORDS.checkAgain) : main === 'another' ? tell(t, CAP.takeAnother) : w(WORDS.back);
  let other = null;
  if (showsChecks(problem)) {
    other = <Key to={paths.checks}>{tell(t, CAP.checks)}</Key>;
  } else if (problem.kind === 'refused' && at === 'photo' && onExample) {
    other = <Key onClick={onExample}>{tell(t, CAP.seeExample)}</Key>;
  }
  const mainKey = other ? (
    <Key kind="ink" onClick={onMain}>
      {label}
    </Key>
  ) : (
    <Key kind="ink" onClick={onMain} pictogram={main === 'back' ? 'back' : at === 'site' ? 'station' : 'retake'}>
      {label}
    </Key>
  );
  return (
    <>
      {other}
      {mainKey}
    </>
  );
}

/** The foot of the problem page: the keys alone, as the action row of a title block. */
export function ProblemFoot(props: { problem: CheckProblem; at: 'live' | 'site' | 'photo'; onMain: () => void; onExample?: () => void }) {
  const { problem, at, onMain, onExample } = props;
  return (
    <TitleBlock info={false}>
      <ProblemKeys problem={problem} at={at} onMain={onMain} {...(onExample ? { onExample } : {})} />
    </TitleBlock>
  );
}
