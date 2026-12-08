import { Suspense, lazy, useEffect, useState } from 'react';
import { DEMO_PROJECT_ID } from '../../../shared/demo';
import type { FindingStatus, Severity } from '../../../shared/findings';
import type { Health } from '../../../shared/api';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import { getDemo } from '../lib/project';
import { Link } from '../lib/router';
import { ConfidenceMeter } from './ConfidenceMeter';
import { Figure } from './Provenance';
import { StampBox, StampRow, StandInGeneralRow } from './Stamp';
import { SeverityBox, Status } from './Status';
import { Disclosure, Section } from './Surface';

const ModelView = lazy(() => import('./ModelView').then((m) => ({ default: m.ModelView })));

const STATUSES: FindingStatus[] = ['as_designed', 'missing', 'shifted', 'different', 'cannot_judge', 'not_assessed'];
const SEVERITIES: Severity[] = ['high', 'medium', 'low'];

/**
 * The stand-in stamp at the top of Home (docs/DESIGN.md 4.9). Its space is reserved from the first paint: until the
 * server has said which mode it is in, the same box is laid out but not painted and hidden from a screen reader, so
 * the page never moves when it appears. In live mode there is no stand-in and the space is released.
 */
function StandInTop() {
  const [health, setHealth] = useState<Health>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api
      .health()
      .then(setHealth)
      .catch(() => setFailed(true));
  }, []);
  if (health?.mode === 'live' || failed) return null;
  const ready = health !== undefined;
  return (
    <div className={`home-standin${ready ? '' : ' reserved'}`} aria-hidden={ready ? undefined : true}>
      <StampBox>
        <StandInGeneralRow />
      </StampBox>
    </div>
  );
}

/** A pressable arrow for a row that goes somewhere. It is a drawn shape, not a text character. */
function RowArrow() {
  return (
    <svg className="reg-arrow" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true" focusable="false">
      <path d="M3 12h17M14 6l6 6-6 6" />
    </svg>
  );
}

/**
 * How to read a finding (K13): the real status glyphs, severity boxes and confidence meters, drawn from fixed example
 * values and labelled as a sample. It says once what each confidence band asks of the reader, so the rows of a check
 * do not repeat it.
 */
function HowToRead() {
  const { t } = useT();
  // Open on a laptop, where it costs nothing; closed on a phone, where the page is already long. It is a key to the
  // marks, not an honesty label: every label stays in the open on the screen it belongs to.
  const [open] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 1024px)').matches);
  return (
    <section className="section howto">
      <Disclosure title={<span className="howto-title">{t('How to read a finding', 'नतीजा कैसे पढ़ें')}</span>} defaultOpen={open}>
        <StampBox>
          <StampRow strip="empty">{t('Sample: these marks are examples, not the result of a check.', 'नमूना: ये निशान उदाहरण हैं, किसी जाँच का नतीजा नहीं।')}</StampRow>
        </StampBox>
        <ul className="legend-list">
          <li>
            <div className="legend-mark" aria-hidden="true">
              <span className="legend-disc">1</span>
              <span className="legend-disc">2</span>
            </div>
            <p>{t('The number on a picture is the number of its row in the list.', 'तस्वीर पर लगा नंबर सूची की उसी नंबर वाली पंक्ति का है।')}</p>
          </li>
          <li>
            <div className="legend-mark legend-statuses">
              {STATUSES.map((kind) => (
                <Status key={kind} kind={kind} />
              ))}
            </div>
            <p>{t('Every result is one of these six. The words say which; the shape repeats it.', 'हर नतीजा इन छह में से एक होता है। शब्द बताते हैं कि कौन-सा; आकृति उसे दोहराती है।')}</p>
          </li>
          <li>
            <div className="legend-mark legend-statuses">
              {SEVERITIES.map((s) => (
                <SeverityBox key={s} severity={s} />
              ))}
            </div>
            <p>{t('More filled squares, more serious.', 'जितने ज़्यादा भरे वर्ग, उतनी गंभीर बात।')}</p>
          </li>
          <li className="legend-conf">
            <div className="legend-mark">
              <ConfidenceMeter value={0.91} />
            </div>
            <p>{t('Reads clearly. Still confirm on site.', 'साफ़ पढ़ा गया। फिर भी साइट पर पुष्टि करें।')}</p>
          </li>
          <li className="legend-conf">
            <div className="legend-mark">
              <ConfidenceMeter value={0.7} />
            </div>
            <p>{t('Confirm before acting.', 'कार्रवाई से पहले पुष्टि करें।')}</p>
          </li>
          <li className="legend-conf">
            <div className="legend-mark">
              <ConfidenceMeter value={0.42} />
            </div>
            <p>{t('Below the tick at 0.5 the bar is hatched, and the row asks for a closer look.', '0.5 के निशान से नीचे पट्टी धारीदार होती है, और पंक्ति पास से देखने को कहती है।')}</p>
          </li>
        </ul>
      </Disclosure>
    </section>
  );
}

