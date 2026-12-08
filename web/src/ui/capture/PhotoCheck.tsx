import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react';
import type { Project } from '../../../../shared/types';
import { LIMITS, WORDS } from '../../../../shared/words';
import { sendPhotoCheck } from '../../check/photo';
import { type CheckProblem, problemOf } from '../../check/problem';
import { fetchPicture, sampleViews } from '../../check/samples';
import { useT } from '../../lib/i18n';
import { navigate, paths } from '../../lib/router';
import { Answer, Button, FootBand, Header, Notice, PhonePage } from '../kit';
import { ProblemBody, ProblemFoot } from './ProblemBody';
import { WaitBand, waitWhat } from './WaitBand';
import { useCheckTimes, useNoModel } from './hooks';
import { CAP, sheetParts, tell } from './words';
import './capture.css';

type Phase = { at: 'choose'; file?: File; preview?: string } | { at: 'waiting'; startedAt: number; preview: string } | { at: 'problem'; problem: CheckProblem };

type Sample = ReturnType<typeof sampleViews>[number];

/**
 * Check a photograph: choose one (or, on the demo project, one of the four sample views), send it, wait, and either land on the
 * result or read why the photo was refused. The page is a state of the sheet's own address (?photo=1). Nothing is sent before the
 * person presses the button or a sample row, and nothing is placed in the browser.
 */
export function PhotoCheck(props: { project: Project }) {
  const { project } = props;
  const { t, w, lang } = useT();
  const id = useId();
  const [phase, setPhase] = useState<Phase>({ at: 'choose' });
  const stopper = useRef<AbortController>(undefined);
  const alive = useRef(true);
  const objectUrl = useRef<string>(undefined);
  const heading = useRef<HTMLParagraphElement>(null);
  const focusSamples = useRef(false);
  const times = useCheckTimes();
  const noModel = useNoModel();

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopper.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  }, []);

  // "See an example" leads to the sample views: the heading takes focus once the choose page is there.
  useEffect(() => {
    if (focusSamples.current && phase.at === 'choose') {
      focusSamples.current = false;
      heading.current?.focus();
    }
  }, [phase]);

  /** The picture the page holds is released when another replaces it or when there is none. */
  const hold = (url: string | undefined) => {
    if (objectUrl.current && objectUrl.current !== url) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = url;
  };

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Cleared so that the same file can be chosen again.
    event.target.value = '';
    if (!file) return;
    const preview = URL.createObjectURL(file);
    hold(preview);
    setPhase({ at: 'choose', file, preview });
  };

  const send = async (source: File | Sample, preview: string) => {
    stopper.current = new AbortController();
    const signal = stopper.current.signal;
    setPhase({ at: 'waiting', startedAt: Date.now(), preview });
    try {
      const blob = source instanceof File ? source : await fetchPicture(source.url);
      const run = await sendPhotoCheck(project.id, blob, signal);
      if (alive.current) navigate(paths.check(run.id));
    } catch (e) {
      if (alive.current) setPhase({ at: 'problem', problem: problemOf(e) });
    }
  };

  const header = <Header project={project.name} place={project.place} />;
  const samples = sampleViews(project.id);

  if (phase.at === 'waiting') {
    return (
      <PhonePage
        title={tell(t, CAP.running)}
        className="cap"
        mainClassName="cap-main"
        header={header}
        foot={<WaitBand what={waitWhat(undefined, t)} startedAt={phase.startedAt} {...(times ? { times } : {})} onStop={() => stopper.current?.abort()} />}
      >
        <div className="cap-stage">
          <img className="cap-still cap-still--whole" src={phase.preview} alt={tell(t, CAP.uploadHead)} />
        </div>
      </PhonePage>
    );
  }

  if (phase.at === 'problem') {
    const again = () => {
      hold(undefined);
      setPhase({ at: 'choose' });
    };
    const example = () => {
      focusSamples.current = true;
      again();
    };
    return (
      <PhonePage
        title={tell(t, CAP.uploadHead)}
        header={header}
        foot={<ProblemFoot problem={phase.problem} at="photo" onMain={again} {...(samples.length ? { onExample: example } : {})} />}
      >
        <ProblemBody problem={phase.problem} at="photo" />
      </PhonePage>
    );
  }

  const { file, preview } = phase;
  const input = <input className="cap-file" id={id} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} />;
  const choose = (
    <label className={file ? 'btn btn--alt' : 'btn'} htmlFor={id}>
      {tell(t, CAP.choose)}
    </label>
  );
  const foot = file ? (
    <FootBand main={<Button onClick={() => void send(file, preview ?? '')}>{tell(t, CAP.checkThis)}</Button>} other={choose}>
      {input}
    </FootBand>
  ) : (
    <FootBand main={choose}>{input}</FootBand>
  );

  return (
    <PhonePage title={tell(t, CAP.uploadHead)} mainClassName="cap-page" header={header} foot={foot}>
      <Answer rest={tell(t, CAP.uploadMust)}>{tell(t, CAP.uploadHead)}</Answer>
      {noModel ? (
        <div className="gut">
          <Notice>
            {w(WORDS.noModelHead)} {tell(t, CAP.willNotLook)}
          </Notice>
        </div>
      ) : null}
      {file && preview ? (
        <div className="gut">
          <img className="cap-chosen" src={preview} alt={file.name} />
        </div>
      ) : null}
      {!file && samples.length > 0 ? (
        <>
          <div className="gut">
            <p className="cap-list-head" ref={heading} tabIndex={-1}>
              {tell(t, CAP.samples)}
            </p>
            <p className="q">{t(...LIMITS.sim)}</p>
          </div>
          <ul className="cap-views">
            {samples.map((sample) => {
              const anchor = project.anchors.find((a) => a.id === sample.anchorId);
              if (!anchor) return null;
              const { what, where } = sheetParts(anchor, lang);
              return (
                <li key={sample.anchorId}>
                  <button type="button" onClick={() => void send(sample, sample.url)}>
                    <img src={sample.url} alt="" width={104} height={78} loading="lazy" />
                    <span>
                      <span className="name">{what}</span>
                      <span className="q">{where}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </PhonePage>
  );
}
