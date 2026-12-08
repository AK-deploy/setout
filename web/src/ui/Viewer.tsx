import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Answer, CheckRun } from '../../../shared/api';
import { type Finding, isDeviation, reviewOrder } from '../../../shared/findings';
import { KIND_LABEL } from '../../../shared/severity';
import type { BuildingElement, ElementKind, EquipmentKind } from '../../../shared/types';
import { KIND_COLOUR, LAYERS, type EquipmentLayerId, type LayerId } from '../../../shared/scene/palette';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { useProject } from '../lib/project';
import { Link } from '../lib/router';
import { recall } from '../lib/session';
import { ConfidenceMeter } from './ConfidenceMeter';
import { ModelView } from './ModelView';
import { Figure, Provenance } from './Provenance';
import { SeverityBox, Status } from './Status';
import { Notice, STATUS_SCENE } from './bits';

/** The Hindi word of each kind of element. The English words are KIND_LABEL in shared/severity.ts. */
const KIND_HI: Record<ElementKind | EquipmentKind, string> = {
  column: 'कॉलम',
  beam: 'बीम',
  plinth_beam: 'प्लिंथ बीम',
  slab: 'स्लैब',
  wall: 'ईंट की दीवार',
  chajja: 'छज्जा',
  starter_bars: 'स्टार्टर बार',
  guardrail: 'किनारे की रेलिंग',
  scaffold: 'मचान',
  props: 'प्रॉप और शटरिंग',
  pad: 'इक्विपमेंट पैड',
  unit: 'यूनिट',
};

const LAYER_HI: Record<LayerId | EquipmentLayerId, string> = {
  structure: 'ढाँचा',
  steel: 'स्टार्टर बार',
  masonry: 'ईंट का काम',
  temporary: 'सुरक्षा और अस्थायी काम',
  equipment: 'इक्विपमेंट',
};

/**
 * The inspector groups the element's own schedule fields (`props`). The keys are the data and are shown as the project
 * wrote them; the Hindi here is for the labels of the keys the demo and the drawing reader produce. A key not listed
 * is shown as it is.
 */
const SIZE_KEYS = [
  'Size',
  'Span',
  'Bay',
  'Thickness',
  'Height',
  'Width',
  'Projection',
  'Top level',
  'Lift height',
  'Top rail height',
  'Toe board',
  'Spacing',
  'Opening',
];
const STEEL_KEYS = ['Steel', 'Concrete', 'Main bars', 'Bars', 'Stirrups', 'Ties', 'Clear cover', 'Lap length'];
const KEY_HI: Record<string, string> = {
  Size: 'माप',
  Span: 'स्पैन',
  Bay: 'बे',
  Thickness: 'मोटाई',
  Height: 'ऊँचाई',
  Width: 'चौड़ाई',
  Projection: 'बाहर निकला हिस्सा',
  'Top level': 'ऊपरी लेवल',
  'Lift height': 'लिफ़्ट की ऊँचाई',
  'Top rail height': 'ऊपरी रेल की ऊँचाई',
  'Toe board': 'टो बोर्ड',
  Spacing: 'दूरी',
  Opening: 'खुला हिस्सा',
  Steel: 'सरिया',
  Concrete: 'कंक्रीट',
  'Main bars': 'मुख्य सरिया',
  Bars: 'सरिया',
  Stirrups: 'स्टिरप',
  Ties: 'टाई',
  'Clear cover': 'क्लियर कवर',
  'Lap length': 'लैप की लंबाई',
  Type: 'प्रकार',
  'Mid rail': 'बीच की रेल',
  Masonry: 'चिनाई',
  Deck: 'डेक',
  Bracing: 'ब्रेसिंग',
  Props: 'सपोर्ट',
  'Tied to structure': 'ढाँचे से बँधा',
  'Working platform': 'काम का प्लेटफ़ॉर्म',
};

/** One label-left, value-right row. The label is 14/600 and the value is mono, because it is copied from the data. */
function Row({ label, children, mono = true }: { label: ReactNode; children: ReactNode; mono?: boolean }) {
  return (
    <div className="insp-row">
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : undefined}>{children}</dd>
    </div>
  );
}

function Group({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="insp-group" role="group" aria-label={name}>
      <dl>{children}</dl>
    </div>
  );
}

