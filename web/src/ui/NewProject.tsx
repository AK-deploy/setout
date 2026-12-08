import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { FACE_WORDS, placeAnchors } from '../../../shared/anchors';
import type { AnchorPlacement } from '../../../shared/api';
import { buildProject } from '../../../shared/demo';
import { type FrameSpec, type ScaffoldFace, frameGrids, node } from '../../../shared/frame';
import type { FieldKey } from '../../../shared/reading';
import type { Project } from '../../../shared/types';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { Link, navigate } from '../lib/router';
import { recall, remember } from '../lib/session';
import { BLANK_FORM, type SpecForm, describeError, toSpec } from '../lib/specForm';
import { ActionBar } from './ActionBar';
import { DrawingUpload, ReadingTable, type ReadResult, downloadDrawing } from './DrawingReader';
import { ModelView } from './ModelView';
import { Figure } from './Provenance';
import { Notice } from './bits';

interface Mine {
  id: string;
  name: string;
}

type StepState = 'done' | 'now' | 'todo';

const STEP_IDS = ['np-step-1', 'np-step-2', 'np-step-3'] as const;

/** A tick for a finished step, drawn in the disc. */
function Tick() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="miter" aria-hidden="true" focusable="false">
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  );
}

/** The step numeral: outlined while pending, filled with a tick when done. The word `Now` is beside the current one. */
function Disc({ n, state }: { n: number; state: StepState }) {
  return (
    <span className={`np-disc ${state}`} aria-hidden="true">
      {state === 'done' ? <Tick /> : n}
    </span>
  );
}

/** One label over a control, with the unit as a mono suffix inside the right edge. */
function Field({ label, unit, wide, children }: { label: ReactNode; unit?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span>{label}</span>
      {unit ? (
        <span className="input-unit">
          {children}
          <span className="unit mono">{unit}</span>
        </span>
      ) : (
        children
      )}
    </label>
  );
}

