import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { placeAnchors } from '../../../shared/anchors';
import { buildProject } from '../../../shared/demo';
import { type FrameSpec, frameGrids } from '../../../shared/frame';
import { FIELD_KEYS, type FieldKey } from '../../../shared/reading';
import { fill } from '../../../shared/words';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { rememberProject } from '../lib/project';
import { navigate, paths, useQuery, withQuery } from '../lib/router';
import { forget, recall, remember } from '../lib/session';
import { BLANK_FORM, DRAFT_KEY, type FormGap, type SpecForm, describeError, formOfReading, gapsOf, parseBays, saveBlock, toSpec } from '../lib/specForm';
import { type ReadResult, sampleDrawing } from './DrawingReader';
import { Button, Field, FootBand, Header, Notice, PhonePage, TextButton, WidePage, rupees, useFrame } from './kit';
import { PlanPicker, SheetRows } from './setup/PlanPicker';
import { ReaderStart } from './setup/ReaderStart';
import { ReaderValues } from './setup/ReaderValues';
import { type StageChoice, StandsToday } from './setup/StandsToday';
import { ROW_ORDER, gridEnds, isClean, needed, readerRows } from './setup/reader';
import { toggleSheet } from './setup/plan';
import { NEW_WORDS, PLAN_WORDS, fieldLabel } from './setup/words';
import './setup/project.css';

/** What the reader returned, with the values the person has confirmed; kept so that "needs you" survives a reload. The uploaded file is not kept. */
type Reading = ReadResult & { confirmed: FieldKey[] };

const READING_KEY = 'draftReading';
const TOTAL = ROW_ORDER.length;

function storedForm(): SpecForm {
  const stored = recall<SpecForm>(DRAFT_KEY);
  return stored && Object.keys(BLANK_FORM).every((key) => key in stored) ? stored : BLANK_FORM;
}

function storedReading(): Reading | undefined {
  const stored = recall<Reading>(READING_KEY);
  const ok = stored && typeof stored.model === 'string' && Array.isArray(stored.confirmed) && stored.reading && Array.isArray(stored.reading.fields) && Array.isArray(stored.reading.missing) && Array.isArray(stored.reading.notes);
  return ok ? stored : undefined;
}

/** The thirteen values and the four facts: the gaps that keep the model from being built at all. */
const BUILD_GAPS: ReadonlySet<FormGap> = new Set<FormGap>([...FIELD_KEYS, 'castStoreys', 'brickworkStoreys', 'edgeProtection', 'scaffold']);

