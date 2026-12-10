import type { Health } from '../../../../shared/api';
import { UNIT_BASIS } from '../../../../shared/unit/words';
import { WORDS } from '../../../../shared/words';
import { paths, withQuery } from '../../lib/router';
import { projectsKept, providerNames } from '../setup/privacy';
import type { Two } from '../setup/two';

/** The measured page is a state of the Settings route. */
export const MEASURED_PATH = withQuery(paths.settings, { view: 'measured' });

export const MEASURED_TITLE: Two = ['What was measured', 'क्या नापा गया'];

export interface NoteGroup {
  title: Two;
  notes: Two[];
}

/** A string of several sentences as one note a sentence, when both languages have the same number of them; else the pair as it is. */
export function eachSentence(pair: Two): Two[] {
  const split = (text: string): string[] => text.split(/(?<=[.।])\s+/).filter((s) => s.length > 0);
  const en = split(pair[0]);
  const hi = split(pair[1]);
  if (en.length !== hi.length) return [pair];
  return en.map((s, i): Two => [s, hi[i] as string]);
}

/** The general notes of the measured page, from what the server reports: nothing is said of a provider the server did not name. */
export function measuredNotes(health: Pick<Health, 'mode' | 'provider' | 'region' | 'retentionDays'>): NoteGroup[] {
  const live = health.mode === 'live';
  const days = health.retentionDays;
  const names = providerNames(health.provider);
  const region = health.region !== 'local' ? health.region : undefined;

  const limits: Two[] = [
    [UNIT_BASIS.seen_by_eye.en, UNIT_BASIS.seen_by_eye.hi],
    [WORDS.passSeen.en, WORDS.passSeen.hi],
  ];

  const kept: Two[] = [
    [
      'The two pictures of each check (your photo, and the design drawn from the same spot), the findings, and your decisions on them.',
      'हर जाँच की दो तस्वीरें (आपकी फ़ोटो, और उसी जगह से बना डिज़ाइन का चित्र), नतीजे और उन पर आपके फ़ैसले।',
    ],
    ['Issues you save.', 'आपके सहेजे गए इश्यू।'],
    ['Projects you create: the grid, sizes and sheet positions you typed in.', 'आपके बनाए प्रोजेक्ट: आपका भरा हुआ ग्रिड, नाप और शीट की जगहें।'],
    ['Anyone with a sheet’s link can open the model.', 'जिसके पास शीट का लिंक है, वह मॉडल खोल सकता है।'],
    projectsKept(days),
    [
      'A photo sent through the MCP address is stored under the session id that the sender gives.',
      'MCP पते से भेजी गई फ़ोटो उसी सेशन आईडी के नाम पर रखी जाती है जो भेजने वाला देता है।',
    ],
    [`Checks are deleted after ${days} days.`, `जाँचें ${days} दिन बाद मिट जाती हैं।`],
    ['Projects stay, so printed sheets keep working.', 'प्रोजेक्ट रहेंगे, ताकि छपी शीट काम करती रहें।'],
  ];

  const notKept: Two[] = [
    ['No account, name or location.', 'कोई अकाउंट, नाम या लोकेशन नहीं।'],
    ['Photos are re-encoded on arrival.', 'फ़ोटो पहुँचते ही दोबारा एनकोड होती है।'],
    ['The live view never leaves the phone, only the frame you send.', 'लाइव व्यू फ़ोन से बाहर नहीं जाता, सिर्फ़ वह फ़्रेम जो आप भेजते हैं।'],
  ];

  const sent: Two[] = [
    region
      ? [`Checks and pictures are stored by this service in the ${region} region.`, `जाँच और तस्वीरें यह सेवा ${region} क्षेत्र में रखती है।`]
      : ['Checks and pictures are stored by this service.', 'जाँच और तस्वीरें यह सेवा रखती है।'],
  ];
  if (live) {
    sent.push([
      `To make a check, close-ups cut from your photo and from the design picture are sent to ${names.api[0]}.`,
      `जाँच के लिए आपकी फ़ोटो और डिज़ाइन के चित्र से काटे गए टुकड़े ${names.api[1]} को भेजे जाते हैं।`,
    ]);
    sent.push(
      ...eachSentence([
        `A drawing you upload to be read is sent to it too. So is the text for an issue, a day report or a question. ${names.who[0]} processes them outside this service and may do so outside India. The model has no tools and cannot change anything here.`,
        `पढ़ने के लिए अपलोड की गई ड्रॉइंग भी वहीं जाती है। इश्यू, दिन की रिपोर्ट या सवाल का पाठ भी वहीं जाता है। ${names.who[1]} इन्हें इस सेवा के बाहर, और संभव है भारत के बाहर, प्रोसेस करता है। मॉडल के पास कोई टूल नहीं है और वह यहाँ कुछ बदल नहीं सकता।`,
      ]),
    );
  } else {
    sent.push(['On this server no AI model is connected, so no picture is sent anywhere.', 'इस सर्वर से कोई AI मॉडल नहीं जुड़ा है, इसलिए कोई तस्वीर कहीं नहीं भेजी जाती।']);
  }
  sent.push([
    'People who appear in a site photo are part of that photo. Avoid close-ups of faces, and do not photograph documents or screens.',
    'साइट फ़ोटो में दिखने वाले लोग उस फ़ोटो का हिस्सा होते हैं। चेहरों की क़रीबी तस्वीर से बचें, और दस्तावेज़ों या स्क्रीन की फ़ोटो न लें।',
  ]);

  return [
    { title: ['Limits', 'सीमाएँ'], notes: limits },
    { title: ['Kept', 'रखा गया'], notes: kept },
    { title: ['Not kept', 'नहीं रखा'], notes: notKept },
    { title: ['Sent on', 'आगे भेजा'], notes: sent },
  ];
}
