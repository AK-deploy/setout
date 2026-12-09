import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import type { Answer, CheckRun, Health } from '../../../shared/api';
import type { BuildingElement } from '../../../shared/types';
import { WORDS, elementName, splitLabel, whereText } from '../../../shared/words';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { useProject } from '../lib/project';
import { navigate, paths, useQuery, withQuery } from '../lib/router';
import { recall } from '../lib/session';
import { Button, CaptionBand, Field, FailureState, FootBand, Header, LoadingState, More, NotFoundState, Notice, PhonePage, Said, StatePage, TextButton, WidePage, useFrame } from './kit';
import { ModelView } from './ModelView';
import { FloorControl } from './setup/FloorControl';
import { floorsOf, lastCheckOf, lastCheckWords, onFloor, panelRows, propLabel } from './setup/element';
import './setup/shell.css';

/** The element the address names (`?el=`), or none: an id that is not in the project picks nothing. */
export function pickedFromAddress(elements: readonly BuildingElement[], el: string | null | undefined): BuildingElement | undefined {
  if (!el) return undefined;
  return elements.find((e) => e.id === el);
}

type Last = { run?: CheckRun; failure?: unknown };
type Answered = Answer & { model: string };

/** The design model drawn plain: turn it, tap an element for its data and what the last check said, ask a question. */
export function Viewer({ projectId }: { projectId: string }) {
  const { t, w, lang } = useT();
  const frame = useFrame();
  const loaded = useProject(projectId);
  const query = useQuery();
  const [floor, setFloor] = useState<number | 'all'>('all');
  const [last, setLast] = useState<Last>({});
  const [health, setHealth] = useState<Health>();
  const [healthFailure, setHealthFailure] = useState<unknown>();
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<Answered>();
  const [askFailure, setAskFailure] = useState<unknown>();
  // A failure that is not the server's answer is thrown again, from render, so the error boundary shows it.
  const [crash, setCrash] = useState<unknown>();
  if (crash !== undefined) throw crash;

  const keepFailure = useCallback((set: (failure: unknown) => void) => (e: unknown) => {
    if (e instanceof ApiFailure) set(e);
    else setCrash(e);
  }, []);

  useEffect(() => {
    const stored = recall<{ id: string; projectId: string }>('lastRun');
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
  }, [projectId, keepFailure]);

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
  const selected = project ? pickedFromAddress(project.elements, query.get('el')) : undefined;
  const selectedId = selected?.id;

  // The question and its answer belong to the element they were asked about.
  useEffect(() => {
    setQuestion('');
    setAnswer(undefined);
    setAskFailure(undefined);
  }, [selectedId]);

  const shown = useMemo(() => onFloor(floor), [floor]);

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
  const canAsk = Boolean(selected) && live;
  const tooShort = question.trim().length < 2;

  const pick = (element: BuildingElement | undefined) => navigate(withQuery(paths.model(shownProject.id), { el: element?.id }), true, true);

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

  const drawing = (
    <>
      {last.run?.mode === 'standin' ? <Notice className="sh-nomodel">{`${w(WORDS.noModelHead)} ${w(WORDS.noModelRest)}`}</Notice> : null}
      <figure className="sh-fig">
        <div className="sh-canvas">
          <ModelView
            project={shownProject}
            shown={shown}
            selected={selected?.id}
            onPick={pick}
            unsupported={t('This browser cannot show 3D graphics.', 'यह ब्राउज़र 3D ग्राफ़िक्स नहीं दिखा सकता।')}
            label={t('3D design model. Drag to turn, scroll to zoom, tap an element.', '3D डिज़ाइन मॉडल। घुमाने के लिए खींचें, ज़ूम के लिए स्क्रॉल करें, किसी हिस्से पर टैप करें।')}
          />
        </div>
        <figcaption>
          <CaptionBand lines={[t('Design model, not a photo. Not to scale.', 'डिज़ाइन मॉडल, फ़ोटो नहीं। स्केल पर नहीं।')]} />
        </figcaption>
      </figure>
      <FloorControl floors={floorsOf(shownProject.elements)} value={floor} onChange={setFloor} />
    </>
  );

  const title = t('Model', 'मॉडल');
  let panel: ReactNode;
  if (!selected) {
    // Until an element is picked the page has no name to show, and the design draws none: its one heading is the page's own
    // name, kept for a screen reader only (`.sh-title`). A picked element's name is the heading after that.
    panel = (
      <>
        <h1 className="sh-title">{title}</h1>
        <p className="q sh-el-head">{t('Tap an element on the model to see its schedule data.', 'किसी हिस्से का शेड्यूल देखने के लिए मॉडल पर उस पर टैप करें।')}</p>
      </>
    );
  } else {
    const { what, where } = splitLabel(selected.label);
    const rows = panelRows(selected);
    const label = (key: string) => propLabel(key, lang);
    const lastCheck = lastCheckOf(last.run, last.failure, selected.id);
    const words = lastCheckWords(lastCheck);
    const fields = answer ? answer.cited.map(label).join(', ') : '';
    let question$: ReactNode = null;
    if (healthFailure !== undefined) question$ = failureNotice(healthFailure);
    else if (health && !live) question$ = <Notice>{w(WORDS.noModelHead)}</Notice>;
    else if (live)
      question$ = (
        <Field className="sh-ask" label={t('Ask about this element', 'इस एलिमेंट के बारे में पूछें')}>
          <input
            type="text"
            value={question}
            maxLength={300}
            enterKeyHint="send"
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                ask();
              }
            }}
          />
        </Field>
      );
    panel = (
      <>
        <div className="sh-el-head">
          <h1 className="name">{elementName(selected.kind, what, lang)}</h1>
          <p className="q">{whereText(where, lang)}</p>
        </div>
        <dl className="sh-dl">
          {rows.first.map(([key, value]) => (
            <Fragment key={key}>
              <dt>{label(key)}</dt>
              <dd>{value}</dd>
            </Fragment>
          ))}
        </dl>
        {rows.rest.length > 0 ? <More summary={t('More schedule data', 'शेड्यूल का बाक़ी डेटा')} rows={rows.rest.map(([key, value]) => [label(key), value] as const)} /> : null}
        <p className="q">{t('Last check', 'पिछली जाँच')}</p>
        {lastCheck.kind === 'failed' ? failureNotice(lastCheck.failure) : words ? <p className="sh-last">{words[lang === 'hi' ? 1 : 0]}</p> : null}
        {lastCheck.kind === 'finding' && last.run ? <TextButton to={paths.check(last.run.id)}>{t('Open the check', 'जाँच खोलें')}</TextButton> : null}
        {question$}
        <div className="sh-ans" aria-live="polite">
          {askFailure !== undefined ? failureNotice(askFailure) : null}
          {answer ? (
            <>
              {answer.unknown ? <p>{t('The data does not hold that.', 'डेटा में यह नहीं है।')}</p> : null}
              <Said who={`${answer.model}:`} quote lang={lang}>
                {answer.answer}
              </Said>
              {answer.cited.length > 0 ? <span className="q">{t(`Used: ${fields}`, `इस्तेमाल हुआ: ${fields}`)}</span> : null}
            </>
          ) : null}
        </div>
      </>
    );
  }

  const askButton = (
    <Button onClick={ask} blocked={asking || tooShort} sub={asking ? t('Asking…', 'पूछ रहे हैं…') : undefined}>
      {t('Ask', 'पूछें')}
    </Button>
  );
  const header = <Header project={shownProject.name} place={shownProject.place} />;

  if (frame === 'wide')
    return (
      <WidePage title={title} className="sh-model" pic={drawing} act={canAsk ? askButton : undefined}>
        {header}
        <div className="gut sh-panel">{panel}</div>
      </WidePage>
    );
  return (
    <PhonePage title={title} header={header} foot={canAsk ? <FootBand main={askButton} /> : undefined}>
      {drawing}
      <div className="gut sh-panel">{panel}</div>
    </PhonePage>
  );
}
