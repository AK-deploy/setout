import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Answer, CheckRun, Health } from '../../../shared/api';
import type { BuildingElement } from '../../../shared/types';
import { WORDS, elementName, splitLabel, whereText } from '../../../shared/words';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { useProject } from '../lib/project';
import { navigate, paths, useQuery, withQuery } from '../lib/router';
import { recall } from '../lib/session';
import { FailureState, LoadingState, Message, NotFoundState, Notice, Pictogram, Plate, Sheet, StatePage, TitleBlock, cx } from './kit';
import { CUE_INK_MS, ModelView, type ModelViewHandle } from './ModelView';
import { AskRow } from './setup/AskRow';
import { floorsOf, lastCheckOf, lastMark, onFloor, partName } from './setup/element';
import { FloorStaff } from './setup/FloorStaff';
import { PartsList, ViewRail } from './setup/ModelTools';
import { ScheduleEntry } from './setup/ScheduleEntry';
import { cueSeen, firstElement, hasPressed, markCueSeen, markPressed, sightOf, stepElement } from './setup/sighting';
import { jobWords } from './start/jobs';
import { useLanguageSettled } from './unit/arrival';
import './model.css';

/** The element the address names (`?el=`), or none: an id that is not in the project picks nothing. */
export function pickedFromAddress(elements: readonly BuildingElement[], el: string | null | undefined): BuildingElement | undefined {
  if (!el) return undefined;
  return elements.find((e) => e.id === el);
}

type Last = { run?: CheckRun; failure?: unknown };

/** The entry is drawn when the leader's dot has landed: 550 ms after the part inks. */
const ENTRY_AFTER_INK_MS = 550;
const CUE_ENTRY_MS = CUE_INK_MS + ENTRY_AFTER_INK_MS;