function AskBox({ projectId, element }: { projectId: string; element: BuildingElement }) {
  const { t, lang } = useT();
  const inputId = useId();
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer>();
  const [error, setError] = useState<string>();
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setAnswer(undefined);
    setError(undefined);
    setQuestion('');
  }, [element.id]);
  const submit = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (busy) return;
    if (question.trim().length < 2) {
      setError(t('Write your question first, then press Ask.', 'पहले अपना सवाल लिखें, फिर पूछें दबाएँ।'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      setAnswer(await api.ask(projectId, element.id, question.trim(), lang));
      // The panel can be a phone sheet that scrolls: bring the answer into view.
      requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'nearest' }));
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : t('The question could not be answered.', 'सवाल का उत्तर नहीं मिल सका।'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="insp-ask" onSubmit={submit}>
      <label className="insp-ask-label" htmlFor={inputId}>
        {t('Ask about this element', 'इस हिस्से के बारे में पूछें')}
      </label>
      <div className="insp-ask-row">
        <input
          id={inputId}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder={t('What concrete grade is this?', 'इसमें कंक्रीट का ग्रेड क्या है?')}
        />
        <button type="submit" className="btn" aria-disabled={busy || undefined}>
          {busy ? t('Asking…', 'पूछ रहे हैं…') : t('Ask', 'पूछें')}
        </button>
      </div>
      <p className="insp-ask-rule">
        {t('Answers come only from the data shown above, never from general knowledge.', 'उत्तर सिर्फ़ ऊपर दिखाए डेटा से आते हैं, सामान्य जानकारी से नहीं।')}
      </p>
      <div aria-live="polite" ref={result}>
        {error && <Notice tone="error">{error}</Notice>}
        {answer && (
          <div className={`insp-answer${answer.unknown ? ' unknown' : ''}`}>
            <p className="insp-answer-word">{answer.unknown ? t('Not in this data', 'इस डेटा में नहीं') : t('Answer', 'उत्तर')}</p>
            <p className="insp-answer-text">{answer.answer}</p>
            {answer.cited.length > 0 && <Provenance label={t('From this element’s data', 'इस हिस्से के डेटा से')} value={answer.cited.join(', ')} />}
          </div>
        )}
      </div>
    </form>
  );
}

