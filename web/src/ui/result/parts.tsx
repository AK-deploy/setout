import { useState, type ReactNode } from 'react';
import type { CheckRun } from '../../../../shared/api';
import type { Project } from '../../../../shared/types';
import type { Pair } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { QuietLine, QuietRow, rupees, seconds, TextControl } from '../kit';
import { hasDepth, limitLines, PictureCaption, RunPicture, scaleOfRun } from '../draw';
import { useStatusText } from '../status-words';
import { findingNames, sheetName } from './model';
import { useTallPicture } from './room';
import { noModelAlt, picAlt } from './text';
import './result.css';

/**
 * What the list of checks still draws with, until it is redrawn: the model line and the picture of a check with its
 * caption band.
 */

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
        <PictureCaption tight lines={lines} />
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
