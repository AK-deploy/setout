import { useEffect, useState } from 'react';
import type { Project } from '../../../../shared/types';
import type { UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, clock, unitSentences } from '../../../../shared/unit/words';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { FailureState, LoadingState, Message, Row, Rows, Sheet, TitleBlock } from '../kit';
import { jobName } from './arrival';
import { PlateCrop, ScenePicture } from './parts';
import { quietItems, showsPlate } from './state';
import { roomOfCheck } from './UnitSheet';
import { unitApi, type UnitToolResult } from './unitApi';
import './answer.css';

/** What was asked of the tool for one check: the check's id, and then the answer or the failure. */
interface Asked {
  id: string;
  value?: UnitToolResult;
  failure?: unknown;
}

/**
 * The Details sheet of a unit check, one press from its answer and never on the main path: what was measured for the
 * check (the model, the seconds, the rupees, each only when the record holds it), the lines that say how the answer was
 * made, the time each proposal was decided, and what an agent receives. Drawn from the stored check only.
 */
export function UnitRecord({ check, project }: { check: UnitCheck; /** the check's project, when it could be loaded: the room of the sheet is named when the place has none */ project?: Project }) {
  const { t, w, lang } = useT();
  const proposed = check.proposals.length > 0;
  const [asked, setAsked] = useState<Asked>();

  useEffect(() => {
    if (check.proposals.length === 0) return undefined;
    let alive = true;
    unitApi.toolResult(check.id)
      .then((value) => alive && setAsked({ id: check.id, value }))
      .catch((failure: unknown) => alive && setAsked({ id: check.id, failure }));
    return () => {
      alive = false;
    };
  }, [check.id, check.proposals.length]);

  const room = roomOfCheck(check, project, lang);
  const sheet = check.anchorId ?? check.place.sheet;
  const said = unitSentences(check);
  const measured = quietItems(check);
  const result = asked?.id === check.id ? asked : undefined;

  const panel = (
    <Rows as="ul" className="u-rec">
      {measured.length > 0 ? (
        <Row
          value={measured.map((item, i) => (
            <span className="fig" key={i}>
              {item}{' '}
            </span>
          ))}
        />
      ) : null}
      {said.basis.map((line, i) => (
        <Row key={`basis-${i}`} label={w(line)} />
      ))}
      {said.margin ? <Row label={w(said.margin)} /> : null}
      {check.proposals.map((p, i) => {
        const head = said.proposals[i]?.lines[0];
        if (!p.decision || !head) return null;
        return <Row key={`decided-${i}`} label={w(head)} value={<span className="fig">{clock(p.decision.at)}</span>} />;
      })}
      {proposed ? <Row label={w(UNIT_WORDS.decidedInCode)} /> : null}
      {proposed && !result ? <LoadingState /> : null}
      {result?.failure !== undefined ? <FailureState failure={result.failure} /> : null}
      {result?.value
        ? result.value.handoffs.map((handoff, i) => (
            <div className="u-json" key={`handoff-${i}`}>
              <Message to={w(UNIT_WORDS.agentReceives)} lang="en">
                {JSON.stringify(handoff, null, 2)}
              </Message>
            </div>
          ))
        : null}
    </Rows>
  );

  return (
    <Sheet
      title={t('Details', 'ब्योरा')}
      className="s7 s7-record"
      head={
        <div className="u-head">
          <h1 className="t-answer">{t('Details', 'ब्योरा')}</h1>
        </div>
      }
      field={<div className="u-photo pic">{showsPlate(check) ? <PlateCrop check={check} alt={w(UNIT_WORDS.plate)} /> : <ScenePicture check={check} alt={w(UNIT_WORDS.unitCheck)} />}</div>}
      panel={panel}
      foot={<TitleBlock back={paths.unit(check.id)} title={room ?? w(UNIT_WORDS.unitCheck)} sub={jobName(check.projectName, lang)} {...(sheet ? { mark: sheet, markName: t(`Sheet ${sheet}`, `शीट ${sheet}`) } : {})} />}
    />
  );
}