/** A switch drawn as a pressable row: inverted (ink fill, white text) and the word `On` when it is on, `Off` when not. */
function Switch({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  const { t } = useT();
  return (
    <label className={`switch${checked ? ' on' : ''}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-label">{children}</span>
      <span className="switch-word" aria-hidden="true">
        {checked ? t('On', 'चालू') : t('Off', 'बंद')}
      </span>
    </label>
  );
}

/** The detail of the tapped element, as ruled rows. On a phone this is the bottom sheet (see `.inspector` in the CSS). */
function Inspector({
  projectId,
  element,
  finding,
  run,
  onClear,
}: {
  projectId: string;
  element: BuildingElement | undefined;
  finding: Finding | undefined;
  run: CheckRun | undefined;
  onClear: () => void;
}) {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const keyLabel = (key: string) => (KEY_HI[key] ? t(key, KEY_HI[key]) : key);

  // On a phone the sheet is docked at the bottom and keeps the model at 55% of the screen; its height is the page's
  // bottom padding and scroll padding, the same way the action bar does it, so nothing focused hides behind it.
  useEffect(() => {
    const sheet = ref.current;
    if (!sheet) return undefined;
    const root = document.documentElement;
    const phone = window.matchMedia('(max-width: 640px)');
    const sync = () => {
      if (phone.matches) {
        root.classList.add('has-action-bar');
        root.style.setProperty('--bar-h', `${sheet.offsetHeight}px`);
      } else {
        root.classList.remove('has-action-bar');
        root.style.removeProperty('--bar-h');
      }
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(sheet);
    phone.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      phone.removeEventListener('change', sync);
      root.classList.remove('has-action-bar');
      root.style.removeProperty('--bar-h');
    };
  }, []);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [element?.id]);

  const entries = element ? Object.entries(element.props) : [];
  const size = entries.filter(([k]) => SIZE_KEYS.includes(k));
  const steel = entries.filter(([k]) => STEEL_KEYS.includes(k));
  const other = entries.filter(([k]) => !SIZE_KEYS.includes(k) && !STEEL_KEYS.includes(k));

  return (
    <aside ref={ref} tabIndex={-1} className={`inspector${element ? ' has-element' : ''}`} aria-label={t('Element details', 'हिस्से का ब्यौरा')}>
      <p className="sr-only" role="status">
        {element ? t(`Selected: ${element.label}`, `चुना गया: ${element.label}`) : ''}
      </p>
      {element ? (
        <>
          <div className="insp-head">
            <h2>{element.label}</h2>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                onClear();
                // The button goes with the selection; keep the keyboard where it was, on the panel.
                requestAnimationFrame(() => ref.current?.focus());
              }}
            >
              {t('Clear selection', 'चुनाव हटाएँ')}
            </button>
          </div>
          <Group name={t('Last check', 'पिछली जाँच')}>
            <Row label={t('Status', 'स्थिति')} mono={false}>
              <Status kind={finding?.status ?? 'not_assessed'} />
            </Row>
            {finding && finding.severity !== 'none' && (
              <Row label={t('Severity', 'गंभीरता')} mono={false}>
                <SeverityBox severity={finding.severity} />
              </Row>
            )}
            {finding && (
              <Row label={t('Confidence', 'भरोसा')} mono={false}>
                <ConfidenceMeter value={finding.confidence} />
              </Row>
            )}
          </Group>
          <div className="insp-notes">
            {finding?.why && <Provenance>{finding.why}</Provenance>}
            {!run && <Provenance>{t('No check has been run on this model from this browser.', 'इस ब्राउज़र से इस मॉडल की कोई जाँच नहीं हुई है।')}</Provenance>}
            {run && !finding && <Provenance>{t('The last check did not cover this element.', 'पिछली जाँच में यह हिस्सा नहीं था।')}</Provenance>}
            {run && finding && (
              <Link className="insp-link" to={`/checks/${run.id}`}>
                {t('Open the check', 'जाँच खोलें')}
              </Link>
            )}
          </div>
          <Group name={t('Identity', 'पहचान')}>
            <Row label={t('Kind', 'किस्म')} mono={false}>
              {t(KIND_LABEL[element.kind], KIND_HI[element.kind])}
            </Row>
            <Row label={t('Grid', 'ग्रिड')}>{element.grid}</Row>
            <Row label={t('Element ID', 'हिस्से की आईडी')}>{element.id}</Row>
          </Group>
          {size.length > 0 && (
            <Group name={t('Size', 'माप')}>
              {size.map(([k, v]) => (
                <Row key={k} label={keyLabel(k)}>
                  {String(v)}
                </Row>
              ))}
            </Group>
          )}
          {steel.length > 0 && (
            <Group name={t('Steel and concrete', 'सरिया और कंक्रीट')}>
              {steel.map(([k, v]) => (
                <Row key={k} label={keyLabel(k)}>
                  {String(v)}
                </Row>
              ))}
            </Group>
          )}
          {other.length > 0 && (
            <Group name={t('Other details', 'दूसरा ब्यौरा')}>
              {other.map(([k, v]) => (
                <Row key={k} label={keyLabel(k)}>
                  {String(v)}
                </Row>
              ))}
            </Group>
          )}
          <Provenance label={t('read from', 'यहाँ से पढ़ा')} value={`${projectId}/${element.id}`} />
          <AskBox projectId={projectId} element={element} />
        </>
      ) : (
        <div className="insp-empty">
          <h2>{t('Nothing selected', 'कुछ चुना नहीं गया')}</h2>
          <p>{t('Tap an element on the model to see its schedule data.', 'किसी हिस्से का शेड्यूल देखने के लिए मॉडल पर उस पर टैप करें।')}</p>
          <p className="insp-empty-more">
            {t(
              'Its kind, size, steel and the last check’s result fill this panel, and you can ask a question about it.',
              'उसकी किस्म, माप, सरिया और पिछली जाँच का नतीजा इस पैनल में भर जाएगा, और आप उसके बारे में सवाल भी पूछ सकते हैं।',
            )}
          </p>
        </div>
      )}
    </aside>
  );
}

/** The pause control for the turning (WCAG 2.2.2): the model stays still until the person asks it to turn. */
function SpinButton({ spinning, onToggle }: { spinning: boolean; onToggle: () => void }) {
  const { t } = useT();
  return (
    <button type="button" className={`btn ghost spin${spinning ? ' on' : ''}`} onClick={onToggle}>
      <svg
        viewBox="0 0 20 20"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="miter"
        aria-hidden="true"
        focusable="false"
      >
        {spinning ? <path d="M6 3.5v13M14 3.5v13" /> : <path d="M5.5 3.5l11 6.5-11 6.5z" />}
      </svg>
      {spinning ? t('Pause turning', 'घूमना रोकें') : t('Turn slowly', 'धीरे घुमाएँ')}
    </button>
  );
}

/** The design model: turn it, switch layers, tap an element for its schedule data, see the last check pinned on it. */
export function Viewer({ projectId }: { projectId: string }) {
  const { t } = useT();
  const loaded = useProject(projectId);
  const [layers, setLayers] = useState<ReadonlySet<LayerId>>(() => new Set(LAYERS.map((l) => l.id)));
  const [selected, setSelected] = useState<BuildingElement>();
  const [run, setRun] = useState<CheckRun>();
  const [showFindings, setShowFindings] = useState(true);
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    const last = recall<{ id: string; projectId: string }>('lastRun');
    if (!last || last.projectId !== projectId) return;
    api
      .run(last.id)
      .then(setRun)
      .catch(() => undefined);
  }, [projectId]);

  // The pinned set paints the model; the per-element map is what the inspector shows (the worst finding of an element).
  const pinned = useMemo(() => {
    const map = new Map<string, Finding>();
    for (const f of run?.findings ?? []) if (isDeviation(f.status) || f.status === 'cannot_judge') map.set(f.elementId, f);
    return map;
  }, [run]);
  const byElement = useMemo(() => {
    const groups = new Map<string, Finding[]>();
    for (const f of run?.findings ?? []) groups.set(f.elementId, [...(groups.get(f.elementId) ?? []), f]);
    return new Map([...groups].map(([id, list]) => [id, reviewOrder(list)[0] as Finding]));
  }, [run]);
  const paint = useMemo(() => (showFindings ? new Map([...pinned].map(([id, f]) => [id, STATUS_SCENE[f.status]])) : undefined), [pinned, showFindings]);

  const pick = (element: BuildingElement | undefined) => {
    setSelected(element);
    // The sheet covers the lower part of a phone; bring the model back to the top so the part just tapped stays in sight.
    if (element && window.matchMedia('(max-width: 640px)').matches) window.scrollTo({ top: 0 });
  };

  if (loaded.state === 'loading')
    return (
      <main className="page narrow" aria-busy="true">
        <p>{t('Loading the model…', 'मॉडल लोड हो रहा है…')}</p>
        <div className="insp-loading" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </main>
    );
  if (loaded.state === 'error')
    return (
      <main className="page narrow">
        <Notice tone="error">{loaded.message}</Notice>
      </main>
    );
  const project = loaded.project;
  const finding = selected ? byElement.get(selected.id) : undefined;

  return (
    <main className="model-page">
      <div className="model-stage">
        <Figure
          n={1}
          notToScale
          caption={t('The design model of this project, drawn from its data. It is not a photo.', 'इस प्रोजेक्ट का डिज़ाइन मॉडल, उसके डेटा से बना। यह फ़ोटो नहीं है।')}
        >
          <div className="viewport tall model-frame">
            <ModelView
              project={project}
              layers={layers}
              paint={paint}
              selected={selected?.id}
              onPick={pick}
              autoRotate={spinning}
              onAutoRotateStop={() => setSpinning(false)}
              unsupported={t('This browser cannot show 3D graphics.', 'यह ब्राउज़र 3D ग्राफ़िक्स नहीं दिखा सकता।')}
              label={t(
                '3D design model. Drag to turn, scroll to zoom, tap an element.',
                '3D डिज़ाइन मॉडल। घुमाने के लिए खींचें, ज़ूम के लिए स्क्रॉल करें, किसी हिस्से पर टैप करें।',
              )}
            />
            <SpinButton spinning={spinning} onToggle={() => setSpinning((on) => !on)} />
          </div>
        </Figure>
        <ul className="kind-key" aria-label={t('Colours', 'रंग')}>
          {(Object.keys(KIND_COLOUR) as (keyof typeof KIND_COLOUR)[]).map((kind) => (
            <li key={kind}>
              <i style={{ background: KIND_COLOUR[kind] }} aria-hidden="true" />
              {t(KIND_LABEL[kind], KIND_HI[kind])}
            </li>
          ))}
        </ul>
      </div>
      <div className="model-side">
        <h1>{project.name}</h1>
        <p className="model-summary">
          {project.place ? `${project.place}. ` : ''}
          {project.summary}
        </p>
        <fieldset className="model-layers">
          <legend>{t('Layers', 'परतें')}</legend>
          <div className="switch-grid">
            {LAYERS.map((l) => (
              <Switch
                key={l.id}
                checked={layers.has(l.id)}
                onChange={(on) => {
                  const next = new Set(layers);
                  if (on) next.add(l.id);
                  else next.delete(l.id);
                  setLayers(next);
                }}
              >
                {t(l.label, LAYER_HI[l.id])}
              </Switch>
            ))}
            {run && pinned.size > 0 && (
              <Switch checked={showFindings} onChange={setShowFindings}>
                {t(`Show the last check’s ${pinned.size} findings on the model`, `पिछली जाँच के ${pinned.size} नतीजे मॉडल पर दिखाएँ`)}
              </Switch>
            )}
          </div>
        </fieldset>
        <Inspector projectId={project.id} element={selected} finding={finding} run={run} onClear={() => setSelected(undefined)} />
        <div className="model-actions">
          <Link className="btn ghost" to={`/sheets/${project.id}`}>
            {t('QR sheets', 'QR शीट')}
          </Link>
          {project.anchors[0] && (
            <Link className="btn ghost" to={`/a/${project.id}/${project.anchors[0].id}`}>
              {t('Live view', 'लाइव दृश्य')}
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