export function Home() {
  const { t } = useT();
  const project = getDemo();
  // Under reduced motion the model stays still until the person asks. A touch on the model also stops it.
  const [rotate, setRotate] = useState(() => !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  const [touched, setTouched] = useState(false);
  const [run, setRun] = useState(0);
  const turning = rotate && !touched;
  const toggleTurn = () => {
    if (turning) {
      setRotate(false);
    } else {
      setRotate(true);
      setRun((n) => n + 1);
    }
    setTouched(false);
  };

  return (
    <main className="home">
      <div className="hero">
        <div className="hero-text">
          <p className="eyebrow">{t('For site engineers and QA leads', 'साइट इंजीनियर और QA टीम के लिए')}</p>
          <h1>{t('Check the build against the drawing, standing on site.', 'साइट पर खड़े-खड़े, निर्माण को ड्रॉइंग से मिलाइए।')}</h1>
          <p className="lead">
            {t(
              'Scan the QR code on a column, see the structural design over the real building, then tap Check as-built to compare the photo with it.',
              'कॉलम पर लगा QR कोड स्कैन करें, असली इमारत पर ढाँचे का डिज़ाइन देखें, फिर “निर्माण की जाँच करें” दबाकर फ़ोटो को डिज़ाइन से मिलाएँ।',
            )}
          </p>
          <div className="hero-actions">
            <Link className="btn big" to="/site">
              {t('Try the virtual site', 'नक़ली साइट आज़माएँ')}
            </Link>
            <Link className="btn ghost" to="/new">
              {t('Set up your own project', 'अपना प्रोजेक्ट बनाएँ')}
            </Link>
          </div>
          <p className="fine">{t('Nothing to install. No BIM model needed: your 2D column layout drawing is enough.', 'कुछ इंस्टॉल नहीं करना। BIM मॉडल की ज़रूरत नहीं: आपकी 2D कॉलम लेआउट ड्रॉइंग काफ़ी है।')}</p>
          <StandInTop />
        </div>
        <Figure
          n={1}
          notToScale
          className="hero-model"
          caption={
            <>
              <span className="mono">{project.name}</span>, {project.place}.{' '}
              {t('The demo block as a 3D design model, G+3, frame cast to the second floor.', 'डेमो ब्लॉक का 3D डिज़ाइन मॉडल, G+3, दूसरी मंज़िल तक ढाँचा ढला।')}
            </>
          }
        >
          <div className="hero-frame" onPointerDownCapture={(e) => !(e.target as Element).closest('.hero-turn') && setTouched(true)}>
            <Suspense fallback={<div className="model-view" aria-busy="true" />}>
              <ModelView key={run} project={project} autoRotate={rotate} label={t('The demo block as a 3D design model', 'डेमो ब्लॉक का 3D डिज़ाइन मॉडल')} />
            </Suspense>
            <button type="button" className="btn ghost hero-turn" onClick={toggleTurn}>
              {turning ? t('Stop turning', 'घुमाना रोकें') : t('Turn the model', 'मॉडल घुमाएँ')}
            </button>
          </div>
        </Figure>
      </div>

      <Section title={t('What it is, and what it is not', 'यह क्या है, और क्या नहीं')} className="honest">
        <ul className="notes">
          <li>
            <h3>{t('A visual check, not a survey', 'फ़ोटो से जाँच, सर्वे नहीं')}</h3>
            <p>{t('As measured, it finds elements that are missing. In one measured run it wrongly passed three defects, each at confidence 0.95. Two were columns, one 400 mm off its grid and one 450 mm off the column below. The third was a beam cast half as deep. A pass is not a sign-off. All of this was measured on pictures drawn by code, not on a real site.', 'अब तक की जाँच में यह वे हिस्से पकड़ता है जो बने ही नहीं। एक जाँच में इसने तीन गलतियों को सही मान लिया, हर बार 0.95 भरोसे के साथ। दो कॉलम थे: एक ग्रिड से 400 mm हटा था और एक नीचे वाले कॉलम से 450 mm हटा था। तीसरी एक बीम थी जो आधी गहराई की ढली थी। कोई अंतर न दिखना मंज़ूरी नहीं है। यह सब कोड से बनी तस्वीरों पर जाँचा गया है, असली साइट पर नहीं।')}</p>
          </li>
          <li>
            <h3>{t('It says when it cannot tell', 'जब पता न चले तो साफ़ कहता है')}</h3>
            <p>{t('Each answer carries the model’s confidence. Anything below 0.5, and any flag a closer look does not back, is shown as “Can’t judge from this photo”.', 'हर उत्तर के साथ मॉडल का भरोसा दिखता है। 0.5 से कम वाला, और हर वह चेतावनी जिसे पास की जाँच ने नहीं माना, “इस फ़ोटो से तय नहीं” दिखता है।')}</p>
          </li>
          <li>
            <h3>{t('Severity comes from rules, not the model', 'गंभीरता नियमों से तय होती है, मॉडल से नहीं')}</h3>
            <p>{t('Structure, starter bars, props, scaffolds and edge protection rate high, by a table in the code that names the governing Indian Standard.', 'ढाँचा, स्टार्टर बार, प्रॉप, मचान और किनारे की रेलिंग को कोड की तालिका “गंभीर” मानती है, जिसमें संबंधित भारतीय मानक का नाम दर्ज है।')}</p>
          </li>
          <li>
            <h3>{t('A person decides', 'फ़ैसला इंसान का')}</h3>
            <p>{t('Everything the model writes is a draft. Nothing is sent, saved as an issue or counted as confirmed until you say so.', 'मॉडल जो भी लिखता है वह मसौदा है। जब तक आप न कहें, कुछ नहीं भेजा जाता, न इश्यू बनता है, न पुष्टि मानी जाती है।')}</p>
          </li>
        </ul>
      </Section>

      <Section title={t('How it works', 'यह कैसे काम करता है')} className="steps">
        <ol>
          <li>
            <span className="step-n" aria-hidden="true">
              1
            </span>
            <div>
              <h3>{t('Read the drawing', 'ड्रॉइंग पढ़वाएँ')}</h3>
              <p>{t('Upload a photo or PDF of the column layout plan. The grid and sizes are read off it, checked by arithmetic, and the 3D frame is built from them. Or type the numbers in.', 'कॉलम लेआउट प्लान की फ़ोटो या PDF अपलोड करें। ग्रिड और नाप उससे पढ़े जाते हैं, गणना से जाँचे जाते हैं, और उन्हीं से 3D ढाँचा बनता है। या आँकड़े ख़ुद भरें।')}</p>
            </div>
          </li>
          <li>
            <span className="step-n" aria-hidden="true">
              2
            </span>
            <div>
              <h3>{t('Fix a QR sheet to a column', 'कॉलम पर QR शीट लगाएँ')}</h3>
              <p>{t('Print the A4 sheet at 100% and fix it flat on the column face it names. That one sheet tells the phone exactly where it is standing.', 'A4 शीट 100% पर छापें और बताए गए कॉलम के चेहरे पर सपाट चिपकाएँ। यही एक शीट फ़ोन को बताती है कि वह ठीक कहाँ खड़ा है।')}</p>
            </div>
          </li>
          <li>
            <span className="step-n" aria-hidden="true">
              3
            </span>
            <div>
              <h3>{t('Scan, look, check', 'स्कैन करें, देखें, जाँचें')}</h3>
              <p>{t('The design sits over the camera view. One tap compares the photo with it, element by element, and looks twice at anything it flags.', 'डिज़ाइन कैमरे के दृश्य पर बैठ जाता है। एक टैप में फ़ोटो की तुलना हर हिस्से से होती है, और जिस पर शक हो उसे दोबारा पास से देखा जाता है।')}</p>
            </div>
          </li>
          <li>
            <span className="step-n" aria-hidden="true">
              4
            </span>
            <div>
              <h3>{t('Decide and send', 'तय करें और भेजें')}</h3>
              <p>{t('You confirm or dismiss each finding. The issue and the day’s report go out on WhatsApp in Hindi, Marathi, Tamil or nine other languages.', 'हर नतीजे की पुष्टि या ख़ारिज आप करते हैं। इश्यू और दिन की रिपोर्ट WhatsApp पर हिन्दी, मराठी, तमिल या नौ और भाषाओं में जाती है।')}</p>
            </div>
          </li>
        </ol>
      </Section>

      <HowToRead />

      <Section title={t('Start here', 'यहाँ से शुरू करें')} className="links">
        <ol className="register">
          <li>
            <Link className="reg-row" to="/site">
              <span className="reg-n" aria-hidden="true">
                01
              </span>
              <span className="reg-body">
                <h3>{t('Virtual site', 'नक़ली साइट')}</h3>
                <p>{t('No printer, no site. Walk a simulated block with eleven planted defects and see what a check catches and misses.', 'न प्रिंटर चाहिए, न साइट। ग्यारह रखी गई गलतियों वाले नक़ली ब्लॉक में घूमें और देखें जाँच क्या पकड़ती है, क्या छोड़ती है।')}</p>
              </span>
              <RowArrow />
            </Link>
          </li>
          <li>
            <Link className="reg-row" to={`/model/${DEMO_PROJECT_ID}`}>
              <span className="reg-n" aria-hidden="true">
                02
              </span>
              <span className="reg-body">
                <h3>{t('3D model', '3D मॉडल')}</h3>
                <p>{t('Turn the design, tap any element for its schedule data, and ask a question answered only from that data.', 'डिज़ाइन घुमाएँ, किसी हिस्से पर टैप कर उसका शेड्यूल देखें, और सवाल पूछें जिसका उत्तर सिर्फ़ उसी डेटा से मिलेगा।')}</p>
              </span>
              <RowArrow />
            </Link>
          </li>
          <li>
            <Link className="reg-row" to={`/sheets/${DEMO_PROJECT_ID}`}>
              <span className="reg-n" aria-hidden="true">
                03
              </span>
              <span className="reg-body">
                <h3>{t('Print the QR sheets', 'QR शीट छापें')}</h3>
                <p>{t('A4 sheets for the demo block, including a desk sheet that stands the building on your table at 1:100.', 'डेमो ब्लॉक की A4 शीट, जिनमें एक डेस्क शीट भी है जो इमारत को आपकी मेज़ पर 1:100 में खड़ा कर देती है।')}</p>
              </span>
              <RowArrow />
            </Link>
          </li>
          <li>
            <Link className="reg-row" to="/new">
              <span className="reg-n" aria-hidden="true">
                04
              </span>
              <span className="reg-body">
                <h3>{t('Start from a drawing', 'ड्रॉइंग से शुरू करें')}</h3>
                <p>{t('Get the sample column layout sheet, upload it, and watch the grid fill in with the text each number was read from.', 'नमूना कॉलम लेआउट शीट लें, उसे अपलोड करें और देखें कि ग्रिड कैसे भरता है, हर अंक के साथ वह लिखावट जिससे वह पढ़ा गया।')}</p>
              </span>
              <RowArrow />
            </Link>
          </li>
          <li>
            <Link className="reg-row" to="/checks">
              <span className="reg-n" aria-hidden="true">
                05
              </span>
              <span className="reg-body">
                <h3>{t('Checks', 'जाँचें')}</h3>
                <p>{t('Every check from this browser, what still needs your decision, saved issues, and the Daily Progress Report.', 'इस ब्राउज़र की हर जाँच, क्या आपके फ़ैसले का इंतज़ार कर रहा है, सहेजे गए इश्यू, और दैनिक प्रगति रिपोर्ट।')}</p>
              </span>
              <RowArrow />
            </Link>
          </li>
        </ol>
      </Section>
    </main>
  );
}