/** Make a project from the numbers of a column layout plan: read them from the drawing or type them, place the QR sheets, say what stands today, save. */
export function NewProject() {
  const { t } = useT();
  const frame = useFrame();
  const step = useQuery().get('step') === 'sheets' ? 'sheets' : 'values';

  const [form, setForm] = useState<SpecForm>(storedForm);
  const [read, setRead] = useState<Reading | undefined>(storedReading);
  const [sheet, setSheet] = useState<{ url: string; pdf: boolean }>();
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [failure, setFailure] = useState<unknown>();
  const [sampleFailed, setSampleFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailure, setSaveFailure] = useState<unknown>();
  const [health, setHealth] = useState<Awaited<ReturnType<typeof api.health>>>();

  const formRef = useRef(form);
  formRef.current = form;
  const sheetUrl = useRef<string | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => {
    // The draft of the old page has other fields: it is removed and never read.
    forget('draftProject');
    let alive = true;
    api
      .health()
      .then((h) => alive && setHealth(h))
      .catch(() => undefined);
    return () => {
      alive = false;
      clearInterval(timer.current);
      if (sheetUrl.current) URL.revokeObjectURL(sheetUrl.current);
    };
  }, []);

  const update = (patch: Partial<SpecForm>) => {
    const next = { ...formRef.current, ...patch };
    formRef.current = next;
    setForm(next);
    remember(DRAFT_KEY, next);
  };

  const onFile = async (file: File) => {
    if (busy) return;
    setFailure(undefined);
    setSeconds(0);
    setBusy(true);
    clearInterval(timer.current);
    timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    const url = URL.createObjectURL(file);
    try {
      const r = await api.readDrawing(file);
      update(formOfReading(formRef.current, r.reading));
      const next: Reading = { ...r, confirmed: [] };
      setRead(next);
      remember(READING_KEY, next);
      if (sheetUrl.current) URL.revokeObjectURL(sheetUrl.current);
      sheetUrl.current = url;
      setSheet({ url, pdf: file.type === 'application/pdf' });
    } catch (e) {
      URL.revokeObjectURL(url);
      setFailure(e);
    } finally {
      clearInterval(timer.current);
      setBusy(false);
    }
  };

  const onConfirm = (key: FieldKey) => {
    if (!read || read.confirmed.includes(key)) return;
    const next = { ...read, confirmed: [...read.confirmed, key] };
    setRead(next);
    remember(READING_KEY, next);
  };

  const onSample = () => {
    setSampleFailed(false);
    sampleDrawing().catch(() => setSampleFailed(true));
  };

  const rows = readerRows(read?.reading);
  const need = needed(rows, form, new Set(read?.confirmed));
  const gaps = gapsOf(form);
  const ends = gridEnds(form.baysX, form.baysZ);
  const label = (key: FieldKey) => t(...fieldLabel(key, ends));

  // The plan of the bays needs only the two bay fields.
  const grid = useMemo(() => {
    try {
      return frameGrids({ baysX: parseBays(form.baysX, ''), baysZ: parseBays(form.baysZ, '') } as FrameSpec);
    } catch {
      return undefined;
    }
  }, [form.baysX, form.baysZ]);
  const firstBadBay = (['baysX', 'baysZ'] as const).find((key) => {
    try {
      parseBays(form[key], '');
      return false;
    } catch {
      return true;
    }
  });

  // The model is built the way the server builds it, once every value and fact is there.
  const preview = useMemo<{ spec: FrameSpec } | { problem: string } | undefined>(() => {
    if (gaps.some((g) => BUILD_GAPS.has(g))) return undefined;
    try {
      const spec = toSpec(form);
      buildProject('preview', form.name || 'Preview', form.place, '', spec, placeAnchors(spec, form.anchors));
      return { spec };
    } catch (e) {
      return { problem: describeError(e) };
    }
  }, [form]); // eslint-disable-line react-hooks/exhaustive-deps
  const problem = preview && 'problem' in preview ? preview.problem : undefined;
  const block = saveBlock(form, need, problem);

  const shown = step === 'sheets' && grid ? 'sheets' : 'values';
  useEffect(() => {
    if (step === 'sheets' && !grid) navigate(paths.newProject, true);
  }, [step, grid]);

  const save = async () => {
    if (saving || block || !preview || !('spec' in preview)) return;
    setSaving(true);
    setSaveFailure(undefined);
    try {
      const project = await api.createProject({ name: form.name.trim(), place: form.place.trim(), spec: preview.spec, anchors: form.anchors });
      rememberProject({ id: project.id, name: project.name });
      forget(DRAFT_KEY);
      forget(READING_KEY);
      navigate(paths.sheets(project.id));
    } catch (e) {
      setSaveFailure(e);
    } finally {
      setSaving(false);
    }
  };

  if (saveFailure !== undefined && !(saveFailure instanceof ApiFailure)) throw saveFailure;

  const head = read?.reading.title.trim() ? read.reading.title : form.name.trim() ? form.name : t(...NEW_WORDS.title);
  const clean = read !== undefined && isClean(read.reading);

  const needSub = (): string | undefined => {
    if (need.length === 1) return t(...NEW_WORDS.stillNeedOne);
    if (need.length > 1) return fill(t(...NEW_WORDS.stillNeed), { n: need.length });
    return undefined;
  };

  const gapWords = (gap: FormGap): string => {
    switch (gap) {
      case 'name':
        return t(...NEW_WORDS.name);
      case 'castStoreys':
        return t(...PLAN_WORDS.cast);
      case 'brickworkStoreys':
        return t(...PLAN_WORDS.brick);
      case 'edgeProtection':
        return t(...PLAN_WORDS.edge);
      case 'scaffold':
        return t(...PLAN_WORDS.scaffold);
      case 'anchors':
        return t(...PLAN_WORDS.press);
      default:
        return label(gap);
    }
  };

  /** What the blocked save says, first match wins. */
  const saveSub = (): string | undefined => {
    if (!block) return undefined;
    if (block.key === 'need') return needSub();
    if (block.key === 'problem') return t(...NEW_WORDS.notBuilding);
    return gapWords(block.key);
  };

  // Step 1: the button to the plan. The plan can be drawn once the two bay fields are numbers; a value that only needs a confirmation does not stop it.
  const toSheets = withQuery(paths.newProject, { step: 'sheets' });
  const nextSub = grid ? needSub() : firstBadBay ? label(firstBadBay) : undefined;
  const nextButton = (kind: 'main' | 'paper') => (
    <Button kind={kind} to={toSheets} blocked={!grid} sub={nextSub}>
      {t(...NEW_WORDS.next)}
    </Button>
  );

  const startPart = (
    <ReaderStart noModel={health !== undefined && health.mode !== 'live'} busy={busy} seconds={seconds} failure={failure} sheet={sheet} onFile={onFile} onSample={onSample} sampleFailed={sampleFailed} />
  );

  // The page's one heading. Until a drawing has been read there is no sentence to head the page with, and the design draws
  // none, so the heading is the page's own name, kept for a screen reader only (`.rd-title`).
  const pageName = <h1 className="rd-title">{t(...NEW_WORDS.title)}</h1>;
  const headline = (): ReactNode => {
    if (!read) return pageName;
    const { reading } = read;
    if (reading.fields.length === 0) {
      const note = reading.notes[0];
      return (
        <>
          {pageName}
          {note === undefined ? null : (
            <Notice>
              <span lang="en">{note}</span>
            </Notice>
          )}
        </>
      );
    }
    if (need.length > 1) return <h1 className="rd-head">{fill(t(...NEW_WORDS.need), { n: need.length, total: TOTAL })}</h1>;
    if (need.length === 1) return <h1 className="rd-head">{fill(t(...NEW_WORDS.needOne), { total: TOTAL })}</h1>;
    return <h1 className="rd-head">{fill(t(...NEW_WORDS.read), { n: reading.fields.length, total: TOTAL }) + (clean ? ` ${t(...NEW_WORDS.chains)}` : '')}</h1>;
  };

  const valuesList = <ReaderValues reading={read?.reading} values={form} confirmed={new Set(read?.confirmed)} onChange={(key, value) => update({ [key]: value })} onConfirm={onConfirm} />;

  const runLine = read ? <p className="q">{fill(t(...NEW_WORDS.run), { model: read.model, s: Math.round(read.seconds), inr: rupees(read.costInr) })}</p> : null;
  const unsaved = <p>{t(...NEW_WORDS.unsaved)}</p>;

  // Step 2: the plan, the sheet rows, the name and place, and what stands today.
  const plan = (maxWidth?: number) =>
    grid ? (
      <>
        <h1 className="pj-title">{t(...NEW_WORDS.next)}</h1>
        <PlanPicker gridX={grid.gridX} gridZ={grid.gridZ} anchors={form.anchors} {...(maxWidth !== undefined ? { maxWidth } : {})} onToggle={(n) => update({ anchors: toggleSheet(form.anchors, n) })} />
        <SheetRows anchors={form.anchors} onChange={(i, patch) => update({ anchors: form.anchors.map((a, k) => (k === i ? { ...a, ...patch } : a)) })} />
      </>
    ) : null;

  const storeys = Number(form.storeys);
  const stage: StageChoice = { cast: form.castStoreys, brick: form.brickworkStoreys, columnsAbove: form.columnsAbove, edge: form.edgeProtection, scaffold: form.scaffold };
  const onStage = (patch: Partial<StageChoice>) => {
    const next: Partial<SpecForm> = {};
    if (patch.cast !== undefined) next.castStoreys = patch.cast;
    if (patch.brick !== undefined) next.brickworkStoreys = patch.brick;
    if (patch.columnsAbove !== undefined) next.columnsAbove = patch.columnsAbove;
    if (patch.edge !== undefined) next.edgeProtection = patch.edge;
    if (patch.scaffold !== undefined) next.scaffold = patch.scaffold;
    update(next);
  };
  const fields = (
    <>
      <div className="pj-form">
        <Field className="full" label={t(...NEW_WORDS.name)}>
          <input value={form.name} maxLength={80} autoComplete="off" onChange={(e) => update({ name: e.target.value })} />
        </Field>
        <Field className="full" label={t(...NEW_WORDS.place)}>
          <input value={form.place} maxLength={80} autoComplete="off" onChange={(e) => update({ place: e.target.value })} />
        </Field>
      </div>
      <h2 className="pj-side-title">{t(...PLAN_WORDS.today)}</h2>
      <StandsToday storeys={Number.isInteger(storeys) && storeys >= 1 && storeys <= 8 ? storeys : 0} value={stage} onChange={onStage} />
    </>
  );

  const saveNotices = (
    <>
      {problem !== undefined ? (
        <Notice alert>
          <span lang="en">{problem}</span>
        </Notice>
      ) : null}
      {saveFailure instanceof ApiFailure ? (
        saveFailure.status === 0 ? (
          <Notice alert>{t(...NEW_WORDS.noConnection)}</Notice>
        ) : (
          <Notice alert>
            <span lang="en">{saveFailure.message}</span>
          </Notice>
        )
      ) : null}
    </>
  );
  const saveButton = (
    <Button onClick={save} blocked={saving || block !== undefined} sub={saveSub()}>
      {saving ? t(...NEW_WORDS.saving) : t(...NEW_WORDS.save)}
    </Button>
  );

  if (frame === 'phone') {
    if (shown === 'values') {
      return (
        <PhonePage title={t(...NEW_WORDS.title)} header={<Header project={head} />} foot={<FootBand main={nextButton('main')} />}>
          <form className="rd-form" onSubmit={(e) => e.preventDefault()} noValidate>
            {startPart}
            {headline()}
            {valuesList}
            <div className="rd-foot">
              {clean ? <p>{t(...NEW_WORDS.compare)}</p> : null}
              {runLine}
              {unsaved}
            </div>
          </form>
        </PhonePage>
      );
    }
    const column = typeof window === 'undefined' ? 328 : Math.min(window.innerWidth, 560) - 32;
    return (
      <PhonePage
        title={t(...NEW_WORDS.sheets)}
        header={<Header project={head} />}
        foot={<FootBand main={saveButton} other={<Button kind="alt" to={paths.newProject}>{t(...NEW_WORDS.back)}</Button>} />}
      >
        <form className="rd-form" onSubmit={(e) => e.preventDefault()} noValidate>
          {plan(column)}
          {fields}
          <div className="rd-foot">
            <p>{t(...NEW_WORDS.link)}</p>
            {saveNotices}
            {unsaved}
          </div>
        </form>
      </PhonePage>
    );
  }

  if (shown === 'values') {
    return (
      <WidePage
        title={t(...NEW_WORDS.title)}
        className="rd"
        pic={
          <>
            <Header project={head} />
            {startPart}
          </>
        }
      >
        <form className="rd-form" onSubmit={(e) => e.preventDefault()} noValidate>
          {headline()}
          {valuesList}
          <div className="rd-foot">
            {clean ? <p>{t(...NEW_WORDS.compare)}</p> : null}
            <div className="rd-act">
              {nextButton(read ? 'main' : 'paper')}
              <div>
                {runLine}
                {unsaved}
              </div>
            </div>
          </div>
        </form>
      </WidePage>
    );
  }

  return (
    <WidePage title={t(...NEW_WORDS.sheets)} className="rd pj" pic={<><Header project={head} />{plan()}</>}>
      <form className="rd-form" onSubmit={(e) => e.preventDefault()} noValidate>
        {fields}
        <div className="rd-foot">
          <p>{t(...NEW_WORDS.link)}</p>
          {saveNotices}
          <div className="rd-act">
            {saveButton}
            <div>
              <TextButton to={paths.newProject}>{t(...NEW_WORDS.back)}</TextButton>
              {unsaved}
            </div>
          </div>
        </div>
      </form>
    </WidePage>
  );
}
