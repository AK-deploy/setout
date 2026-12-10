import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import type { Project } from '../../../../shared/types';
import { WORDS } from '../../../../shared/words';
import { sendPhotoCheck } from '../../check/photo';
import { type CheckProblem, problemOf } from '../../check/problem';
import { fetchPicture, sampleViews } from '../../check/samples';
import { useT } from '../../lib/i18n';
import { jobWords } from '../start/jobs';
import { navigate, paths } from '../../lib/router';
import { Key, Notice, Sheet, TitleBlock } from '../kit';
import { ProblemBody, ProblemFoot } from './ProblemBody';
import { SITE } from './site-words';
import { WaitBand, waitWhat } from './WaitBand';
import { useCheckTimes, useNoModel } from './hooks';
import { CAP, sheetParts, tell } from './words';
import './photo.css';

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
  const [phase, setPhase] = useState<Phase>({ at: 'choose' });
  const stopper = useRef<AbortController>(undefined);
  const alive = useRef(true);
  const objectUrl = useRef<string>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusSamples = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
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

  const samples = sampleViews(project.id);
  const title = tell(t, CAP.uploadHead);
  const job = jobWords(project, lang);
  const names = { title: job.name, ...(job.place ? { sub: job.place } : {}) };

  if (phase.at === 'waiting') {
    return (
      <Sheet
        className="ph is-wait"
        title={tell(t, SITE.checking)}
        h1={title}
        field={
          <div className="pic ph-still">
            <img src={phase.preview} alt={title} />
          </div>
        }
        foot={<WaitBand what={waitWhat(undefined, t)} startedAt={phase.startedAt} {...(times ? { times } : {})} onStop={() => stopper.current?.abort()} />}
      />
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
      <Sheet
        className="ph"
        title={title}
        field={<ProblemBody problem={phase.problem} at="photo" />}
        foot={<ProblemFoot problem={phase.problem} at="photo" onMain={again} {...(samples.length ? { onExample: example } : {})} />}
      />
    );
  }

  const { file, preview } = phase;
  const input = <input ref={fileInput} className="sr" type="file" accept="image/jpeg,image/png,image/webp" tabIndex={-1} aria-hidden="true" onChange={pick} />;
  const choose = () => fileInput.current?.click();
  const back = () => navigate(location.pathname);

  const field = (
    <>
      <h1 className="t-answer ph-h">{title}</h1>
      {noModel ? <Notice>{w(WORDS.noModelHead)}</Notice> : null}
      {file && preview ? (
        <div className="pic ph-chosen">
          <img src={preview} alt={file.name} />
        </div>
      ) : null}
      {!file && samples.length > 0 ? (
        <>
          <h2 className="t-title ph-sub" ref={heading} tabIndex={-1}>
            {tell(t, SITE.title)}
          </h2>
          <ul className="ph-views">
            {samples.map((sample) => {
              const anchor = project.anchors.find((a) => a.id === sample.anchorId);
              if (!anchor) return null;
              const { what, where } = sheetParts(anchor, lang);
              return (
                <li key={sample.anchorId}>
                  <button type="button" onClick={() => void send(sample, sample.url)}>
                    <img src={sample.url} alt="" width={104} height={78} loading="lazy" />
                    <span>
                      <span className="t-title">{what}</span>
                      <span className="t-min">{where}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {input}
    </>
  );
  const foot = (
    <TitleBlock back={back} {...names}>
      {file ? (
        <>
          <Key onClick={choose}>{tell(t, CAP.choose)}</Key>
          <Key kind="ink" onClick={() => void send(file, preview ?? '')}>
            {tell(t, CAP.checkThis)}
          </Key>
        </>
      ) : (
        <Key kind="ink" pictogram="camera" onClick={choose}>
          {tell(t, CAP.choose)}
        </Key>
      )}
    </TitleBlock>
  );

  return <Sheet className="ph" title={title} field={field} foot={foot} />;
}
