import { type ReactNode, useEffect, useState } from 'react';
import type { Health } from '../../../shared/api';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { forgetSession } from '../lib/session';
import { Notice } from './bits';
import { Disclosure } from './Surface';

/** What is kept, where, for how long, and a button that erases it. Written for India's DPDP Act, 2023. */
export function Privacy() {
  const { t } = useT();
  const [health, setHealth] = useState<Health>();
  const [state, setState] = useState<'idle' | 'asking' | 'erasing' | 'done'>('idle');
  const [erased, setErased] = useState(0);
  const [error, setError] = useState<string>();
  useEffect(() => {
    api.health().then(setHealth).catch(() => undefined);
  }, []);

  const erase = async () => {
    setState('erasing');
    setError(undefined);
    try {
      const { erased: n } = await api.erase();
      forgetSession();
      setErased(n);
      setState('done');
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : t('Your data could not be erased. Try again.', 'आपका डेटा मिटाया नहीं जा सका। फिर से कोशिश करें।'));
      setState('idle');
    }
  };

  const days = health?.retentionDays ?? 30;
  const region = health && health.region !== 'local' ? health.region : undefined;
  // The retention period and the region are data from /health, so they are drawn in mono. The sentence is written
  // whole in each language with {days} and {region} where they go, and split here.
  const where = t(
    `Checks and pictures are stored by this service${region ? ' in the {region} region' : ''} and deleted after {days} days. To make a check, the three pictures are sent to Google’s Gemini API, which processes them outside this service and may do so outside India. The model has no tools and cannot change anything here.`,
    `जाँच और तस्वीरें यह सेवा${region ? ' {region} क्षेत्र में' : ''} रखती है और {days} दिन बाद हटा देती है। जाँच के लिए तीनों तस्वीरें Google के Gemini API को भेजी जाती हैं, जो उन्हें इस सेवा के बाहर, और संभव है भारत के बाहर, प्रोसेस करता है। मॉडल के पास कोई टूल नहीं है और वह यहाँ कुछ बदल नहीं सकता।`,
  )
    .split(/(\{days\}|\{region\})/)
    .map((part, i) => (part === '{days}' ? <span key={i} className="mono">{days}</span> : part === '{region}' ? <span key={i} className="mono">{region}</span> : part));

  return (
    <main className="page narrow privacy">
      <h1>{t('Privacy and your data', 'निजता और आपका डेटा')}</h1>
      <div className="priv-list">
        <Disclosure title={<Numbered n="01">{t('What is kept', 'क्या रखा जाता है')}</Numbered>}>
          <ul>
            <li>{t('The three pictures of each check (your photo, the drawing, the outlined photo), the findings, and your decisions on them.', 'हर जाँच की तीन तस्वीरें (आपकी फ़ोटो, ड्रॉइंग, रूपरेखा वाली फ़ोटो), नतीजे और उन पर आपके फ़ैसले।')}</li>
            <li>{t('Issues you save.', 'आपके सहेजे गए इश्यू।')}</li>
            <li>{t('Projects you create: the grid, sizes and sheet positions you typed in.', 'आपके बनाए प्रोजेक्ट: आपका भरा हुआ ग्रिड, नाप और शीट की जगहें।')}</li>
          </ul>
        </Disclosure>
        <Disclosure title={<Numbered n="02">{t('What is not kept', 'क्या नहीं रखा जाता')}</Numbered>}>
          <ul>
            <li>{t('No name, phone number, email or account. This browser holds a random id; that id is all that links your checks together.', 'कोई नाम, फ़ोन नंबर, ईमेल या खाता नहीं। इस ब्राउज़र में एक रैंडम आईडी है; बस वही आपकी जाँचों को जोड़ती है।')}</li>
            <li>{t('No location. Every photo is re-encoded on arrival, which removes GPS position and device details from it.', 'कोई लोकेशन नहीं। हर फ़ोटो पहुँचते ही दोबारा एन्कोड होती है, जिससे उसमें से GPS स्थिति और डिवाइस की जानकारी हट जाती है।')}</li>
            <li>{t('The live camera view never leaves your phone. Only the one frame you send with “Check as-built” is uploaded.', 'लाइव कैमरा दृश्य आपके फ़ोन से बाहर नहीं जाता। सिर्फ़ वह एक फ़्रेम अपलोड होता है जो आप “निर्माण की जाँच करें” से भेजते हैं।')}</li>
          </ul>
        </Disclosure>
        <Disclosure title={<Numbered n="03">{t('Where it goes', 'यह कहाँ जाता है')}</Numbered>}>
          <p>{where}</p>
          <p>{t('People who appear in a site photo are part of that photo. Avoid close-ups of faces, and do not photograph documents or screens.', 'साइट फ़ोटो में दिखने वाले लोग उस फ़ोटो का हिस्सा होते हैं। चेहरों की क़रीबी तस्वीर से बचें, और दस्तावेज़ों या स्क्रीन की फ़ोटो न लें।')}</p>
        </Disclosure>
        <Disclosure title={<Numbered n="04">{t('Erase your data', 'अपना डेटा मिटाएँ')}</Numbered>}>
          <p>{t('This deletes every check, picture and issue made from this browser, now. Projects you created stay, so that printed QR sheets keep working.', 'इससे इस ब्राउज़र की हर जाँच, तस्वीर और इश्यू अभी मिट जाएँगे। आपके बनाए प्रोजेक्ट बने रहेंगे, ताकि छपी हुई QR शीट काम करती रहें।')}</p>
          {error && <Notice tone="error">{error}</Notice>}
          {state === 'done' ? (
            <Notice tone="ok">{t(`Erased ${erased} record${erased === 1 ? '' : 's'}. This browser has a new, empty session.`, `${erased} रिकॉर्ड मिटाए गए। इस ब्राउज़र का नया, ख़ाली सेशन शुरू हो गया है।`)}</Notice>
          ) : state === 'asking' || state === 'erasing' ? (
            <div className="actions">
              <button type="button" className="btn danger" onClick={erase} disabled={state === 'erasing'}>
                {state === 'erasing' ? t('Erasing…', 'मिटा रहे हैं…') : t('Yes, erase everything', 'हाँ, सब मिटा दें')}
              </button>
              <button type="button" className="btn ghost" onClick={() => setState('idle')} disabled={state === 'erasing'}>
                {t('Keep my data', 'मेरा डेटा रहने दें')}
              </button>
            </div>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setState('asking')}>
              {t('Erase my checks and issues', 'मेरी जाँचें और इश्यू मिटाएँ')}
            </button>
          )}
        </Disclosure>
      </div>
    </main>
  );
}

/** The numeral of a disclosure row, then its title. The numerals are a reading order for the page, not decoration. */
function Numbered({ n, children }: { n: string; children: ReactNode }) {
  return (
    <span className="priv-title">
      <span className="priv-n" aria-hidden="true">
        {n}
      </span>
      <span>{children}</span>
    </span>
  );
}