/** A group is an h3 over a 2 px ruled block, not a box with a legend on its edge. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="np-group" role="group" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {children}
    </div>
  );
}

/** Make a project from the numbers on a structural drawing: no BIM model, no file to upload. */
export function NewProject() {
  const { t } = useT();
  const [form, setForm] = useState<SpecForm>(() => recall<SpecForm>('draftProject') ?? BLANK_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [reading, setReading] = useState<ReadResult>();
  const [pressed, setPressed] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const mine = recall<Mine[]>('projects') ?? [];
  const nameField = useRef<HTMLInputElement>(null);
  const problemBox = useRef<HTMLDivElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const saveError = useRef<HTMLDivElement>(null);

  const update = (patch: Partial<SpecForm>) => {
    const next = { ...form, ...patch };
    setForm(next);
    remember('draftProject', next);
  };
  const text = (key: keyof SpecForm) => ({ value: form[key] as string, onChange: (e: { target: { value: string } }) => update({ [key]: e.target.value } as Partial<SpecForm>) });
  const tick = (key: keyof SpecForm) => ({ checked: form[key] as boolean, onChange: (e: { target: { checked: boolean } }) => update({ [key]: e.target.checked } as Partial<SpecForm>) });

  // The preview is the same generator the server runs, so what is shown is what is saved.
  const preview = useMemo<{ project?: Project; spec?: FrameSpec; problem?: string; nodes: string[] }>(() => {
    try {
      const spec = toSpec(form);
      const { gridX, gridZ } = frameGrids(spec);
      const nodes = gridZ.flatMap((_, iz) => gridX.map((_x, ix) => node(ix, iz)));
      const anchors = placeAnchors(spec, form.anchors.filter((a) => nodes.includes(a.node)));
      return { project: buildProject('preview', form.name || 'Preview', form.place, '', spec, anchors), spec, nodes };
    } catch (e) {
      return { problem: describeError(e), nodes: [] };
    }
  }, [form]);

  const setAnchor = (i: number, patch: Partial<AnchorPlacement>) => update({ anchors: form.anchors.map((a, k) => (k === i ? { ...a, ...patch } : a)) });

  const nameBad = form.name.trim().length < 2;
  const showName = pressed && nameBad;
  const showProblem = pressed && Boolean(preview.problem);

  // After a press that finds a problem, focus goes to the first one. A tick, not the state, so a second press focuses again.
  useEffect(() => {
    if (focusTick === 0) return;
    if (nameBad) nameField.current?.focus();
    else if (preview.problem) problemBox.current?.focus();
  }, [focusTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (busy) return;
    setError(undefined);
    setPressed(true);
    if (nameBad || preview.problem) {
      setFocusTick((n) => n + 1);
      return;
    }
    let spec: FrameSpec;
    try {
      spec = toSpec(form);
    } catch (err) {
      setError(describeError(err));
      return;
    }
    setBusy(true);
    try {
      const project = await api.createProject({ name: form.name.trim(), place: form.place.trim(), spec, anchors: form.anchors });
      remember('projects', [{ id: project.id, name: project.name }, ...mine].slice(0, 20));
      navigate(`/sheets/${project.id}`);
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : t('The project could not be saved.', 'प्रोजेक्ट सहेजा नहीं जा सका।'));
      requestAnimationFrame(() => saveError.current?.focus());
    } finally {
      setBusy(false);
    }
  };

  // Where the person is: step 1 until a drawing is read or the values are typed, then the values, then the sheets.
  const touched = JSON.stringify(form) !== JSON.stringify(BLANK_FORM);
  const hasReading = Boolean(reading && reading.reading.fields.length > 0);
  const valuesOk = !nameBad && !preview.problem;
  const state1: StepState = hasReading ? 'done' : !touched ? 'now' : 'todo';
  const state2: StepState = state1 === 'now' ? 'todo' : valuesOk ? 'done' : 'now';
  const state3: StepState = state1 !== 'now' && state2 === 'done' ? 'now' : 'todo';

  const total = reading ? reading.reading.fields.length + reading.reading.missing.length : 0;
  const toCheck = reading ? reading.reading.fields.filter((f) => f.trust === 'unsure').length + reading.reading.missing.length : 0;
  const line1 = reading
    ? hasReading
      ? t(`${reading.reading.fields.length} of ${total} values read, ${toCheck} to check`, `${total} में से ${reading.reading.fields.length} मान पढ़े गए, ${toCheck} जाँचने हैं`)
      : t('Nothing could be read from this drawing. Type the values in step 2.', 'इस ड्रॉइंग से कुछ पढ़ा नहीं जा सका। मान चरण 2 में ख़ुद भरें।')
    : t('No drawing read yet. You can also type the values in step 2.', 'अभी कोई ड्रॉइंग नहीं पढ़ी गई। आप मान चरण 2 में ख़ुद भी भर सकते हैं।');
  const line2 = t('Nothing is saved until you press “Save and get the QR sheets”.', '“सहेजें और QR शीट पाएँ” दबाने तक कुछ सहेजा नहीं जाता।');
  const sheetCount = form.anchors.length;
  const line3 = t(`${sheetCount} ${sheetCount === 1 ? 'sheet' : 'sheets'} to print, each fixed to a cast column.`, `छापने के लिए ${sheetCount} शीट, हर एक ढले हुए कॉलम पर लगेगी।`);

  const steps: { id: string; title: string; state: StepState }[] = [
    { id: STEP_IDS[0], title: t('Read the drawing', 'ड्रॉइंग पढ़ें'), state: state1 },
    { id: STEP_IDS[1], title: t('Check the values', 'मान जाँचें'), state: state2 },
    { id: STEP_IDS[2], title: t('QR sheets', 'QR शीट'), state: state3 },
  ];

  const go = (id: string) => {
    const h = document.getElementById(`${id}-title`);
    h?.scrollIntoView({ block: 'start' });
    h?.focus({ preventScroll: true });
  };

  // When a drawing has just been read the values are the next thing to do.
  const reads = useRef(0);
  useEffect(() => {
    if (reading && reading.reading.fields.length > 0 && reads.current !== 0) go(STEP_IDS[1]);
    reads.current += 1;
  }, [reading]);

  const stepHead = (n: number, id: string, title: string, line: string, state: StepState) => (
    <div className="np-head">
      <Disc n={n} state={state} />
      <div className="np-head-text">
        <h2 id={`${id}-title`} tabIndex={-1}>
          {title}
          {state === 'now' && <span className="np-now">{t('Now', 'अभी')}</span>}
        </h2>
        <p className="np-line">{line}</p>
      </div>
    </div>
  );

  return (
    <main className="np">
      <header className="np-intro">
        <h1>{t('Your project', 'आपका प्रोजेक्ट')}</h1>
        <p className="np-lead">{t('No 3D model needed. The building is made from what your structural drawings say: read them in, or type them in. Sizes are in millimetres.', '3D मॉडल की ज़रूरत नहीं। इमारत आपकी ढाँचे की ड्रॉइंग में लिखी बातों से बनती है: उन्हें पढ़वा लें या ख़ुद भरें। नाप मिलीमीटर में हैं।')}</p>
      </header>

      <nav className="np-steps" aria-label={t('Steps', 'चरण')}>
        <ol>
          {steps.map((s, i) => (
            <li key={s.id}>
              <button type="button" className={`np-step ${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined} onClick={() => go(s.id)}>
                <Disc n={i + 1} state={s.state} />
                <span className="np-step-text">
                  <span className="np-step-title">{s.title}</span>
                  {s.state === 'now' && <span className="np-step-now">{t('Now', 'अभी')}</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className="np-section" id={STEP_IDS[0]} aria-labelledby={`${STEP_IDS[0]}-title`}>
        {stepHead(1, STEP_IDS[0], steps[0]?.title ?? '', line1, state1)}
        <DrawingUpload
          onResult={setReading}
          onApply={(values: Partial<Record<FieldKey, string>>, title: string) => {
            const patch: Partial<SpecForm> = { ...values };
            if (title && form.name.trim() === '') patch.name = title.slice(0, 80);
            update(patch);
          }}
        />
      </section>

      <form className="np-form" onSubmit={(e) => e.preventDefault()} noValidate>
        <section className="np-section" id={STEP_IDS[1]} aria-labelledby={`${STEP_IDS[1]}-title`}>
          {stepHead(2, STEP_IDS[1], steps[1]?.title ?? '', line2, state2)}

          {(showName || showProblem) && (
            <div className="np-summary" role="alert" tabIndex={-1} ref={summary}>
              <p className="np-summary-title">
                <strong>{t('Fix this:', 'यह ठीक करें:')}</strong> {t('Something stops the project from being saved.', 'कुछ ऐसा है जिससे प्रोजेक्ट सहेजा नहीं जा सकता।')}
              </p>
              <ul>
                {showName && (
                  <li>
                    <button type="button" className="link" onClick={() => nameField.current?.focus()}>
                      {t('Project name', 'प्रोजेक्ट का नाम')}
                    </button>
                  </li>
                )}
                {showProblem && (
                  <li>
                    <button type="button" className="link" onClick={() => problemBox.current?.focus()}>
                      {t('The numbers do not make a building', 'ये आँकड़े इमारत नहीं बनाते')}
                    </button>
                  </li>
                )}
              </ul>
            </div>
          )}

          {reading && <ReadingTable result={reading} onCorrect={(key, value) => update({ [key]: value } as Partial<SpecForm>)} />}

          <div className="np-problem" tabIndex={-1} ref={problemBox}>
            {preview.problem && <Notice tone="warn">{preview.problem}</Notice>}
          </div>

          <Group title={t('Name and place', 'नाम और जगह')}>
            <div className="np-grid">
              <div className="field-wrap wide">
                <label className="field">
                  <span>{t('Project name', 'प्रोजेक्ट का नाम')}</span>
                  <input
                    ref={nameField}
                    {...text('name')}
                    maxLength={80}
                    autoComplete="off"
                    placeholder={t('Sai Heights, Wing B', 'साई हाइट्स, विंग B')}
                    required
                    aria-invalid={showName || undefined}
                    aria-describedby={showName ? 'np-name-error' : undefined}
                  />
                </label>
                {showName && (
                  <p className="np-error" id="np-name-error">
                    <strong>{t('Fix this:', 'यह ठीक करें:')}</strong> {t('Give the project a name.', 'प्रोजेक्ट को एक नाम दें।')}
                  </p>
                )}
              </div>
              <label className="field wide">
                <span>{t('Place', 'जगह')}</span>
                <input {...text('place')} maxLength={80} autoComplete="off" placeholder={t('Wakad, Pune', 'वाकड, पुणे')} />
              </label>
            </div>
          </Group>

          <Group title={t('Column grid', 'कॉलम ग्रिड')}>
            <div className="np-grid">
              {/* A list of widths: the numeric keypad of a phone has no comma or space, so this one takes text */}
              <Field label={t('Bay widths, grid 1 → 2 → 3 …', 'बे की चौड़ाई, ग्रिड 1 → 2 → 3 …')} unit="mm" wide>
                <input {...text('baysX')} inputMode="text" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Bay widths, grid A → B → C …', 'बे की चौड़ाई, ग्रिड A → B → C …')} unit="mm" wide>
                <input {...text('baysZ')} inputMode="text" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Storeys', 'मंज़िलें')}>
                <input {...text('storeys')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Floor to floor', 'फ़र्श से फ़र्श')} unit="mm">
                <input {...text('storeyHeight')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Plinth', 'प्लिंथ')} unit="mm">
                <input {...text('plinth')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
            </div>
          </Group>

          <Group title={t('Member sizes', 'सदस्यों के नाप')}>
            <div className="np-grid">
              <Field label={t('Column, along numbers', 'कॉलम, अंकों की दिशा में')} unit="mm">
                <input {...text('columnX')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Column, along letters', 'कॉलम, अक्षरों की दिशा में')} unit="mm">
                <input {...text('columnZ')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Slab', 'स्लैब')} unit="mm">
                <input {...text('slab')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Beam width', 'बीम की चौड़ाई')} unit="mm">
                <input {...text('beamWidth')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Beam depth', 'बीम की गहराई')} unit="mm">
                <input {...text('beamDepth')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Concrete', 'कंक्रीट')}>
                <input {...text('concreteGrade')} maxLength={20} autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Steel', 'स्टील')}>
                <input {...text('steelGrade')} maxLength={20} autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Column main bars', 'कॉलम की मुख्य छड़ें')} wide>
                <input {...text('columnBars')} maxLength={80} autoComplete="off" className="mono" />
              </Field>
            </div>
          </Group>

          <Group title={t('What stands today', 'आज क्या खड़ा है')}>
            <div className="np-grid">
              <Field label={t('Storeys cast (columns, beams, slab)', 'ढली हुई मंज़िलें (कॉलम, बीम, स्लैब)')}>
                <input {...text('castStoreys')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
              <Field label={t('Storeys with brickwork', 'ईंट के काम वाली मंज़िलें')}>
                <input {...text('brickworkStoreys')} inputMode="numeric" autoComplete="off" className="mono" />
              </Field>
            </div>
            <label className="toggle">
              <input type="checkbox" {...tick('columnsAbove')} /> {t('Columns of the next storey are cast', 'अगली मंज़िल के कॉलम ढल चुके हैं')}
            </label>
            <label className="toggle">
              <input type="checkbox" {...tick('edgeProtection')} /> {t('Edge guardrails on the working slab', 'काम वाले स्लैब के किनारों पर रेलिंग')}
            </label>
            <label className="field">
              <span>{t('Access scaffold', 'मचान')}</span>
              <select value={form.scaffold} onChange={(e) => update({ scaffold: e.target.value as ScaffoldFace })}>
                <option value="none">{t('None', 'नहीं है')}</option>
                <option value="front">{t('Front face (last lettered grid)', 'सामने (आख़िरी अक्षर वाला ग्रिड)')}</option>
                <option value="rear">{t('Rear face (grid A)', 'पीछे (ग्रिड A)')}</option>
                <option value="left">{t('Side face at grid 1', 'ग्रिड 1 की ओर')}</option>
                <option value="right">{t('Side face at the last numbered grid', 'आख़िरी अंक वाले ग्रिड की ओर')}</option>
              </select>
            </label>
          </Group>
        </section>

        <div className="np-view">
        <Figure
          n={1}
          notToScale
          caption={t('Preview of the model these numbers make', 'इन आँकड़ों से बनने वाले मॉडल की झलक')}
        >
          <div className="viewport tall">{preview.project ? <ModelView project={preview.project} label={t('Preview of the model these numbers make', 'इन आँकड़ों से बनने वाले मॉडल की झलक')} /> : <div className="model-view empty-view">{preview.problem}</div>}</div>
        </Figure>
        <div className="np-view-notes">
          <p className="fine">
            {preview.project
              ? t(`${preview.project.elements.length} elements. Numbered grids run left to right, lettered grids front to back; A1 is the origin.`, `${preview.project.elements.length} हिस्से। अंकों वाले ग्रिड बाएँ से दाएँ, अक्षरों वाले आगे से पीछे; A1 मूल बिंदु है।`)
              : ' '}
          </p>
          {preview.spec && (
            <button type="button" className="btn ghost" onClick={() => preview.spec && downloadDrawing(preview.spec, form.name || 'Project', form.place, 'column-layout.png').catch(() => undefined)}>
              {t('Download this grid as a column layout drawing', 'इस ग्रिड को कॉलम लेआउट ड्रॉइंग के रूप में डाउनलोड करें')}
            </button>
          )}
        </div>
        </div>

        <section className="np-section" id={STEP_IDS[2]} aria-labelledby={`${STEP_IDS[2]}-title`}>
          {stepHead(3, STEP_IDS[2], steps[2]?.title ?? '', line3, state3)}
          <p>{t('Each sheet goes on a cast column, which is why it knows where it is. Put one wherever people will stand to look at the work.', 'हर शीट एक ढले हुए कॉलम पर लगती है, इसी से उसे अपनी जगह पता होती है। जहाँ-जहाँ से लोग काम देखेंगे, वहाँ एक लगाएँ।')}</p>
          <ol className="np-sheets">
            {form.anchors.map((a, i) => (
              <li className="anchor-row" key={i}>
                <div className="np-sheet-head">
                  <span className="np-sheet-id mono">{`P${i + 1}`}</span>
                  {form.anchors.length > 1 && (
                    <button type="button" className="btn ghost" aria-label={t(`Remove sheet ${i + 1}`, `शीट ${i + 1} हटाएँ`)} onClick={() => update({ anchors: form.anchors.filter((_, k) => k !== i) })}>
                      {t('Remove', 'हटाएँ')}
                    </button>
                  )}
                </div>
                <div className="np-grid">
                  <label className="field">
                    <span>{t('Column', 'कॉलम')}</span>
                    <select value={a.node} onChange={(e) => setAnchor(i, { node: e.target.value })}>
                      {!preview.nodes.includes(a.node) && <option value={a.node}>{a.node}</option>}
                      {preview.nodes.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <Field label={t('Height above plinth', 'प्लिंथ से ऊँचाई')} unit="mm">
                    <input inputMode="numeric" autoComplete="off" className="mono" value={Math.round(a.height * 1000)} onChange={(e) => setAnchor(i, { height: Math.min(2.5, Math.max(0.3, Number(e.target.value) / 1000 || 0.3)) })} />
                  </Field>
                  <label className="field wide">
                    <span>{t('Face', 'चेहरा')}</span>
                    <select value={a.face} onChange={(e) => setAnchor(i, { face: e.target.value as AnchorPlacement['face'] })}>
                      {(Object.keys(FACE_WORDS) as AnchorPlacement['face'][]).map((f) => (
                        <option key={f} value={f}>
                          {FACE_WORDS[f]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </li>
            ))}
          </ol>
          {form.anchors.length >= 8 ? (
            <p className="fine">{t('Eight sheets is the most a project can have.', 'एक प्रोजेक्ट में आठ से ज़्यादा शीट नहीं हो सकतीं।')}</p>
          ) : (
            <button type="button" className="btn ghost" onClick={() => update({ anchors: [...form.anchors, { node: preview.nodes[form.anchors.length] ?? 'A1', face: 'south', height: 1.2 }] })}>
              {t('Add a sheet', 'एक शीट जोड़ें')}
            </button>
          )}

          <div className="np-note">
            <Notice tone="info">{t('Anyone with a sheet’s link can open the model. Leave out anything you would not put on a site notice board.', 'शीट का लिंक जिसके पास है वह मॉडल खोल सकता है। ऐसा कुछ न भरें जो आप साइट के नोटिस बोर्ड पर न लगाते।')}</Notice>
          </div>
          <div className="np-save-error" tabIndex={-1} ref={saveError}>
            {error && <Notice tone="error">{error}</Notice>}
          </div>
          <div className="np-save">
            <ActionBar
              label={busy ? t('Saving…', 'सहेज रहे हैं…') : t('Save and get the QR sheets', 'सहेजें और QR शीट पाएँ')}
              onClick={submit}
              disabled={busy}
              reason={t('The project is being saved. Wait a moment.', 'प्रोजेक्ट सहेजा जा रहा है। कृपया रुकें।')}
            />
          </div>
        </section>
      </form>

      {mine.length > 0 && (
        <section className="np-section np-mine" aria-labelledby="np-mine-title">
          <div className="np-head">
            <div className="np-head-text">
              <h2 id="np-mine-title">{t('Projects made in this browser', 'इस ब्राउज़र में बने प्रोजेक्ट')}</h2>
            </div>
          </div>
          <ul>
            {mine.map((p) => (
              <li key={p.id}>
                <Link to={`/model/${p.id}`}>{p.name}</Link>
                <Link to={`/sheets/${p.id}`}>{t('QR sheets', 'QR शीट')}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
