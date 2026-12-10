/**
 * The words a test expects on a screen, pinned as text on purpose. A test that read its words from the product would pass
 * when someone reworded both; here the words are written out, and `static-check.ts` is what ties them to the finished source.
 * `in` is the product file (relative to the root) in which both strings are written; two files are joined with `|` and each
 * string must be in one of them. A `{name}` stands for a figure the screen fills in. Test files import no value from the product.
 */

export type Lang = 'en' | 'hi';
export interface Pin {
  en: string;
  hi: string;
  in: string;
}

export const W = {
  name: { en: 'Setout', hi: 'Setout', in: 'shared/brand.ts' },
  line: { en: 'is it built where the drawing says?', hi: 'क्या यह वहीं बना है जहाँ ड्रॉइंग कहती है?', in: 'shared/brand.ts' },
  language: { en: 'Language', hi: 'भाषा', in: 'shared/words.ts' },
  english: { en: 'English', hi: 'English', in: 'web/src/ui/kit/LanguageBlock.tsx' },
  hindi: { en: 'हिन्दी', hi: 'हिन्दी', in: 'web/src/ui/kit/LanguageBlock.tsx' },
  skip: { en: 'Skip to sheet', hi: 'सीधे शीट पर', in: 'web/src/App.tsx' },
  back: { en: 'Back', hi: 'पीछे', in: 'web/src/ui/kit/TitleBlock.tsx' },

  /** The screen's headline; the messages keep the older Hindi in shared/words.ts (pinned by the sending test). */
  need: { en: '{n} of {total} need a person', hi: '{total} में से {n} ख़ुद देखें', in: 'web/src/ui/result/sheet-words.ts' },
  seenName: { en: 'Seen built. Position and size not checked.', hi: 'बना दिखा। जगह और साइज़ की जाँच नहीं हुई।', in: 'web/src/ui/result/sheet-words.ts' },
  notAssessed: { en: '{n} not assessed', hi: '{n} जाँचे नहीं गए', in: 'shared/words.ts' },
  details: { en: 'Details', hi: 'ब्योरा', in: 'web/src/ui/result/sheet-words.ts' },
  noModelHead: { en: 'No AI model is connected.', hi: 'कोई AI मॉडल नहीं जुड़ा है।', in: 'shared/words.ts' },
  noModelRest: { en: 'Nothing looked at this picture.', hi: 'इस तस्वीर को किसी ने नहीं देखा।', in: 'shared/words.ts' },

  virtualSite: { en: 'Virtual site', hi: 'वर्चुअल साइट', in: 'shared/words.ts' },
  drawing: { en: 'Drawing', hi: 'ड्रॉइंग', in: 'shared/words.ts' },
  serious: { en: 'Serious', hi: 'गंभीर', in: 'web/src/ui/status-words.ts' },
  moderate: { en: 'Moderate', hi: 'मध्यम', in: 'web/src/ui/status-words.ts' },
  minor: { en: 'Minor', hi: 'मामूली', in: 'web/src/ui/status-words.ts' },

  check: { en: 'Check as-built', hi: 'बने काम की जाँच', in: 'web/src/ui/capture/site-words.ts' },
  stop: { en: 'Stop', hi: 'रोकें', in: 'web/src/ui/capture/site-words.ts' },
  checking: { en: 'Checking', hi: 'जाँच चल रही है', in: 'web/src/ui/capture/site-words.ts' },
  startCamera: { en: 'Start camera', hi: 'कैमरा शुरू करें', in: 'web/src/ui/capture/words.ts' },
  checkKey: { en: 'Check', hi: 'जाँचें', in: 'web/src/ui/capture/CamView.tsx' },

  confirm: { en: 'Confirm', hi: 'पुष्टि करें', in: 'shared/words.ts' },
  falseAlarm: { en: 'False alarm', hi: 'ग़लत चेतावनी', in: 'shared/words.ts' },
  undo: { en: 'Undo', hi: 'वापस लें', in: 'shared/words.ts' },
} as const satisfies Record<string, Pin>;

/**
 * The six outcome words. The pass reads "Seen built" now that the repair is built (the first build said "No difference seen"; shared/messages.ts keeps that for the day report's first-build line).
 * English is `STATUS_LABEL` in shared/findings.ts, Hindi is `STATUS_HI` in web/src/ui/status-words.ts. */
const OUTCOME_IN = 'shared/findings.ts|web/src/ui/status-words.ts';
export const OUTCOME: Record<'as_designed' | 'missing' | 'shifted' | 'different' | 'cannot_judge' | 'not_assessed', Pin> = {
  as_designed: { en: 'Seen built', hi: 'बना दिखा', in: OUTCOME_IN },
  missing: { en: 'Not built', hi: 'नहीं बना', in: OUTCOME_IN },
  shifted: { en: 'Out of position', hi: 'जगह से हटा', in: OUTCOME_IN },
  different: { en: 'Differs from the drawing', hi: 'ड्रॉइंग से अलग', in: OUTCOME_IN },
  cannot_judge: { en: 'Cannot judge', hi: 'तय नहीं हो सका', in: OUTCOME_IN },
  not_assessed: { en: 'Not assessed', hi: 'जाँचा नहीं गया', in: OUTCOME_IN },
};

/** Words no screen may say ('by you' is asserted only on a decision line). */
export const RETIRED = ['placeholder', 'stand-in', 'Can’t judge', "Can't judge", 'matches the drawing', 'match the drawing', 'by you', 'Sun mode', 'Pramaan', 'प्रमाण',
  // retired from every screen by the redesign
  'Sample data', 'सैंपल डेटा', 'Simulated site', 'drawn by code', 'sign\u2011off', 'sign-off', 'Either can be undone', 'Nothing is sent until', 'Tap an element', 'Lock first',
] as const;

/** The words with every `{name}` filled from `vars`. A `{name}` with no value is an error, not a blank. */
export function said(pin: Pin, lang: Lang, vars: Record<string, string | number> = {}): string {
  return pin[lang].replace(/\{(\w+)\}/g, (_whole, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) throw new Error(`No value for {${name}} in "${pin[lang]}"`);
    return String(vars[name]);
  });
}

/** The words as a pattern: escaped, with `.+?` in place of every `{name}`. */
export function like(pin: Pin, lang: Lang): RegExp {
  return new RegExp(
    pin[lang]
      .split(/\{\w+\}/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+?'),
  );
}