/** The model page, one sheet: a part is always picked, its tag and leader name it, the title block carries its name, its plate and the question. */
export function Viewer({ projectId }: { projectId: string }) {
  const { t, w, lang } = useT();
  const loaded = useProject(projectId);
  const query = useQuery();
  const [floor, setFloor] = useState<number | 'all'>('all');
  const [last, setLast] = useState<Last>({});
  const [health, setHealth] = useState<Health>();
  const [healthFailure, setHealthFailure] = useState<unknown>();
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<Answer>();
  const [askFailure, setAskFailure] = useState<unknown>();
  // A failure that is not the server's answer is thrown again, from render, so the error boundary shows it.
  const [crash, setCrash] = useState<unknown>();

  // The cue plays once per model per session: not for a part named in the address, not for a person who asked for
  // less motion, and not on a first landing where the language block is up (the picked state stands at once).
  const languageSettled = useLanguageSettled();
  const [cue] = useState(
    () =>
      !cueSeen(projectId) &&
      new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('el') === null &&
      languageSettled &&
      !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches),
  );
  const [phase, setPhase] = useState<'wait' | 'cue' | 'still'>(cue ? 'wait' : 'still');
  const started = useRef(0);
  const [pressed, setPressed] = useState(() => hasPressed());
  const kindBefore = useRef<string>(undefined);
  if (crash !== undefined) throw crash;

  const keepFailure = useCallback((set: (failure: unknown) => void) => (e: unknown) => {
    if (e instanceof ApiFailure) set(e);
    else setCrash(e);
  }, []);

  const [stored] = useState(() => {
    try {
      return recall<{ id: string; projectId: string }>('lastRun');
    } catch {
      return undefined;
    }
  });
  const wanted = stored !== undefined && stored.projectId === projectId;
  const settled = !wanted || last.run !== undefined || last.failure !== undefined;
  const side = useRef<HTMLDivElement>(null);
  const view = useRef<ModelViewHandle>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const frame = useMemo(() => ({ current: (host?.closest('.frame') ?? null) as HTMLElement | null }), [host]);

  useEffect(() => {
    setLast({});
    if (!stored || stored.projectId !== projectId) return;
    let alive = true;
    api
      .run(stored.id)
      .then((run) => alive && setLast({ run }))
      .catch(keepFailure((failure) => alive && setLast({ failure })));
    return () => {
      alive = false;
    };
  }, [projectId, stored, keepFailure]);

  useEffect(() => {
    let alive = true;
    api
      .health()
      .then((h) => alive && setHealth(h))
      .catch(keepFailure((failure) => alive && setHealthFailure(failure)));
    return () => {
      alive = false;
    };
  }, [keepFailure]);

  const project = loaded.state === 'ready' ? loaded.project : undefined;
  const fromAddress = project ? pickedFromAddress(project.elements, query.get('el')) : undefined;
  const first = useMemo(() => (project && settled ? firstElement(project.elements, last.run) : undefined), [project, settled, last.run]);
  const selected = fromAddress ?? first;
  const selectedId = selected?.id;
  const selectedKind = selected?.kind;
  useEffect(() => {
    kindBefore.current = selectedKind;
  }, [selectedKind]);

  // The question and its answer belong to the element they were asked about.
  useEffect(() => {
    setQuestion('');
    setAnswer(undefined);
    setAskFailure(undefined);
  }, [selectedId]);

  const shown = useMemo(() => onFloor(floor), [floor]);
  const parts = useMemo(
    () => (project ? project.elements.map((e) => ({ id: e.id, name: partName(e, lang, lastMark(lastCheckOf(last.run, undefined, e.id))) })) : []),
    [project, last.run, lang],
  );

  if (loaded.state === 'loading')
    return (
      <StatePage>
        <LoadingState />
      </StatePage>
    );
  if (loaded.state === 'error')
    return (
      <StatePage>
        {loaded.failure instanceof ApiFailure && loaded.failure.status === 404 ? <NotFoundState /> : <FailureState failure={loaded.failure} onRetry={() => location.reload()} />}
      </StatePage>
    );
  const shownProject = loaded.project;

  const live = health?.mode === 'live';
  const tooShort = question.trim().length < 2;

  const pick = (element: BuildingElement | undefined) => {
    if (!element) return;
    markPressed();
    setPressed(true);
    setPhase('still');
    navigate(withQuery(paths.model(shownProject.id), { el: element.id }), true, true);
  };
  const step = (dir: 1 | -1) => pick(stepElement(shownProject.elements, shown, selected?.id, dir));

  const ask = () => {
    if (!selected || asking || tooShort) return;
    setAsking(true);
    setAskFailure(undefined);
    setAnswer(undefined);
    api
      .ask(shownProject.id, selected.id, question.trim(), lang)
      .then((a) => setAnswer(a))
      .catch(keepFailure(setAskFailure))
      .finally(() => setAsking(false));
  };

  /** A failure as the person sees it: no connection says so briefly, any other answer is the server's own sentence, in English. */
  const failureNotice = (failure: unknown): ReactNode => {
    if (!(failure instanceof ApiFailure)) throw failure;
    return (
      <Notice alert>
        {failure.status === 0 ? (
          w(WORDS.offline)
        ) : (
          <span lang="en">{failure.message}</span>
        )}
      </Notice>
    );
  };

  const words = jobWords(shownProject, lang);
  const name = words.name;
  const floors = floorsOf(shownProject.elements);
  const lastCheck = selected ? lastCheckOf(last.run, last.failure, selected.id) : undefined;
  const mark = lastCheck ? lastMark(lastCheck) : undefined;

  const head = (
    <p className="pj">
      <span className="t-title">{name}</span>
      {words.place ? <span className="t-min">{words.place}</span> : null}
    </p>
  );

  const field = (
    <div className={cx('m5', floors.length < 2 && 'm5--one')} ref={setHost}>
      <FloorStaff floors={floors} levels={shownProject.levels} value={floor} onChange={setFloor} />
      <ViewRail onTurn={(d) => view.current?.turn(d)} onZoom={(d) => view.current?.zoom(d)} />
      {settled ? (
        <ModelView
          ref={view}
          project={shownProject}
          shown={shown}
          selected={selected?.id}
          onPick={pick}
          onStep={step}
          {...(selected ? { sight: sightOf(selected, shownProject.levels) } : {})}
          cue={cue}
          onCueStart={() => {
            started.current = performance.now();
            setPhase('cue');
          }}
          onCueEnd={() => {
            markCueSeen(projectId);
            if (started.current === 0 || performance.now() - started.current < CUE_INK_MS) setPhase('still');
          }}
          rest={!pressed}
          leaderTo={side}
          leaderHost={frame}
          unsupported={t('This browser cannot show 3D graphics.', 'यह ब्राउज़र 3D ग्राफ़िक्स नहीं दिखा सकता।')}
          label={t('Design model. Arrow keys step through the parts.', 'डिज़ाइन मॉडल। तीर के बटन से हिस्से बदलें।')}
        />
      ) : null}
      <PartsList parts={parts} onPick={(id) => pick(shownProject.elements.find((e) => e.id === id))} />
    </div>
  );

  // After the cue a part of another kind is drawn in; the first still entry stands at once.
  const entryMotion = phase === 'cue' ? { animate: true, delay: CUE_ENTRY_MS } : phase === 'still' && kindBefore.current !== undefined && selected && kindBefore.current !== selected.kind ? { animate: true } : {};
  const panel = (
    <>
      {phase !== 'still' ? (
        <div className="rows ent-ruling" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} />
          ))}
        </div>
      ) : null}
      <div className="ent-box" aria-live="polite">
        {phase !== 'wait' && selected && lastCheck ? (
          <ScheduleEntry element={selected} last={lastCheck} anchor={side} {...entryMotion} {...(lastCheck.kind === 'finding' && last.run ? { checkPath: paths.check(last.run.id) } : {})} />
        ) : null}
      </div>
      <div className="s5-ans" aria-live="polite">
        {lastCheck?.kind === 'failed' ? failureNotice(lastCheck.failure) : null}
        {healthFailure !== undefined ? failureNotice(healthFailure) : null}
        {askFailure !== undefined ? failureNotice(askFailure) : null}
        {answer ? (
          <>
            {answer.unknown ? <Notice>{t('The data does not hold that.', 'डेटा में यह नहीं है।')}</Notice> : null}
            <Message lang={lang}>{answer.answer}</Message>
          </>
        ) : null}
      </div>
    </>
  );

  const split = selected ? splitLabel(selected.label) : undefined;
  const partTitle = selected && split ? elementName(selected.kind, split.what, lang) : t('3D model', '3D मॉडल');
  const partFloor = selected && split ? whereText(split.where, lang) : name;
  const plateOrNothing = mark ? <Plate n={mark.n} kind={mark.kind} /> : <span className="tt-none" />;
  const cueing = phase !== 'still';
  const foot = (
    <TitleBlock
      back={paths.home}
      title={
        cueing ? (
          <>
            <span className="tt tt-pre">{t('3D model', '3D मॉडल')}</span>
            <span className="tt tt-el">{partTitle}</span>
          </>
        ) : (
          partTitle
        )
      }
      sub={
        cueing ? (
          <>
            <span className="tt tt-pre">{name}</span>
            <span className="tt tt-el">{partFloor}</span>
          </>
        ) : (
          partFloor
        )
      }
      mark={
        cueing ? (
          <>
            <span className="tt-pre tt-mk" aria-hidden="true">
              <Pictogram name="model" />
            </span>
            <span className="tt-el">{plateOrNothing}</span>
          </>
        ) : (
          plateOrNothing
        )
      }
    >
      {live ? <AskRow value={question} onChange={setQuestion} onAsk={ask} busy={asking} /> : null}
    </TitleBlock>
  );

  return <Sheet title={t('3D model', '3D मॉडल')} h1={t(`3D model, ${name}`, `3D मॉडल, ${name}`)} className={cx('s5', phase !== 'still' && 'is-cue', phase === 'cue' && 'cue-go')} head={head} field={field} panel={panel} foot={foot} />;
}
