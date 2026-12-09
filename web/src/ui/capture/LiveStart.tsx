import type { ReactNode } from 'react';
import { DEMO_PROJECT_ID } from '../../../../shared/demo';
import { isFloorSheet } from '../../../../shared/place/sheet';
import type { Anchor, Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import type { CameraRefusal } from '../../check/problem';
import { useT } from '../../lib/i18n';
import { paths } from '../../lib/router';
import { Notice, StateMessage, TextButton } from '../kit';
import { QrCode } from '../QrCode';
import { CAP, cameraWords, fixedLine, sheetParts, tell, type Line, type T } from './words';
import './capture.css';

/** A line of the screen as text, and the language mark it needs: a sentence that exists in English only is marked. */
function said(line: Line, t: T): { text: string; lang?: 'en' } {
  return 'en' in line ? { text: line.en, lang: 'en' } : { text: tell(t, line.pair, line.vars) };
}

/**
 * The page before the camera, with no camera in it: which sheet, where it is fixed, what to do. A camera that would not start
 * stands where the instruction stood; it stays until the camera is started again.
 */
export function LiveStart(props: {
  project: Project;
  anchor: Anchor;
  refusal?: CameraRefusal;
  noModel: boolean;
  calibrated: boolean;
  onMeasureAgain: () => void;
  wide: boolean;
  link: string;
}) {
  const { project, anchor, refusal, noModel, calibrated, onMeasureAgain, wide, link } = props;
  const { lang, t, w } = useT();
  const { what, where } = sheetParts(anchor, lang);
  const fixed = fixedLine(anchor.where, lang);

  let instruction: ReactNode;
  if (refusal) {
    const words = cameraWords(refusal);
    const head = said(words.head, t);
    const todo = words.todo ? said(words.todo, t) : undefined;
    instruction = (
      <StateMessage
        alert
        lang={head.lang}
        what={head.text}
        todo={todo ? (todo.lang ? <span lang={todo.lang}>{todo.text}</span> : todo.text) : undefined}
      />
    );
  } else {
    instruction = (
      <>
        {isFloorSheet(anchor) ? null : <p className="run">{tell(t, anchor.kind === 'desk' ? CAP.standDesk : CAP.stand)}</p>}
        {calibrated ? null : <p className="run">{tell(t, CAP.firstTime)}</p>}
      </>
    );
  }

  return (
    <div className="gut cap-page">
      <h1 className="answer">{what}</h1>
      <p className="name">{where}</p>
      <p className="q" lang={fixed.lang}>
        {fixed.text}
      </p>
      {instruction}
      {noModel ? (
        <Notice>
          {w(WORDS.noModelHead)} {tell(t, CAP.willNotLook)}
        </Notice>
      ) : null}
      {project.id === DEMO_PROJECT_ID && !noModel ? (
        <Notice>
          {tell(t, CAP.demoHere)} <TextButton to={paths.site}>{w(WORDS.tryVirtualSite)}</TextButton>
        </Notice>
      ) : null}
      <p className="cap-links">
        {project.id === DEMO_PROJECT_ID && noModel ? <TextButton to={paths.site}>{w(WORDS.tryVirtualSite)}</TextButton> : null}
        <TextButton to={paths.sheets(project.id)}>{tell(t, CAP.printSheet)}</TextButton>
        {calibrated ? <TextButton onClick={onMeasureAgain}>{tell(t, CAP.measureAgain)}</TextButton> : null}
      </p>
      {wide ? (
        <section className="cap-handoff">
          <QrCode text={link} label={tell(t, CAP.qrLabel)} className="cap-qr" />
          <div>
            <h2 className="name">{tell(t, CAP.laptopHead)}</h2>
            <p className="q">{tell(t, CAP.laptopDo)}</p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
