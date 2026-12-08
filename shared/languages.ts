/** Languages an issue or a daily report can be drafted in, for the crew that will read it. */
export const CREW_LANGUAGES = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', name: 'Marathi', native: 'मराठी' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം' },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ' },
  { code: 'ur', name: 'Urdu', native: 'اردو' },
] as const;

export type LanguageCode = (typeof CREW_LANGUAGES)[number]['code'];

export const LANGUAGE_CODES = CREW_LANGUAGES.map((l) => l.code) as [LanguageCode, ...LanguageCode[]];

export function languageName(code: string): string {
  return CREW_LANGUAGES.find((l) => l.code === code)?.name ?? 'English';
}

/** The crew languages whose fixed message lines are worded (W/final/words/messages.md). For the other ten those lines are sent in English, and the model, when one is connected, writes the rest in the crew's language. */
export const WORDED_LANGUAGES = ['en', 'hi'] as const;

export type WordedLanguage = (typeof WORDED_LANGUAGES)[number];

export function hasWording(code: string): code is WordedLanguage {
  return code === 'en' || code === 'hi';
}

export function wordedLanguage(code: string): WordedLanguage {
  return code === 'hi' ? 'hi' : 'en';
}

/** The text of one option of the crew-language select: the language in its own script, then its English name when the two differ ("हिन्दी Hindi"). */
export function languageLabel(language: { name: string; native: string }): string {
  return language.native === language.name ? language.native : `${language.native} ${language.name}`;
}
