import { useEffect, useMemo, useRef, useState } from 'react';
import { placeAnchors } from '../../../../shared/anchors';
import { buildProject } from '../../../../shared/demo';
import { type FrameSpec, frameGrids } from '../../../../shared/frame';
import { FIELD_KEYS, type FieldKey } from '../../../../shared/reading';
import { api } from '../../lib/api';
import { rememberProject } from '../../lib/project';
import { navigate, paths } from '../../lib/router';
import { forget, recall, remember } from '../../lib/session';
import { BLANK_FORM, DRAFT_KEY, type FormGap, MAX_STOREYS, type SpecForm, addBay, asDrawn, bayFigures, baysText, describeError, formOfReading, gapsOf, parseBays, removeBay, saveBlock, storeysDrawn, toSpec } from '../../lib/specForm';
import { type ReadResult, sampleDrawing } from '../DrawingReader';
import { REVEAL_MS, boxed, drawingBlock, figId, touch } from './figures';
import { type Chain, chainOf, needed, readerRows } from './reader';

/** What the reader returned, with the values the person has confirmed; kept so that "needs you" survives a reload. The uploaded file is not kept. */
export type Reading = ReadResult & { confirmed: FieldKey[] };

export const READING_KEY = 'draftReading';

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

export type BayKey = 'baysX' | 'baysZ';

/** The state and the rules of the new project page. The page draws; this decides. */
export function useNewProject() {
  const [form, setForm] = useState<SpecForm>(storedForm);
  const [read, setRead] = useState<Reading | undefined>(storedReading);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const [sampleFailed, setSampleFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailure, setSaveFailure] = useState<unknown>();
  const [health, setHealth] = useState<Awaited<ReturnType<typeof api.health>>>();
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set());
  const [reveal, setReveal] = useState(false);

  const formRef = useRef(form);
  formRef.current = form;
  const readRef = useRef(read);
  readRef.current = read;
  const touchedRef = useRef(touched);
  touchedRef.current = touched;
  const revealTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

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
      clearTimeout(revealTimer.current);
    };
  }, []);

  const update = (patch: Partial<SpecForm>) => {
    const next = { ...formRef.current, ...patch };
    formRef.current = next;
    setForm(next);
    remember(DRAFT_KEY, next);
  };

  const onConfirm = (key: FieldKey) => {
    const r = readRef.current;
    if (!r || r.confirmed.includes(key)) return;
    const next = { ...r, confirmed: [...r.confirmed, key] };
    readRef.current = next;
    setRead(next);
    remember(READING_KEY, next);
  };

  const onTouch = (id: string) => {
    const r = readRef.current;
    const out = touch(id, r?.reading, formRef.current, new Set(r?.confirmed), touchedRef.current);
    touchedRef.current = out.touched;
    setTouched(out.touched);
    if (out.confirm) onConfirm(out.confirm);
  };

  const onFile = async (file: File) => {
    if (busy) return;
    setFailure(undefined);
    setBusy(true);
    try {
      const r = await api.readDrawing(file);
      update(formOfReading(formRef.current, r.reading));
      const next: Reading = { ...r, confirmed: [] };
      readRef.current = next;
      setRead(next);
      remember(READING_KEY, next);
      touchedRef.current = new Set();
      setTouched(touchedRef.current);
      setReveal(true);
      clearTimeout(revealTimer.current);
      revealTimer.current = setTimeout(() => setReveal(false), REVEAL_MS);
    } catch (e) {
      setFailure(e);
    } finally {
      setBusy(false);
    }
  };

  const onSample = () => {
    setSampleFailed(false);
    sampleDrawing().catch(() => setSampleFailed(true));
  };

  // The bays, one figure a bay.
  const setBay = (key: BayKey, index: number, value: string) => {
    const figs = bayFigures(formRef.current[key]);
    figs[index] = value;
    update({ [key]: baysText(figs) });
  };
  const addBayTo = (key: BayKey) => update({ [key]: addBay(formRef.current[key]) });
  const removeBayFrom = (key: BayKey) => update({ [key]: removeBay(formRef.current[key]) });

  // The storeys: pressing plus or minus states the count; the query key says the count drawn is right.
  const setStoreys = (count: number) => {
    update({ storeys: String(Math.min(MAX_STOREYS, Math.max(1, Math.round(count)))) });
    onTouch(figId('storeys'));
  };
  const seenStoreys = () => setStoreys(storeysDrawn(formRef.current));

  // `need` and `boxed` read the form as stored: a storey count the drawing did not give is empty there.
  const stated = asDrawn(form);
  const confirmed = new Set<FieldKey>(read?.confirmed);
  const rows = readerRows(read?.reading);
  const need = needed(rows, form, confirmed);
  const boxedIds = boxed(read?.reading, form, confirmed, touched);
  const drawingGap = drawingBlock(form, boxedIds);

  // The plan of the bays needs only the two bay fields.
  const grid = useMemo(() => {
    try {
      return frameGrids({ baysX: parseBays(form.baysX, ''), baysZ: parseBays(form.baysZ, '') } as FrameSpec);
    } catch {
      return undefined;
    }
  }, [form.baysX, form.baysZ]);

  // The model is built the way the server builds it, once every value and fact is there.
  const preview = useMemo<{ spec: FrameSpec } | { problem: string } | undefined>(() => {
    if (gapsOf(stated).some((g) => BUILD_GAPS.has(g))) return undefined;
    try {
      const spec = toSpec(stated);
      buildProject('preview', stated.name || 'Preview', stated.place, '', spec, placeAnchors(spec, stated.anchors));
      return { spec };
    } catch (e) {
      return { problem: describeError(e) };
    }
  }, [form]); // eslint-disable-line react-hooks/exhaustive-deps
  const problem = preview && 'problem' in preview ? preview.problem : undefined;
  const block = saveBlock(stated, need, problem);

  // A string that does not add up to the overall figure printed on the sheet, as the reader found it; drawn until every figure of it has been touched.
  const openChains: { key: BayKey; chain: Chain & { overall: number } }[] = (['baysX', 'baysZ'] as const).flatMap((key) => {
    if (confirmed.has(key)) return [];
    const field = read?.reading.fields.find((f) => f.key === key);
    const chain = field ? chainOf(field) : undefined;
    return chain && chain.overall !== undefined && chain.gap !== 0 ? [{ key, chain: { ...chain, overall: chain.overall } }] : [];
  });

  const save = async () => {
    if (saving || block || !preview || !('spec' in preview)) return;
    setSaving(true);
    setSaveFailure(undefined);
    try {
      const project = await api.createProject({ name: stated.name.trim(), place: stated.place.trim(), spec: preview.spec, anchors: stated.anchors });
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

  return {
    form,
    read,
    busy,
    failure,
    sampleFailed,
    saving,
    saveFailure,
    noModel: health !== undefined && health.mode !== 'live',
    baysX: bayFigures(form.baysX),
    baysZ: bayFigures(form.baysZ),
    storeys: storeysDrawn(form),
    boxedIds,
    reveal,
    grid,
    problem,
    block,
    drawingGap,
    openChains,
    update,
    setBay,
    addBay: addBayTo,
    removeBay: removeBayFrom,
    setStoreys,
    seenStoreys,
    onFile,
    onSample,
    onTouch,
    save,
  };
}

export type NewProjectState = ReturnType<typeof useNewProject>;
