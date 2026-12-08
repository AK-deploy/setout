import { WORDS } from '../../../../shared/words';
import type { CheckProblem } from '../../check/problem';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { Button, FootBand } from '../kit';
import { CAP, problemMain, problemWords, showsChecks, tell, type Line, type T } from './words';
import './capture.css';

/** A line as text and the language mark it needs: a sentence that exists in English only is marked. */
function said(line: Line, t: T): { text: string; lang?: 'en' } {
  return 'en' in line ? { text: line.en, lang: 'en' } : { text: tell(t, line.pair, line.vars) };
}

/**
 * What stopped a check, and what to do. What happened is the headline, what to do the line under it: no icon, no box.
 * A sentence the server or the model provider wrote is shown as it is and marked as English.
 */
export function ProblemBody(props: { problem: CheckProblem; at: 'live' | 'site' | 'photo' }) {
  const { problem, at } = props;
  const { t } = useT();
  const words = problemWords(problem, at);
  const head = said(words.head, t);
  return (
    <div className="gut cap-page" role="alert">
      <h1 className="answer" lang={head.lang}>
        {head.text}
      </h1>
      {words.todo.map((line, i) => {
        const todo = said(line, t);
        return (
          <p key={i} className="run" lang={todo.lang}>
            {todo.text}
          </p>
        );
      })}
    </div>
  );
}

/** The foot of the problem page: the one main action, and a second only when there is something else to do. */
export function ProblemFoot(props: { problem: CheckProblem; at: 'live' | 'site' | 'photo'; onMain: () => void; onExample?: () => void }) {
  const { problem, at, onMain, onExample } = props;
  const { t, w } = useT();
  const main = problemMain(problem, at);
  const label = main === 'again' ? w(WORDS.checkAgain) : main === 'another' ? tell(t, CAP.takeAnother) : w(WORDS.back);
  let other = null;
  if (showsChecks(problem)) {
    other = (
      <Button kind="alt" to={paths.checks}>
        {tell(t, CAP.checks)}
      </Button>
    );
  } else if (problem.kind === 'refused' && at === 'photo' && onExample) {
    other = (
      <Button kind="alt" onClick={onExample}>
        {tell(t, CAP.seeExample)}
      </Button>
    );
  }
  return <FootBand layout="stack" main={<Button onClick={onMain}>{label}</Button>} other={other} />;
}
